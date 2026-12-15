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

        outputValue = readHtml(outputValue);

        // The dates are parsed as UTC, as Ren.XlsxWriter reads them.
        if (columnTypeAndFormat.type === Date && rowValue === "") {

            outputValue = null;
        }

        return outputValue;
    };

    /**
     * Gets a value that is HTML as what it shows: a lone link as a link to the same place, and
     * anything else as its text.  Any other value is returned as it stands.
     */
    const readHtml = (value) => {

        if (typeof value !== "string" || value.indexOf("<") !== 0) return value;

        const elems = Ren.HtmlUtils.parseHTML(value).body.children;

        if (elems.length === 1 && elems[0].tagName === "A") {

            return getHyperlinkFormula(elems[0].getAttribute("href"), elems[0].textContent);
        }

        return Array.from(elems).map(elem => elem.textContent).join("");
    };

    // A number as a format function might give it unformatted, such as "-12.5", but not one with
    // a leading zero, such as a reference "00123", which would lose its zeroes as a number.
    const PLAIN_NUMBER_PATTERN = /^-?(0|[1-9][0-9]*)(\.[0-9]+)?$/;

    /**
     * Gets the value written to a cell for what the grid shows in it, which a format function
     * gave: a plain number as a number, and anything else as the text or link it shows.
     */
    const getShownOutputValue = (shownValue) => {

        if (shownValue == null || shownValue === Ren.NullSentinel) return "";

        if (typeof shownValue === "number") return Number.isFinite(shownValue) ? shownValue : "";

        const outputValue = readHtml(shownValue.toString());

        return typeof outputValue === "string" && PLAIN_NUMBER_PATTERN.test(outputValue)
            ? Number(outputValue)
            : outputValue;
    };

    /**
     * Gets the built-in format functions that show numbers or dates in a format of their own
     * without changing what they are, each with the type and Excel format to write the values in
     * (as getColumnTypeAndFormat gives).  A thousands or abbreviated format is written as the
     * whole number, which Excel can then add up.
     */
    const getPresentationFormats = (excelFormats) => {

        const number = (format, divisor) => ({
            type: Number,
            format,
            getValue: v => divisor ? parseFloat(v) / divisor : parseFloat(v)
        });

        const date = format => ({
            type: Date,
            format,
            getValue: v => v.length > 10
                ? Ren.DateUtils.parseYYYYMMDD_HHmmss(v)
                : Ren.DateUtils.parseYYYYMMDD(v)
        });

        // The currency format's number part is "#,##0.00", with thousand separators.
        const currency = digits => excelFormats.currency.replace("#,##0.00", digits);
        const thousands = "#,##0,\"k\"";

        return {
            "currency": number(excelFormats.currency),
            "currency-no-dp": number(currency("#,##0")),
            "currency-thousands": number(currency(thousands)),
            "currency-abbreviated-no-dp": number(currency("#,##0")),
            "currency-abbreviated-1-dp": number(currency("#,##0.0")),
            "currency-abbreviated-auto-dp": number(currency("#,##0.0")),
            "number-no-dp": number("#,##0"),
            "number-1-dp": number("#,##0.0"),
            "number-2-dp": number("#,##0.00"),
            "number-3-dp": number("#,##0.000"),
            "number-all-dp": number(null),
            "number-thousands": number(thousands),
            "number-abbreviated-no-dp": number("#,##0"),
            "number-abbreviated-1-dp": number("#,##0.0"),
            "number-abbreviated-auto-dp": number("#,##0.0"),
            "percentage-no-dp": number("0%"),
            "percentage-1-dp": number("0.0%"),
            "percentage-2-dp": number("0.00%"),
            "percentage-3-dp": number("0.000%"),
            "percentage-div-100-no-dp": number("0%", 100),
            "percentage-div-100-1-dp": number("0.0%", 100),
            "percentage-div-100-2-dp": number("0.00%", 100),
            "percentage-div-100-3-dp": number("0.000%", 100),
            "date": date(excelFormats.date),
            "date-time": date(excelFormats.dateTime),
            "date-with-day-name": date("ddd " + excelFormats.date),
            "date-time-with-day-name": date("ddd " + excelFormats.dateTime),
            "time": date("hh:mm:ss")
        };
    };

    /**
     * Gets the format function specs set on each column in the given columns settings (the data
     * rows' or a grouping's), by column index.
     */
    const getFormatFunctionSpecs = (tabularData, columns) => {

        const specsByColumnIndex = [];

        for (const columnIdOrHeading in columns) {

            const specs = columns[columnIdOrHeading]?.valueFormatFunction;

            if (!specs) continue;

            const columnIndex = tabularData.columnResolver.getColumnIndex(columnIdOrHeading);

            if (columnIndex !== null) specsByColumnIndex[columnIndex] = Ren.ArrayUtils.ensureArray(specs);
        }

        return specsByColumnIndex;
    };

    /**
     * Gets how each column is written, by column index: { typeAndFormat, writesShownValue }.  A
     * column with no format function is written in its own type and format.  One whose only
     * format function just shows its values in a format of its own (see getPresentationFormats)
     * is written as its values, in the matching type and format.  One with any other format
     * function is written as what the grid shows (see getShownOutputValue).
     */
    const getColumnWriters = (tabularData, columns, columnFormats, getColumnTypeAndFormat, presentationFormats) => {

        const specsByColumnIndex = getFormatFunctionSpecs(tabularData, columns);

        return columnFormats.columnValueFormats.map((valueFormat, columnIndex) => {

            const typeAndFormat = getColumnTypeAndFormat(valueFormat);

            if (!columnFormats.columnFormatFunctions[columnIndex]?.length) {
                return { typeAndFormat, writesShownValue: false };
            }

            const specs = specsByColumnIndex[columnIndex] ?? [];
            const spec = specs.length === 1 ? specs[0] : null;
            const isPresentation = Ren.ObjectUtils.isObject(spec) && !spec.parameters &&
                Object.prototype.hasOwnProperty.call(presentationFormats, spec.name);

            return isPresentation
                ? { typeAndFormat: presentationFormats[spec.name], writesShownValue: false }
                : { typeAndFormat, writesShownValue: true };
        });
    };

    /**
     * Gets the value written to a cell, for a value as the grid holds it, as the column's writer
     * says (see getColumnWriters).  formatShownValue gives what the grid shows for the value.
     */
    const getCellOutputValue = (value, columnWriter, formatShownValue) => {

        if (!columnWriter.writesShownValue) return getOutputValue(value, columnWriter.typeAndFormat);

        // A NULL reaches the format functions as the sentinel, as in the grid, so that the "Show
        // NULL as" functions can recognise it.
        return getShownOutputValue(formatShownValue(
            value == null || value === Ren.NullSentinel ? Ren.NullSentinel : value
        ));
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
    const getDataRows = (dataGrid, visibleColumnIndices, columnWriters, dataRowsColumnFormats) => {

        const tabularData = dataGrid.tabularData;
        const dataGroupingSettings = dataGrid.dataGroupingSettings;
        const columnCalcFunctions = dataRowsColumnFormats.columnCalcFunctions;
        const overallSummaryStats = dataGroupingSettings.getOverallSummaryStats();

        // The calc and format functions are given the stats they read, as when the grid shows
        // their cells.
        const dataRowsGrouping = dataGroupingSettings.groupings.entries[0];

        for (let i = 0; i < visibleColumnIndices.length; i++) {

            const columnIndex = visibleColumnIndices[i];

            if (columnCalcFunctions[columnIndex]?.length) {

                dataGroupingSettings.summaryStats.populateStatsUsedByFunctions(
                    columnCalcFunctions[columnIndex],
                    columnIndex,
                    dataRowsGrouping
                );
            }

            if (columnWriters[columnIndex].writesShownValue) {

                dataGroupingSettings.summaryStats.lazyPopulateSummaryStats(
                    dataRowsColumnFormats,
                    columnIndex,
                    dataRowsGrouping
                );
            }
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

            // Built lazily: only allocated for rows where at least one visible column has a calc
            // or format function that needs to reference other column values via rowVals.
            let rowVals = null;
            let compressedRowVals = null;
            let groupSummaryStats = null;

            const formatShownValue = x => value => Ren.ValueFormatter.formatValue(
                value,
                x,
                dataRowsColumnFormats.columnValueFormats[x],
                dataRowsColumnFormats.columnFormatFunctions[x],
                rowVals,
                groupSummaryStats,
                overallSummaryStats,
                compressedRowVals
            );

            for (let visibleIndex = 0; visibleIndex < visibleColumnIndices.length; visibleIndex++) {

                const x = visibleColumnIndices[visibleIndex];

                let rv = dataGrid.getRowValue(rowModel, x);

                if (columnCalcFunctions[x]?.length || columnWriters[x].writesShownValue) {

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

                    const fns = columnCalcFunctions[x] ?? [];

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

                row.push(getCellOutputValue(rv, columnWriters[x], formatShownValue(x)));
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
    const getGroupRows = (dataGrid, visibleColumnIndices, columnWriters, groupingColumnFormats) => {

        const tabularData = dataGrid.tabularData;
        const dataGroupingSettings = dataGrid.dataGroupingSettings;
        const decompressValue = tabularData.CompressionDictionary.decompressValue;
        const overallSummaryStats = dataGroupingSettings.getOverallSummaryStats();
        const grouping = dataGroupingSettings.groupings.secondToLastGrouping();
        const parentGrouping = dataGroupingSettings.groupings.entries[grouping.parentGroupingIndex];

        // The format functions are given the stats they read, as when the grid shows their cells.
        for (let i = 0; i < visibleColumnIndices.length; i++) {

            const columnIndex = visibleColumnIndices[i];

            if (!columnWriters[columnIndex].writesShownValue) continue;

            dataGroupingSettings.summaryStats.lazyPopulateSummaryStats(
                groupingColumnFormats,
                columnIndex,
                parentGrouping
            );
        }

        const groups = dataGroupingSettings.sortFilterGroup.getShownSecondToLastGroups();

        return groups.map((group) => {

            const groupRow = group.groupValues.getRow(group.position);
            const rowVals = Ren.RowValues.getRowValuesForFormatFunction(tabularData, groupRow, true);

            const compressedRowVals =
                Ren.RowValues.getCompressedRowValuesForFormatFunction(tabularData, groupRow);

            // The outermost grouping has no parent, and its one group spans the whole grid.
            const groupSummaryStats = parentGrouping
                ? parentGrouping.getGroupContainingGroup(
                    group.groupRowIndex - tabularData.DataRowCount
                )?.summaryStats
                : overallSummaryStats;

            return visibleColumnIndices.map(x => getCellOutputValue(
                decompressValue(group.groupValues.get(group.position, x), x),
                columnWriters[x],
                value => Ren.ValueFormatter.formatValue(
                    value,
                    x,
                    groupingColumnFormats.columnValueFormats[x],
                    groupingColumnFormats.columnFormatFunctions[x],
                    rowVals,
                    groupSummaryStats,
                    overallSummaryStats,
                    compressedRowVals
                )
            ));
        });
    };

    /**
     * Gets the Excel format for a column of plain numbers, which the grid shows to up to two
     * decimal places: with thousand separators, and two decimal places where any of the column's
     * numbers has a fraction, since Excel's General format can't show separators.
     */
    const getSeparatedNumberFormat = (rows, columnPosition) => {

        for (let i = 0; i < rows.length; i++) {

            const value = rows[i][columnPosition];

            if (typeof value === "number" && !Number.isInteger(value)) return "#,##0.00";
        }

        return "#,##0";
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
                case Ren.SpreadsheetColumnFormatEnum.Number: return { type: Number, format: null, fitsDecimalPlaces: true, getValue: v => parseFloat(v) };
                case Ren.SpreadsheetColumnFormatEnum.Integer: return { type: Number, format: "#,##0", getValue: v => parseFloat(v) };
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

        const presentationFormats = getPresentationFormats(excelFormats);

        return dataGrids.map((dataGrid) => {

            const tabularData = dataGrid.tabularData;
            const dataGroupingSettings = dataGrid.dataGroupingSettings;
            const exportsGroupRows = !!exportsGroups && isGrouped(dataGrid);

            // A grouping's value formats allow for its aggregations, and the data rows' for their
            // calc functions, so each column is written as the grid shows it.
            const columnsSettings = exportsGroupRows
                ? dataGroupingSettings.groupings.secondToLastGrouping().columns
                : dataGroupingSettings.dataRows.columns;

            const columnFormats = dataGroupingSettings.getColumnValueFormats(columnsSettings);

            const columnWriters = getColumnWriters(
                tabularData,
                columnsSettings,
                columnFormats,
                getColumnTypeAndFormat,
                presentationFormats
            );

            const visibleColumnIndices = getVisibleColumnIndices(dataGrid);

            const rows = exportsGroupRows
                ? getGroupRows(dataGrid, visibleColumnIndices, columnWriters, columnFormats)
                : getDataRows(dataGrid, visibleColumnIndices, columnWriters, columnFormats);

            const columns = visibleColumnIndices.map((columnIndex, i) => {

                const typeAndFormat = columnWriters[columnIndex].typeAndFormat;

                return {
                    heading: tabularData.ColumnModels[columnIndex].Heading,
                    format: typeAndFormat.fitsDecimalPlaces
                        ? getSeparatedNumberFormat(rows, i)
                        : typeAndFormat.format
                };
            });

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
