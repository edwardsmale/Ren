Ren.DataGridCellSelection_StatBar = (
    tabularData,
    dataGroupingSettings,
    selectedCellsCalculator,
    selection,
    cellValueReader) => {

    // Stands for the blank values of a column, which are counted as one distinct value however
    // they are stored.
    const BLANK = {};

    // The Distinct tooltip shows no more than 200 characters, and every line takes at least six
    // ("1 x a" and a newline), so it never shows more values than this.
    const MAX_TOOLTIP_VALUES = 34;

    /**
     * Gets the given map's entries with the highest counts, as [key, count] pairs in descending
     * order of count, and in the map's order where counts are equal.  Only as many as the Distinct
     * tooltip can show are kept, as sorting a million distinct values would take a while.
     */
    const getTopCounts = (counts) => {

        const top = [];

        for (const entry of counts) {

            if (top.length === MAX_TOOLTIP_VALUES && entry[1] <= top[top.length - 1][1]) continue;

            let i = top.length;

            while (i > 0 && top[i - 1][1] < entry[1]) i--;

            top.splice(i, 0, entry);

            if (top.length > MAX_TOOLTIP_VALUES) top.pop();
        }

        return top;
    };

    /**
     * Gets the compressed value of the cell in the given SQL column at the given display Y.
     */
    const getCompressedValueOfColumn = (sqlColIndex, y) => {

        if (dataGroupingSettings.isGapRow(y)) return null;

        const rowIndex = dataGroupingSettings.getRowIndex(y) - tabularData.HeadingCount;

        if (rowIndex < 0) return null; // No compressed value for headings.

        if (rowIndex >= tabularData.DataRowCount) { // Group row

            const group = dataGroupingSettings.groupings.getGroupWithRowIndex(rowIndex);
            return group.groupValues.get(group.position, sqlColIndex);
        }
        else { // Data row

            return tabularData.RowModels[rowIndex].CV[sqlColIndex];
        }
    };

    const getCompressedValue = (displayX, y) =>
        getCompressedValueOfColumn(dataGroupingSettings.getColIndex(displayX), y);

    /**
    * Returns an array of strings to display in the stat bar.
    */
    const getStatBarValues = () => {

        const overallSummaryStats = dataGroupingSettings.getOverallSummaryStats();
        const dataRowsColumnFormats = dataGroupingSettings.getDataRowsColumnFormats();

        const rowCount = dataGroupingSettings.getActiveRowCountExcludingTotalsRowAndHeaderRows();

        const statBarValues = [];

        const excludeTotalsRow = true;
        const excludeHeaderRows = true;

        const lengthExtent = [9999, -9999];
        let count = 0;
        let strCount = 0;
        let sum = 0;
        let numCount = 0;
        const distinctValues = new Map();

        // Distinct values are counted only where the cells are all in one column: telling whether
        // a value of one column shows the same text as a value of another means formatting every
        // value of both, which takes seconds for a million rows.  Not for whole rows, or the whole
        // grid, either.  Settled before the cells are visited, which they are a column at a time,
        // so that the first column of a wider selection isn't counted for nothing.
        let isCountingDistinctValues = false;

        if (selection.selectionType() !== "row" && selection.selectionType() !== "all") {

            const columnCount = selectedCellsCalculator.countSelectedColumns(
                selection.state,
                excludeTotalsRow,
                excludeHeaderRows
            );

            isCountingDistinctValues = columnCount === 1;
        }

        // The value format shared by every number summed, or null once two differ.
        let numFormat;

        // A group row's values take its grouping's formats (a count of a text column is a number),
        // so the formats are looked up per grouping, once each.
        const groupingValueFormats = new Map();

        const getCellValueFormat = (sqlColIndex, y) => {

            const columnFormat = tabularData.ColumnModels[sqlColIndex].ColumnFormat;

            if (dataGroupingSettings.isGapRow(y)) return columnFormat;

            const rowIndex = dataGroupingSettings.getRowIndex(y) - tabularData.HeadingCount;

            if (rowIndex < tabularData.DataRowCount) return columnFormat;

            const grouping = dataGroupingSettings.groupings.getGroupingWithRowIndex(rowIndex);

            if (!grouping) return columnFormat;

            let valueFormats = groupingValueFormats.get(grouping);

            if (!valueFormats) {

                valueFormats = dataGroupingSettings
                    .getColumnValueFormats(grouping.columns)
                    .columnValueFormats;

                groupingValueFormats.set(grouping, valueFormats);
            }

            return valueFormats[sqlColIndex] ?? columnFormat;
        };

        /**
         * Reads what the stat bar needs of the cell in the given SQL column at the given display
         * Y: its value format, its text, and its number where its format is numeric.
         */
        const readCell = (sqlColIndex, y) => {

            const valueFormat = getCellValueFormat(sqlColIndex, y);

            const textValue = cellValueReader.getTextualisedCellValue(
                sqlColIndex,
                y,
                overallSummaryStats,
                dataRowsColumnFormats
            );

            let numValue = null;

            if (Ren.SpreadsheetColumnFormatEnum.IsNumeric(valueFormat)) {

                // A count of a text column is interned in that column's dictionary.
                const cellValue = tabularData.CompressionDictionary.decompressValue(
                    getCompressedValueOfColumn(sqlColIndex, y),
                    sqlColIndex
                );

                numValue = Ren.TextUtils.parseFloat(cellValue);
            }

            return {
                valueFormat,
                isGeneral: valueFormat === Ren.SpreadsheetColumnFormatEnum.General,
                textValue,
                numValue
            };
        };

        const addLength = (length) => {

            if (length < lengthExtent[0]) {
                lengthExtent[0] = length;
            }

            if (length > lengthExtent[1]) {
                lengthExtent[1] = length;
            }

            strCount++;
        };

        const addNumber = (numValue, valueFormat) => {

            if (numValue === null) return;

            sum += numValue;
            numCount++;

            if (numFormat === undefined) {
                numFormat = valueFormat;
            }
            else if (numFormat !== valueFormat) {

                numFormat = null;
            }
        };

        // A data row cell in a column without calc or format functions shows what its value alone
        // makes of it, so it is counted by its compressed value and not formatted: formatting a
        // column of a million IDs or dates takes seconds.  Only the values the Distinct tooltip
        // shows are formatted.  Keyed by SQL column index; null for a column whose cells read
        // their rows.
        const plainColumns = new Map();

        const getPlainColumn = (sqlColIndex) => {

            let column = plainColumns.get(sqlColIndex);

            if (column !== undefined) return column;

            if (cellValueReader.dataRowColumnHasFunctions(sqlColIndex, dataRowsColumnFormats)) {

                column = null;
            }
            else {

                const valueFormat = tabularData.ColumnModels[sqlColIndex].ColumnFormat;

                column = {
                    sqlColIndex,
                    valueFormat,
                    isGeneral: valueFormat === Ren.SpreadsheetColumnFormatEnum.General,
                    isNumeric: Ren.SpreadsheetColumnFormatEnum.IsNumeric(valueFormat),
                    isEpoch: tabularData.CompressionDictionary.isEpochColumn(sqlColIndex),

                    // The length of the text of each compressed value, for a General column.
                    textLengths: new Map(),

                    // The number of cells with each compressed value, or BLANK.
                    counts: new Map()
                };
            }

            plainColumns.set(sqlColIndex, column);

            return column;
        };

        const getPlainText = (column, compressedValue) =>
            cellValueReader.getTextualisedDataRowValue(
                column.sqlColIndex,
                compressedValue,
                overallSummaryStats,
                dataRowsColumnFormats
            );

        const addPlainCell = (column, compressedValue) => {

            const decompress = tabularData.CompressionDictionary.decompressValue;

            // A date column's values are its dates' milliseconds, which are only made into text
            // where they are needed.
            const value = column.isEpoch && !column.isGeneral && !column.isNumeric
                ? compressedValue
                : decompress(compressedValue, column.sqlColIndex);

            if (column.isGeneral) {

                let length = column.textLengths.get(compressedValue);

                if (length === undefined) {

                    length = getPlainText(column, compressedValue).length;
                    column.textLengths.set(compressedValue, length);
                }

                addLength(length);
            }

            if (column.isNumeric) {

                addNumber(Ren.TextUtils.parseFloat(value), column.valueFormat);
            }

            if (!isCountingDistinctValues) return;

            const key = value == null || value === Ren.NullSentinel || value === ""
                ? BLANK
                : compressedValue;

            column.counts.set(key, (column.counts.get(key) || 0) + 1);
        };

        /**
         * Gets the index of the data row at the given display Y, or else -1.
         */
        const getDataRowIndex = (y) => {

            if (dataGroupingSettings.isGapRow(y)) return -1;

            const rowIndex = dataGroupingSettings.getRowIndex(y) - tabularData.HeadingCount;

            return rowIndex < tabularData.DataRowCount ? rowIndex : -1;
        };

        selectedCellsCalculator.forEachSelectedCell(
            selection.state,
            excludeTotalsRow,
            excludeHeaderRows,
            (x, y, sqlColIndex) => {

                count++;

                const rowIndex = getDataRowIndex(y);
                const plainColumn = rowIndex >= 0 ? getPlainColumn(sqlColIndex) : null;

                if (plainColumn) {

                    addPlainCell(plainColumn, tabularData.RowModels[rowIndex].CV[sqlColIndex]);
                    return;
                }

                const cell = readCell(sqlColIndex, y);
                const textValue = cell.textValue;

                if (cell.isGeneral) addLength(textValue.length);

                addNumber(cell.numValue, cell.valueFormat);

                if (!isCountingDistinctValues) return;

                const cellTextWithBlank = (!textValue && textValue !== 0) ? "<blank>" : textValue;

                distinctValues.set(
                    cellTextWithBlank,
                    (distinctValues.get(cellTextWithBlank) || 0) + 1
                );
            }
        );

        const getPlainKeyText = (column, key) =>
            key === BLANK ? "<blank>" : getPlainText(column, key) || "<blank>";

        /**
         * Gets the number of distinct values in the selection, and the most common of them, as
         * [text, count] pairs.
         */
        const getDistinctValues = () => {

            const plainCounts = Array.from(plainColumns.values())
                .filter(column => column?.counts.size);

            // The data row cells of the column can be told apart by their compressed values, but
            // those of group rows only by their text.
            if (plainCounts.length === 1 && distinctValues.size === 0) {

                const column = plainCounts[0];

                return {
                    count: column.counts.size,
                    top: getTopCounts(column.counts)
                        .map(([key, valueCount]) => [getPlainKeyText(column, key), valueCount])
                };
            }

            for (const column of plainCounts) {

                for (const [key, valueCount] of column.counts) {

                    const text = getPlainKeyText(column, key);

                    distinctValues.set(text, (distinctValues.get(text) || 0) + valueCount);
                }
            }

            return {
                count: distinctValues.size,
                top: getTopCounts(distinctValues)
            };
        };

        const format = Ren.TextUtils.formatUpTo2DecimalsWithCommas;

        // Sum and Avg take the numbers' own format where they share one that suits them: "£1.50"
        // or "12.50%".  Integers keep up to two decimal places, as their average needs them.
        const formatAggregate = (value) => {

            if (numFormat === Ren.SpreadsheetColumnFormatEnum.Currency ||
                numFormat === Ren.SpreadsheetColumnFormatEnum.Percentage) {

                return Ren.ValueFormatter.formatValueSimple(value, numFormat);
            }

            return format(value);
        };

        if (count === 0) {

            statBarValues.push(`Rows: ${format(rowCount)}`);
        }
        else {

            const selectedRowCount = selectedCellsCalculator.countSelectedRows(
                selection.state,
                excludeTotalsRow,
                excludeHeaderRows
            );

            if (selectedRowCount === rowCount) {

                statBarValues.push(`Rows: ${format(rowCount)}`);
            }
            else {

                const rowPercentage = (selectedRowCount / rowCount * 100).toFixed(1);

                statBarValues.push(
                    `<span title="${rowPercentage}%">` +
                    `Rows: ${format(selectedRowCount)} / ${format(rowCount)}</span>`
                );
            }

            if (selection.selectionType() === "cell" || selection.selectionType() === "column-v") {

                statBarValues.push(`Cells: ${format(count)}`);
            }

            if (strCount === count) {

                if (strCount === 1) {

                    statBarValues.push("Length: " + format(lengthExtent[0]));
                }
                else {

                    statBarValues.push(
                        "Length: " + format(lengthExtent[0]) + " to " + format(lengthExtent[1])
                    );
                }
            }

            if (selection.selectionType() !== "row" && selection.selectionType() !== "all") {

                if (numCount > 0) {

                    statBarValues.push(`Num: ${format(numCount)}`);
                    statBarValues.push(`Avg: ${formatAggregate(sum / numCount)}`);
                    statBarValues.push(`Sum: ${formatAggregate(sum)}`);
                }
            }

            if (isCountingDistinctValues) {

                const distinct = getDistinctValues();

                let distinctValuesTooltip = distinct.top
                    .map(([key, value]) => `${value} x ${key}`)
                    .join("\n");

                if (distinctValuesTooltip.length > 200) {
                    distinctValuesTooltip = distinctValuesTooltip.substring(0, 200) + "...";
                }

                distinctValuesTooltip = distinctValuesTooltip.replace(/"/g, "&quot;").replace(/'/g, "&#39;");

                statBarValues.push(`<span title="${distinctValuesTooltip}">Distinct: ${format(distinct.count)}</span>`);
            }
        }

        return statBarValues;
    };

    return {
        getCompressedValue,
        getStatBarValues
    };
};
