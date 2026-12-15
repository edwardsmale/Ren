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
     * Gets the value written to a cell of a column with the given type and format, for a value
     * as the grid holds it.
     */
    const getOutputValue = (value, columnTypeAndFormat) => {

        const rowValue = (value === null || value === undefined || value === Ren.NullSentinel)
            ? ""
            : value.toString();

        // A sortable value, which a binning calc function gives ("2¬High"), is written as the text
        // the grid shows for it, whatever its column's type.
        const displayText = Ren.TextUtils.stripSortPrefix(rowValue);
        const isSortableValue = displayText !== rowValue;

        let outputValue = isSortableValue
            ? displayText
            : rowValue ? columnTypeAndFormat.getValue(rowValue) : "";

        // A value its column's type can't read, such as the "Y" a calc function gives in a Boolean
        // column, is written as the text the grid shows rather than left out.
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

        return outputValue;
    };

    /**
     * Gets the indexes of the given data grid's visible columns.
     */
    const getVisibleColumnIndices = (dataGrid) => dataGrid.gridState.getVisibleColumnIndices ?
        dataGrid.gridState.getVisibleColumnIndices() :
        Array.from({
            length: dataGrid.tabularData.ColumnCount
        }, (_, i) => i).filter(i => dataGrid.gridState.isColumnVisible(i));

    /**
     * Gets a value indicating whether the given data grid is grouped, so that it has group rows of
     * its own to export.
     */
    const isGrouped = (dataGrid) => dataGrid.dataGroupingSettings.groupings.numGroupings() > 0;

    /**
     * Gets the rows of a sheet holding the given data grid's data rows that the filters let
     * through, in the order the data rows are sorted in, leaving out the groups.
     */
    const getDataRows = (dataGrid, visibleColumnIndices, columnTypesAndFormats, dataRowsColumnFormats) => {

        const tabularData = dataGrid.tabularData;
        const dataGroupingSettings = dataGrid.dataGroupingSettings;
        const columnCalcFunctions = dataRowsColumnFormats.columnCalcFunctions;
        const overallSummaryStats = dataGroupingSettings.getOverallSummaryStats();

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

        const compiledFilter = dataGroupingSettings.hasFilter() ?
            Ren.Filter.createCompiledFilter(tabularData, dataGroupingSettings) :
            null;

        const rowIndexes = [];

        for (let rowIndex = 0; rowIndex < tabularData.RowModels.length; rowIndex++) {

            if (compiledFilter && compiledFilter.isExcluded(rowIndex)) continue;

            rowIndexes.push(rowIndex);
        }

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

                row.push(getOutputValue(rv, columnTypesAndFormats[x]));
            }

            rows.push(row);
        }

        return rows;
    };

    /**
     * Gets the rows of a sheet holding the group rows of the given data grid's second-to-last
     * grouping, as the grid shows them: those the filters let through, in the order they are
     * sorted in, with the values they are aggregated to.  Those on every page are included, and
     * the totals row is left out.
     */
    const getGroupRows = (dataGrid, visibleColumnIndices, columnTypesAndFormats) => {

        const decompressValue = dataGrid.tabularData.CompressionDictionary.decompressValue;
        const groups = dataGrid.dataGroupingSettings.sortFilterGroup.getShownSecondToLastGroups();

        return groups.map(group => visibleColumnIndices.map(x => getOutputValue(
            decompressValue(group.groupValues.get(group.position, x), x),
            columnTypesAndFormats[x]
        )));
    };

    /**
     * Gets the sheets (see Ren.XlsxWriter) for the given data grids, one each.  Where
     * exportsGroups is true, a grouped grid's sheet holds its second-to-last grouping's group
     * rows rather than its data rows.
     */
    const buildSheets = (dataGrids, exportsGroups) => {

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
            const exportsGroupRows = !!exportsGroups && isGrouped(dataGrid);

            // A grouping's value formats allow for its aggregations, and the data rows' for their
            // calc functions, so each column is written as the grid shows it.
            const columnFormats = exportsGroupRows
                ? dataGroupingSettings.getColumnValueFormats(
                    dataGroupingSettings.groupings.secondToLastGrouping().columns
                )
                : dataGroupingSettings.getDataRowsColumnFormats();

            const columnTypesAndFormats =
                columnFormats.columnValueFormats.map(getColumnTypeAndFormat);

            const visibleColumnIndices = getVisibleColumnIndices(dataGrid);

            const columns = visibleColumnIndices.map(columnIndex => ({
                heading: tabularData.ColumnModels[columnIndex].Heading,
                format: columnTypesAndFormats[columnIndex].format
            }));

            const rows = exportsGroupRows
                ? getGroupRows(dataGrid, visibleColumnIndices, columnTypesAndFormats)
                : getDataRows(dataGrid, visibleColumnIndices, columnTypesAndFormats, columnFormats);

            return {
                name: tabularData.Title.replace(/&/g, "+"),
                columns,
                rows
            };
        });
    };

    /**
     * Saves the given data grids as an Excel file, a sheet each.  Where exportsGroups is true, a
     * grouped grid's sheet holds its second-to-last grouping's group rows rather than its data
     * rows.
     * @returns {Promise<void>}
     */
    const exportToExcel = (dataGrids, downloadDataFilename, exportsGroups) => {

        return Ren.XlsxWriter.download(
            buildSheets(dataGrids, exportsGroups),
            downloadDataFilename
        ).catch((e) => {

            Ren.GlobalErrorHandler.logError("[Excel] Error writing the Excel file:", e);
        });
    };

    return {
        buildSheets,
        exportToExcel
    };
})();
