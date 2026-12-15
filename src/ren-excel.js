/**
 * Functions for generating Excel files in the browser, for the 'Export Data' links.
 */
Ren.Excel = (() => {

    /**
     * Gets a link as an Excel formula, with the quotes in its parts doubled as Excel needs, and
     * its text to show until Excel works the formula out.
     */
    const getHyperlinkFormula = (href, text) => {

        const quote = part => "\"" + String(part ?? "").replace(/"/g, "\"\"") + "\"";

        return { formula: `HYPERLINK(${quote(href)}, ${quote(text)})`, value: text };
    };

    /**
     * Gets the sheets (see Ren.XlsxWriter) for the given data grids, one each.
     */
    const buildSheets = (dataGrids) => {

        const excelFormats = Ren.ValueFormatter.getExcelFormats();

        /**
         * Returns the data type and format of a column with the given value format.  Must match
         * Ren.SpreadsheetColumnFormatEnum.
         */
        const getColumnTypeAndFormat = (columnFormat) => {

            switch (columnFormat) {

                case Ren.SpreadsheetColumnFormatEnum.General: return { type: String, format: null, getValue: v => v?.toString() };
                case Ren.SpreadsheetColumnFormatEnum.Number: return { type: Number, format: null, getValue: v => parseFloat(v) };
                case Ren.SpreadsheetColumnFormatEnum.Integer: return { type: Number, format: "0", getValue: v => parseFloat(v) };
                case Ren.SpreadsheetColumnFormatEnum.Currency: return { type: Number, format: excelFormats.currency, getValue: v => parseFloat(v) };
                case Ren.SpreadsheetColumnFormatEnum.Percentage: return { type: Number, format: "0.00%", getValue: v => parseFloat(v) };
                case Ren.SpreadsheetColumnFormatEnum.Date: return { type: Date, format: excelFormats.date, getValue: v => Ren.DateUtils.parseYYYYMMDD(v) };
                case Ren.SpreadsheetColumnFormatEnum.DateTime: return { type: Date, format: excelFormats.dateTime, getValue: v => Ren.DateUtils.parseYYYYMMDD_HHmmss(v) };
                // A value is 1 or 0 (or, from a calc function, perhaps true or false).
                case Ren.SpreadsheetColumnFormatEnum.Boolean: return { type: Number, format: null, getValue: v => v === "true" ? 1 : v === "false" ? 0 : parseFloat(v) };
                case Ren.SpreadsheetColumnFormatEnum.IndexedString: return { type: String, format: null, getValue: v => Ren.IndexedStringUtils.getText(v?.toString()) };
                default: return { type: String, format: null, getValue: v => v?.toString() };
            }
        };

        return dataGrids.map((dataGrid) => {

            const tabularData = dataGrid.tabularData;
            const dataGroupingSettings = dataGrid.dataGroupingSettings;
            const dataRowsColumnFormats = dataGroupingSettings.getDataRowsColumnFormats();

            // The value formats allow for the calc functions, whose values are the ones exported.
            const columnTypesAndFormats =
                dataRowsColumnFormats.columnValueFormats.map(getColumnTypeAndFormat);

            const columnCalcFunctions = dataRowsColumnFormats.columnCalcFunctions;
            const overallSummaryStats = dataGroupingSettings.getOverallSummaryStats();

            // Cache visible column indices to avoid repeated function calls
            const visibleColumnIndices = dataGrid.gridState.getVisibleColumnIndices ?
                dataGrid.gridState.getVisibleColumnIndices() :
                Array.from({
                    length: tabularData.ColumnCount
                }, (_, i) => i).filter(i => dataGrid.gridState.isColumnVisible(i));

            const columns = visibleColumnIndices.map(columnIndex => ({
                heading: tabularData.ColumnModels[columnIndex].Heading,
                format: columnTypesAndFormats[columnIndex].format
            }));

            // The calc functions are given the stats they read, as when the grid shows their cells.
            const dataRowsGrouping = dataGroupingSettings.groupings.entries[0];

            for (let i = 0; i < visibleColumnIndices.length; i++) {

                const columnIndex = visibleColumnIndices[i];

                if (!columnCalcFunctions[columnIndex]?.length) continue;

                dataGroupingSettings.summaryStats.populateStatsUsedByFunctions(
                    columnCalcFunctions[columnIndex],
                    columnIndex,
                    dataRowsGrouping
                );
            }

            const rows = [];

            const compiledFilter = dataGrid.dataGroupingSettings.hasFilter() ?
                Ren.Filter.createCompiledFilter(tabularData, dataGrid.dataGroupingSettings) :
                null;

            const rowIndexes = [];

            for (let rowIndex = 0; rowIndex < tabularData.RowModels.length; rowIndex++) {

                if (compiledFilter && compiledFilter.isExcluded(rowIndex)) continue;

                rowIndexes.push(rowIndex);
            }

            // The rows are exported in the order the data rows are sorted in, leaving out groups.
            dataGroupingSettings.sortFilterGroup.sortDataRows(rowIndexes);

            for (let i = 0; i < rowIndexes.length; i++) {

                const rowIndex = rowIndexes[i];
                const rowModel = tabularData.RowModels[rowIndex];

                const row = [];

                // Built lazily: only allocated for rows where at least one visible column has
                // a calc function that needs to reference other column values via rowVals.
                let rowVals = null;
                let compressedRowVals = null;
                let groupSummaryStats = null;

                for (let visibleIndex = 0; visibleIndex < visibleColumnIndices.length; visibleIndex++) {

                    const x = visibleColumnIndices[visibleIndex];

                    let rv = dataGrid.getRowValue(rowModel, x);

                    if (columnCalcFunctions[x]?.length) {

                        if (!rowVals) {

                            rowVals = Ren.RowValues.getRowValuesForFormatFunction(
                                tabularData,
                                rowModel.CV,
                                true
                            );

                            compressedRowVals = Ren.RowValues.getCompressedRowValuesForFormatFunction(
                                tabularData,
                                rowModel.CV
                            );

                            groupSummaryStats =
                                dataGroupingSettings.groupings.getGroupContainingRow(rowIndex)?.summaryStats;
                        }

                        const fns = columnCalcFunctions[x];

                        for (let k = 0; k < fns.length; k++) {

                            try {

                                rv = fns[k](
                                    rv,
                                    rowVals,
                                    groupSummaryStats?.[x] || null,
                                    overallSummaryStats?.[x] || null,
                                    compressedRowVals
                                );
                            }
                            catch (e) {

                                Ren.GlobalErrorHandler.logError(
                                    "[Excel] Error applying calc function during export:",
                                    e
                                );
                            }
                        }
                    }

                    const rowValue = (rv === null || rv === Ren.NullSentinel) ? "" : rv.toString();

                    const columnTypeAndFormat = columnTypesAndFormats[x];

                    // A sortable value, which a binning calc function gives ("2¬High"), is written
                    // as the text the grid shows for it, whatever its column's type.
                    const displayText = Ren.TextUtils.stripSortPrefix(rowValue);
                    const isSortableValue = displayText !== rowValue;

                    let outputValue = isSortableValue
                        ? displayText
                        : rowValue ? columnTypeAndFormat.getValue(rowValue) : "";

                    // A value its column's type can't read, such as the "Y" a calc function gives
                    // in a Boolean column, is written as the text the grid shows rather than left
                    // out.
                    const isUnreadable = !isSortableValue && rowValue !== "" && (
                        (columnTypeAndFormat.type === Number && Number.isNaN(outputValue)) ||
                        (columnTypeAndFormat.type === Date && !(outputValue instanceof Date))
                    );

                    if (isUnreadable) outputValue = rowValue;

                    if (typeof outputValue === "string" && outputValue.indexOf("<") === 0) {

                        const elems = Ren.HtmlUtils.parseHTML(outputValue).body.children;

                        if (elems.length === 1 && elems[0].tagName === "A") {

                            outputValue = getHyperlinkFormula(
                                elems[0].getAttribute("href"),
                                elems[0].textContent
                            );
                        }
                        else {

                            outputValue = Array.from(elems).map(elem => elem.textContent).join("");
                        }
                    }

                    // The dates are parsed as UTC, as Ren.XlsxWriter reads them.
                    if (columnTypeAndFormat.type === Date && rowValue === "") {

                        outputValue = null;
                    }

                    row.push(outputValue);
                }

                rows.push(row);
            }

            return {
                name: tabularData.Title.replace(/&/g, "+"),
                columns,
                rows
            };
        });
    };

    /**
     * Saves the given data grids as an Excel file, a sheet each.
     * @returns {Promise<void>}
     */
    const exportToExcel = (dataGrids, downloadDataFilename) => {

        return Ren.XlsxWriter.download(buildSheets(dataGrids), downloadDataFilename).catch((e) => {

            Ren.GlobalErrorHandler.logError("[Excel] Error writing the Excel file:", e);
        });
    };

    return {
        buildSheets,
        exportToExcel
    };
})();
