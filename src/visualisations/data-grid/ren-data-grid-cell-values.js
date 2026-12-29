/**
 * Works out what a data grid's cells show, and puts it in them.
 */
Ren.DataGridCellValues = (() => {

    const NULL_CLASS_NAME = "ren-data-grid__cell--null";

    /**
     * Gets a value indicating whether a cell's value is a SQL NULL, which is null in numeric
     * columns, and the sentinel string in compressed ones.
     */
    const isNull = (cellValue) => cellValue == null || cellValue === Ren.NullSentinel;

    /**
     * Applies a column's calc functions to a value, in turn.  Where one throws, the value becomes
     * the error's HTML.
     */
    const applyCalcFunctions = (cellValue, calcFunctions, rowDecompressedValues, columnIndex,
        groupSummaryStats, overallSummaryStats, compressedValues) => {

        if (!calcFunctions?.length) return cellValue;

        for (let i = 0; i < calcFunctions.length; i++) {

            try {

                cellValue = calcFunctions[i](
                    cellValue,
                    rowDecompressedValues,
                    (groupSummaryStats && groupSummaryStats[columnIndex]) || null,
                    (overallSummaryStats && overallSummaryStats[columnIndex]) || null,
                    compressedValues
                );
            }
            catch (e) {

                Ren.GlobalErrorHandler.logError(
                    "[DataGridCellRenderer] Error applying calc function:",
                    e
                );

                cellValue = `<span title="Error executing calc function: ${e}">Error</span>`;
                break;
            }
        }

        return cellValue;
    };

    const getValueForCellRenderer = (cellValue) => isNull(cellValue) ? null : cellValue;

    /**
     * Formats a value and shows it in a cell, returning it as formatted.
     */
    const setCellValue = (cell, cellValue, columnFormat, formatFunction, rowDecompressedValues,
        columnIndex, groupSummaryStats, overallSummaryStats, compressedValues) => {

        // Cleared from a prior render, so that it is only applied again if the value is still null.
        cell.classList.remove(NULL_CLASS_NAME);

        const isNullValue = isNull(cellValue);

        if (isNullValue) {

            if (!formatFunction) {

                cell.classList.add(NULL_CLASS_NAME);
                cell.textContent = "";
                return "";
            }

            // Numeric NULLs reach the format functions as the sentinel too, so that the "Show NULL
            // as" functions can recognise them.
            cellValue = Ren.NullSentinel;
        }
        else if (typeof cellValue === "string" && cellValue.includes(Ren.NullSentinel)) {

            // Null sentinels embedded in a longer string (e.g. "\x01 ᵡ 3，val ᵡ 2") are shown
            // as "NULL".
            cellValue = cellValue.replaceAll(Ren.NullSentinel, Ren.NullSentinelDisplayLabel);
        }

        if (columnFormat === null && !formatFunction) {

            cell.textContent = cellValue;
            return cellValue;
        }

        const formattedValue = Ren.ValueFormatter.formatValue(
            cellValue,
            columnIndex,
            columnFormat,
            formatFunction,
            rowDecompressedValues,
            groupSummaryStats,
            overallSummaryStats,
            compressedValues
        );

        const isEmpty = formattedValue == null || formattedValue === "";

        // A null the format functions left as it was still reads as NULL, but one they turned into
        // an empty string was blanked on purpose (Show NULL as blank, Format as blank).
        if (formattedValue === Ren.NullSentinel || isNullValue && formattedValue == null) {
            cell.classList.add(NULL_CLASS_NAME);
        }

        if (typeof formattedValue === "string" && formattedValue.includes("<")) {
            cell.innerHTML = formattedValue;
        }
        else if (isEmpty || formattedValue === Ren.NullSentinel) {

            cell.textContent = "";
        }
        else {

            cell.textContent = formattedValue.toString();
        }

        return formattedValue;
    };

    return {
        applyCalcFunctions,
        getValueForCellRenderer,
        setCellValue
    };
})();
