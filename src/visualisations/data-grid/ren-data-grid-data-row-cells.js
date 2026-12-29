/**
 * Draws the cells of a data grid's data rows, for Ren.DataGridCellRenderer.
 */
Ren.DataGridDataRowCells = (parts) => {

    const {
        tabularData,
        dataGroupingSettings,
        cellStyles,
        contextMenuItems,
        getColumnAutoMenuName
    } = parts;

    const { summaryStats } = dataGroupingSettings;

    /**
     * Gets what a row's functions are given: its values, and the group whose stats they read.
     */
    const createRowData = (rowIndex) => {

        const compressedValues = tabularData.RowModels[rowIndex].CV;

        return {
            rowIndex,
            compressedValues,
            group: dataGroupingSettings.groupings.getGroupContainingRow(rowIndex),
            rowVals: Ren.RowValues.getRowValuesForFormatFunction(
                tabularData,
                compressedValues,
                true
            ),
            compressedRowVals: Ren.RowValues.getCompressedRowValuesForFormatFunction(
                tabularData,
                compressedValues
            ),
            rowStyle: undefined
        };
    };

    /**
     * Creates the functions for one pass of drawing, during which the settings, groups and values
     * stay the same, so that what is worked out from them is only worked out once.
     */
    const createPass = (overallSummaryStats) => {

        const columnFormats = dataGroupingSettings.getDataRowsColumnFormats();

        const {
            columnValueFormats,
            columnFormatFunctions,
            columnCalcFunctions,
            columnCellRenderers,
            columnCellStyleFunctions,
            columnRowStyleFunctions
        } = columnFormats;

        const groupings = dataGroupingSettings.groupings.entries;
        const dataRowsGrouping = groupings[0];

        // The rows' menus stand for the grouping one in from the outermost, or none where there is
        // only the one grouping.
        const menuGrouping = groupings.length > 1 ? groupings[groupings.length - 2] : null;

        /**
         * Gets a function that populates the stats a column's functions read, the first time it is
         * called for each column, as finding which they are takes parsing the functions.
         */
        const createStatsPopulator = (columnFunctions) => {

            const populatedColumnIndexes = new Set();

            return (columnIndex) => {

                if (!columnFunctions?.[columnIndex]) return;
                if (populatedColumnIndexes.has(columnIndex)) return;

                populatedColumnIndexes.add(columnIndex);

                summaryStats.populateStatsUsedByFunctions(
                    columnFunctions[columnIndex],
                    columnIndex,
                    dataRowsGrouping
                );
            };
        };

        const populateFormatStats = createStatsPopulator(columnFormatFunctions);
        const populateCalcStats = createStatsPopulator(columnCalcFunctions);
        const populateCellStyleStats = createStatsPopulator(columnCellStyleFunctions);
        const populateRowStyleStats = createStatsPopulator(columnRowStyleFunctions);

        const readValue = (rowData, columnIndex) =>
            tabularData.CompressionDictionary.decompressValue(
                rowData.compressedValues[columnIndex],
                columnIndex
            );

        const calculateValue = (rowData, columnIndex, cellValue) => {

            populateCalcStats(columnIndex);

            return Ren.DataGridCellValues.applyCalcFunctions(
                cellValue,
                columnCalcFunctions[columnIndex],
                rowData.rowVals,
                columnIndex,
                rowData.group.summaryStats,
                overallSummaryStats,
                rowData.compressedRowVals
            );
        };

        /**
         * Gets the merged style of a row's row style functions, which is worked out from every
         * column, and not just those being drawn, then kept with the row's data.
         */
        const getRowStyle = (rowData) => {

            if (rowData.rowStyle !== undefined) return rowData.rowStyle;

            rowData.rowStyle = null;

            if (columnRowStyleFunctions) {

                for (let i = 0; i < columnRowStyleFunctions.length; i++) populateRowStyleStats(i);

                rowData.rowStyle = cellStyles.getRowStyle(
                    columnRowStyleFunctions,
                    (columnIndex) =>
                        calculateValue(rowData, columnIndex, readValue(rowData, columnIndex)),
                    rowData.rowVals,
                    rowData.group.summaryStats,
                    overallSummaryStats,
                    rowData.compressedRowVals
                );
            }

            return rowData.rowStyle;
        };

        const getCellStyle = (rowData, columnIndex, calculatedValue) => {

            populateCellStyleStats(columnIndex);

            return cellStyles.getCellStyle(
                getRowStyle(rowData),
                columnCellStyleFunctions[columnIndex],
                columnIndex,
                calculatedValue,
                rowData.rowVals,
                rowData.group.summaryStats,
                overallSummaryStats,
                rowData.compressedRowVals
            );
        };

        /**
         * Sets backgrounds[i] to the background colour the row's cell in columnIndexes[i] is
         * styled with, or null where it has none.  The row's data and style are made once for all
         * the columns.
         */
        const getBackgrounds = (rowIndex, columnIndexes, backgrounds) => {

            let rowData = null;

            for (let i = 0; i < columnIndexes.length; i++) {

                const columnIndex = columnIndexes[i];
                const hasCellStyle = !!columnCellStyleFunctions[columnIndex];

                if (!hasCellStyle && !columnRowStyleFunctions) {

                    backgrounds[i] = null;
                    continue;
                }

                rowData ??= createRowData(rowIndex);

                const style = hasCellStyle
                    ? getCellStyle(
                        rowData,
                        columnIndex,
                        calculateValue(rowData, columnIndex, readValue(rowData, columnIndex))
                    )
                    : getRowStyle(rowData);

                backgrounds[i] = cellStyles.getBackgroundColour(style);
            }
        };

        /**
         * Notes what a cell's menu is about, which it reads when it is opened.
         */
        const updateMenu = (cell, rowData, columnIndex, cellValue) => {

            const isNew = !cell.dataRowMenuState;
            const menuState = cell.dataRowMenuState ??= {};

            menuState.rowIndex = rowData.rowIndex;
            menuState.grouping = menuGrouping;
            menuState.cellValue = cellValue;
            menuState.rowVals = rowData.rowVals;

            if (isNew) contextMenuItems.addCellMenuItems(columnIndex, cell);
        };

        const drawCell = (cell, rowData, columnIndex) => {

            const { rowVals } = rowData;
            const cellValue = readValue(rowData, columnIndex);

            populateFormatStats(columnIndex);

            const calculatedValue = calculateValue(rowData, columnIndex, cellValue);

            const formattedValue = Ren.DataGridCellValues.setCellValue(
                cell,
                calculatedValue,
                columnValueFormats[columnIndex],
                columnFormatFunctions[columnIndex],
                rowVals,
                columnIndex,
                rowData.group.summaryStats,
                overallSummaryStats,
                rowData.compressedRowVals
            );

            if (columnCellRenderers[columnIndex]) {

                Ren.DataGridCellRenderers.renderCell(cell, columnCellRenderers[columnIndex], {
                    value: Ren.DataGridCellValues.getValueForCellRenderer(calculatedValue),
                    formattedValue,
                    rowVals,
                    rowIndex: rowData.rowIndex,
                    columnIndex,
                    isGroupRow: false
                });
            }

            const autoMenuName = getColumnAutoMenuName(columnIndex);

            if (autoMenuName) Ren.AutoMenu.applyMenu(cell, autoMenuName, cellValue);

            cellStyles.applyStyle(cell, getCellStyle(rowData, columnIndex, calculatedValue));

            updateMenu(cell, rowData, columnIndex, cellValue);
        };

        /**
         * Draws a row's cells, provideCell(r, columnIndex) giving the element for each.
         */
        const drawRow = (r, columnIndexes, provideCell) => {

            const rowData = createRowData(r - tabularData.HeadingCount);

            if (!rowData.group) return;

            for (let i = 0; i < columnIndexes.length; i++) {
                drawCell(provideCell(r, columnIndexes[i]), rowData, columnIndexes[i]);
            }
        };

        return {
            drawRow,
            getBackgrounds
        };
    };

    return {
        createPass
    };
};
