/**
 * Draws the cells of a data grid's group rows, the totals row among them, for
 * Ren.DataGridCellRenderer.
 */
Ren.DataGridGroupRowCells = (parts) => {

    const {
        tabularData,
        dataGroupingSettings,
        cellStyles,
        mergedBackgrounds,
        contextMenuItems,
        getColumnAutoMenuName
    } = parts;

    const { summaryStats } = dataGroupingSettings;

    const ALIGN_RIGHT_CLASS_NAME = "ren-data-grid__cell--align-right";
    const ALIGN_LEFT_CLASS_NAME = "ren-data-grid__cell--align-left";

    const rawValueReader = Ren.DataGridCellSelection_RawValueReader(
        tabularData,
        dataGroupingSettings
    );

    /**
     * Gets a value indicating whether the grouping's group rows show the column's raw value, which
     * is only so of a column it groups by without a calc function.
     */
    const isGroupedByRawValue = (grouping, columnIndex) => {

        const indexInGrouping = grouping.groupByColumnIndexes.indexOf(columnIndex);

        return indexInGrouping !== -1 && !grouping.groupByCalcFunctions?.[indexInGrouping];
    };

    /**
     * Gets the aggregation indicator for each of a grouping's columns, in columnIndexes order.
     */
    const getAggregationIndicators = (grouping, columnIndexes) => {

        const indicators = new Array(columnIndexes.length);
        const columnDefaults = dataGroupingSettings.columnDefaults;

        for (let i = 0; i < columnIndexes.length; i++) {

            const columnIndex = columnIndexes[i];
            const columnIdOrHeading = tabularData.columnResolver.getColumnIdOrHeading(columnIndex);

            const mode = Ren.AggregationIndicator.resolveMode(
                grouping.columns?.[columnIdOrHeading],
                columnDefaults?.[columnIdOrHeading],
                dataGroupingSettings.layout
            );

            indicators[i] = Ren.AggregationIndicator.getIndicator(
                mode,
                grouping.getColumnAggregationType(columnIndex)
            );
        }

        return indicators;
    };

    /**
     * Gets the alignment class each of a grouping's columns needs, in columnIndexes order: null
     * where its aggregated values align the same way as the column's own (see the style updater).
     */
    const getGroupCellAlignmentClassNames = (groupingColumnValueFormats, columnIndexes) => {

        const isArithmetic = Ren.SpreadsheetColumnFormatEnum.IsArithmetic;
        const classNames = new Array(columnIndexes.length);

        for (let i = 0; i < columnIndexes.length; i++) {

            const columnIndex = columnIndexes[i];
            const groupRightAligned = isArithmetic(groupingColumnValueFormats[columnIndex]);
            const columnFormat = tabularData.ColumnModels[columnIndex].ColumnFormat;
            const columnRightAligned = isArithmetic(columnFormat);

            if (groupRightAligned === columnRightAligned) {
                classNames[i] = null;
            }
            else {

                classNames[i] = groupRightAligned
                    ? ALIGN_RIGHT_CLASS_NAME
                    : ALIGN_LEFT_CLASS_NAME;
            }
        }

        return classNames;
    };

    /**
     * Creates a function that draws a row of a grouping, where it is one of the grouping's.  What
     * the rows of a grouping have in common is worked out once for all of them.
     */
    const createGroupingDrawer = (
        groupingIndex,
        columnIndexes,
        provideCell,
        overallSummaryStats,
        getDataRowBackgrounds) => {

        const groupings = dataGroupingSettings.groupings.entries;
        const grouping = groupings[groupingIndex];
        const groups = grouping.groups();

        if (!groups) return null;

        const columnFormats = dataGroupingSettings.getColumnValueFormats(grouping.columns);

        const {
            columnValueFormats,
            columnFormatFunctions,
            columnCellRenderers,
            columnCellStyleFunctions,
            columnRowStyleFunctions,
            columnMergesDataRowBackgrounds
        } = columnFormats;

        const hasStyleFunctions =
            !!columnRowStyleFunctions || columnCellStyleFunctions.some(Boolean);

        const aggregationIndicators = getAggregationIndicators(grouping, columnIndexes);
        const alignmentClassNames =
            getGroupCellAlignmentClassNames(columnValueFormats, columnIndexes);

        // The outermost grouping has no parent, and its one group spans the whole grid.
        const parentGrouping = groupings[grouping.parentGroupingIndex] ?? null;

        /**
         * Gets what a row's functions are given: its values, and the stats they read.
         */
        const createRowData = (group, groupIndex) => {

            const parentGroup = parentGrouping?.getGroupContainingGroup(groupIndex) ?? null;
            const compressedValues = group.groupValues.getRow(group.position);

            return {
                group,
                rowIndex: groupIndex + tabularData.DataRowCount,
                groupSummaryStats: parentGrouping ? parentGroup?.summaryStats : overallSummaryStats,
                styleStatsTarget: hasStyleFunctions
                    ? summaryStats.getGroupRowStatsTarget(grouping, group, parentGroup)
                    : null,
                rowVals: Ren.RowValues.getRowValuesForFormatFunction(
                    tabularData,
                    compressedValues,
                    true
                ),
                compressedRowVals: Ren.RowValues.getCompressedRowValuesForFormatFunction(
                    tabularData,
                    compressedValues
                )
            };
        };

        // Group values are compressed where possible.
        const readValue = ({ group }, columnIndex) =>
            tabularData.CompressionDictionary.decompressValue(
                group.groupValues.get(group.position, columnIndex),
                columnIndex
            );

        /**
         * Gets the merged style of a row's row style functions.
         */
        const getRowStyle = (rowData) => {

            if (!columnRowStyleFunctions) return null;

            for (let i = 0; i < columnRowStyleFunctions.length; i++) {

                if (!columnRowStyleFunctions[i]) continue;

                summaryStats.populateStatsUsedByFunctions(
                    columnRowStyleFunctions[i],
                    i,
                    parentGrouping,
                    rowData.styleStatsTarget
                );
            }

            return cellStyles.getRowStyle(
                columnRowStyleFunctions,
                (columnIndex) => readValue(rowData, columnIndex),
                rowData.rowVals,
                summaryStats.getGroupRowStats(rowData.styleStatsTarget),
                overallSummaryStats,
                rowData.compressedRowVals
            );
        };

        const getCellStyle = (rowData, rowStyle, columnIndex, cellValue) => {

            const cellStyleFunctions = columnCellStyleFunctions[columnIndex];
            const { styleStatsTarget } = rowData;

            if (cellStyleFunctions) {

                summaryStats.populateStatsUsedByFunctions(
                    cellStyleFunctions,
                    columnIndex,
                    parentGrouping,
                    styleStatsTarget
                );
            }

            const mergedBackground = columnMergesDataRowBackgrounds?.[columnIndex]
                ? mergedBackgrounds.getMergedBackground(
                    grouping,
                    rowData.group,
                    columnIndex,
                    getDataRowBackgrounds,
                    columnMergesDataRowBackgrounds
                )
                : null;

            // The group row's own style functions are given the last word.
            const baseStyle = mergedBackground
                ? Object.assign({ "background-color": mergedBackground }, rowStyle)
                : rowStyle;

            return cellStyles.getCellStyle(
                baseStyle,
                cellStyleFunctions,
                columnIndex,
                cellValue,
                rowData.rowVals,
                styleStatsTarget ? summaryStats.getGroupRowStats(styleStatsTarget) : null,
                overallSummaryStats,
                rowData.compressedRowVals
            );
        };

        const applyAutoMenu = (cell, columnIndex, cellValue) => {

            const autoMenuName = getColumnAutoMenuName(columnIndex);

            if (!autoMenuName) return;

            Ren.AutoMenu.applyMenu(
                cell,
                autoMenuName,
                isGroupedByRawValue(grouping, columnIndex)
                    ? cellValue
                    : rawValueReader.getSharedAggregateValue(grouping, columnIndex, cellValue)
            );
        };

        /**
         * Notes what a cell's menu is about, which it reads when it is opened.
         */
        const updateMenu = (cell, rowData, columnIndex, cellValue) => {

            const menuState = cell.groupRowMenuState ??= {};

            menuState.rowIndex = rowData.rowIndex;
            menuState.group = rowData.group;
            menuState.grouping = grouping;
            menuState.groupingIndex = groupingIndex;
            menuState.cellValue = cellValue;
            menuState.rowVals = rowData.rowVals;

            if (!cell.alreadyExisted) contextMenuItems.addGroupRowCellMenuItems(columnIndex, cell);
        };

        const drawCell = (cell, rowData, rowStyle, columnIndex, i) => {

            const { group, rowVals } = rowData;
            const cellValue = readValue(rowData, columnIndex);

            const formattedValue = Ren.DataGridCellValues.setCellValue(
                cell,
                cellValue,
                columnValueFormats[columnIndex],
                columnFormatFunctions[columnIndex],
                rowVals,
                columnIndex,
                rowData.groupSummaryStats,
                overallSummaryStats,
                rowData.compressedRowVals
            );

            // formattedRowValues is only used for the purpose of text measurement.
            group.formattedRowValues[columnIndex] = formattedValue;

            if (columnCellRenderers[columnIndex]) {

                Ren.DataGridCellRenderers.renderCell(cell, columnCellRenderers[columnIndex], {
                    value: Ren.DataGridCellValues.getValueForCellRenderer(cellValue),
                    formattedValue,
                    rowVals,
                    rowIndex: rowData.rowIndex,
                    columnIndex,
                    isGroupRow: true
                });
            }

            applyAutoMenu(cell, columnIndex, cellValue);

            cellStyles.applyStyle(cell, getCellStyle(rowData, rowStyle, columnIndex, cellValue));

            Ren.AggregationIndicator.applyToCell(
                cell,
                aggregationIndicators[i],
                formattedValue === "" || formattedValue == null ||
                    cell.classList.contains("ren-data-grid__cell--null")
            );

            const alignmentClassName = alignmentClassNames[i];

            cell.classList.toggle(
                ALIGN_RIGHT_CLASS_NAME,
                alignmentClassName === ALIGN_RIGHT_CLASS_NAME
            );

            cell.classList.toggle(
                ALIGN_LEFT_CLASS_NAME,
                alignmentClassName === ALIGN_LEFT_CLASS_NAME
            );

            if (!cell.alreadyExisted) {

                cell.classList.add(
                    "ren-data-grid__cell--group",
                    Ren.DataGridAlignment.getLevelClassName(groupingIndex)
                );
            }

            updateMenu(cell, rowData, columnIndex, cellValue);
        };

        return (r) => {

            const groupIndex = r - tabularData.HeadingCount - tabularData.DataRowCount;
            const group = groups.get(groupIndex);

            if (!group) return;

            const rowData = createRowData(group, groupIndex);
            const rowStyle = getRowStyle(rowData);

            for (let i = 0; i < columnIndexes.length; i++) {

                const columnIndex = columnIndexes[i];

                if (columnFormatFunctions[columnIndex]) {

                    summaryStats.lazyPopulateSummaryStats(
                        columnFormats,
                        columnIndex,
                        parentGrouping
                    );
                }

                drawCell(provideCell(r, columnIndex), rowData, rowStyle, columnIndex, i);
            }
        };
    };

    /**
     * Draws the cells of group rows, provideCell(r, columnIndex) giving the element for each.
     *
     * @param {function} getDataRowBackgrounds - See Ren.DataGridDataRowCells' getBackgrounds.
     */
    const drawRows = (
        groupRs,
        columnIndexes,
        provideCell,
        overallSummaryStats,
        getDataRowBackgrounds) => {

        if (groupRs.length === 0) return;

        for (let i = 0; i < dataGroupingSettings.groupings.entries.length; i++) {

            const drawRow = createGroupingDrawer(
                i,
                columnIndexes,
                provideCell,
                overallSummaryStats,
                getDataRowBackgrounds
            );

            if (drawRow) groupRs.forEach(r => drawRow(r));
        }
    };

    return {
        drawRows
    };
};
