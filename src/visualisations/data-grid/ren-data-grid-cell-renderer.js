Ren.DataGridCellRenderer = (
    tabularData,
    visualisation,
    dataGroupingSettings,
    expandedGroups,
    dataGridSections,
    gridState,
    rowIndexesIncHeadingsRendered,
    columnIndexesRendered,
    dataGridCellSelection,
    dataGridScrollPos,
    freezePanesCoords,
    contextMenu,
    contextMenuItems,
    dataGridColumnLeftPositions) => {

    let cachedRowIndexesInView = null;

    const cellStyles = Ren.DataGridCellStyles(gridState.dataGridGuid);

    const mergedBackgrounds = Ren.DataGridMergedBackgrounds(tabularData, dataGroupingSettings);

    const columnAutoMenuNames = [];

    const rawValueReader = Ren.DataGridCellSelection_RawValueReader(
        tabularData,
        dataGroupingSettings
    );

    /**
     * Gets the name of the auto menu (e.g. "product-code") the column's cells are given, or null.
     */
    const getColumnAutoMenuName = (columnIndex) => {

        let menuName = columnAutoMenuNames[columnIndex];

        if (menuName === undefined) {

            menuName = Ren.AutoMenu.getMenuNameForColumn(tabularData.ColumnModels[columnIndex]);

            columnAutoMenuNames[columnIndex] = menuName;
        }

        return menuName;
    };

    /**
     * Gets a value indicating whether the grouping's group rows show the column's raw value, which
     * is only so of a column it groups by without a calc function.
     */
    const isGroupedByRawValue = (grouping, columnIndex) => {

        const indexInGrouping = grouping.groupByColumnIndexes.indexOf(columnIndex);

        return indexInGrouping !== -1 && !grouping.groupByCalcFunctions?.[indexInGrouping];
    };

    const clearCache = () => {

        cachedRowIndexesInView = null;
        mergedBackgrounds.clear();
    };

    const getRowClassName = (r) => `ren-data-grid__row-heading ren-r-${r}`;
    const getColumnClassName = (c) => `ren-data-grid__column-heading ren-c-${c}`;
    const getCellClassName = (c, r) => `ren-data-grid__cell ren-c-${c} ren-r-${r}`;
    const getHeaderCellClassName = (c, r) => `ren-data-grid__cell ren-h ren-c-${c} ren-r-${r}`;

    /**
     * Renders the row headings for the heading row(s).
     */
    const renderRowHeadingsForHeadingRows = () => {

        const fragment = document.createDocumentFragment();

        const rowHeading0 = document.createElement("div");
        rowHeading0.className = "ren-data-grid__row-heading ren-r-0";
        fragment.appendChild(rowHeading0);

        if (tabularData.HasSubheadings) {

            const rowHeading1 = document.createElement("div");
            rowHeading1.className = "ren-data-grid__row-heading ren-r-1";
            fragment.appendChild(rowHeading1);
        }

        dataGridSections.frozenTopLeftSection.appendChild(fragment);
    };

    const rowHeadingsRendered = new Set();
    const rowHeadingElements = new Map();

    /**
     * Renders the row headings for all rows except the heading rows.
     */
    const renderRowHeadings = (rowIndexes) => {

        if (rowIndexes.length === 0) return;

        const fragment = document.createDocumentFragment();

        for (let i = 0; i < rowIndexes.length; i++) {

            const r = rowIndexes[i];
            if (rowHeadingsRendered.has(r)) continue;

            const rowHeading = document.createElement("div");
            rowHeading.className = getRowClassName(r);
            fragment.appendChild(rowHeading);

            rowHeadingsRendered.add(r);
            rowHeadingElements.set(r, rowHeading);
        }

        if (fragment.childNodes.length > 0) {

            dataGridSections.frozenLeftSection.appendChild(fragment);
            dataGridCellSelection.onRowsRendered();
        }
    };

    /**
     * Visits the indexes (including headings) of the rows in the page: the heading rows, which are
     * always rendered, and the rows with a row heading.
     */
    const forEachRenderedRow = (callback) => {

        for (let r = 0; r < tabularData.HeadingCount; r++) callback(r);

        rowHeadingsRendered.forEach(callback);
    };

    const renderColumnHeadings = () => {

        const groupCtrlsFragment = document.createDocumentFragment();
        const topLeftFragment = document.createDocumentFragment();
        const topFragment = document.createDocumentFragment();

        const groupCtrlsHeading = document.createElement("div");
        groupCtrlsHeading.className = "ren-data-grid__group-ctrls-heading";
        groupCtrlsFragment.appendChild(groupCtrlsHeading);

        for (let columnIndex = 0; columnIndex < tabularData.ColumnCount; columnIndex++) {

            const columnHeading = document.createElement("div");
            columnHeading.className = getColumnClassName(columnIndex);
            columnHeading.title = getColumnHeadingTooltip(columnIndex);

            // Column headings are always frozen vertically.

            if (columnIndex < freezePanesCoords.x) {

                topLeftFragment.appendChild(columnHeading);
            }
            else {

                topFragment.appendChild(columnHeading);
            }

            contextMenuItems.addColumnMenuItems(columnIndex, columnHeading);
        }

        dataGridSections.frozenTopLeftSection.appendChild(groupCtrlsFragment);
        dataGridSections.frozenTopLeftSection.appendChild(topLeftFragment);
        dataGridSections.frozenTopSection.appendChild(topFragment);
    };

    const headerCellDownArrowRenderer = Ren.DataGridCellRenderer_HeaderCellDownArrowRenderer(
        tabularData,
        visualisation,
        dataGroupingSettings,
        gridState,
        dataGridCellSelection,
        contextMenuItems
    );

    /**
     * Applies the display transforms used for header cell text: __Zero yields an empty header, and
     * __ is replaced with a right arrow (for auto-added columns).
     */
    const applyHeaderValueTransforms = (cellValue) => {

        if (cellValue === "__Zero") cellValue = "";

        return cellValue?.replace("__", " ► ");
    };

    /**
     * Gets the text to display for a column's main heading, honouring any heading override.  An
     * empty-string override is a heading deliberately blanked (e.g. a tick column's), so is
     * honoured.
     */
    const getColumnHeadingText = (columnIndex) => {

        const override = gridState.getDisplayHeadingOverride(columnIndex);
        return override ?? tabularData.ColumnModels[columnIndex].Heading;
    };

    /**
     * Gets the tooltip text for a column's heading cell, which is blank other than the tooltip.
     */
    const getColumnHeadingTooltip = (columnIndex) => {

        return applyHeaderValueTransforms(getColumnHeadingText(columnIndex)) || "";
    };

    /**
     * Adds a header cell to the datagrid.
     */
    const addHeaderCell = (columnIndex, rowIndex, cellValue) => {

        cellValue = applyHeaderValueTransforms(cellValue);

        const wrappedCellValue = Ren.HtmlUtils.create("div")
            ._addClass("ren-data-grid__header-cell-value")
            ._html(cellValue);

        const section = columnIndex < freezePanesCoords.x ?
            dataGridSections.frozenTopLeftSection :
            dataGridSections.frozenTopSection;

        const downArrowButton =
            headerCellDownArrowRenderer.createHeaderCellDownArrowButton(columnIndex);

        const cell = Ren.HtmlUtils.create("div")
            ._addClass(getHeaderCellClassName(columnIndex, rowIndex))
            ._append(wrappedCellValue)
            ._append(downArrowButton);

        Ren.ContextMenuRegistry.useButtonMenuForRightClick(
            cell,
            downArrowButton.querySelector(".ren-data-grid__header-cell-down-arrow-button"),
            () => Ren.DataGridSimpleHeadings.isEnabled(visualisation)
        );

        section.appendChild(cell);

        return cell;
    };

    /**
     * Gets the row indexes (inc.  headings) of the rows currently in view, based on the datagrid's
     * scroll position.
     */
    const getRowIndexesIncHeadingsInView = () => {

        const rowLayout = Ren.DataGridRowLayout.getLayout(
            tabularData,
            visualisation,
            dataGroupingSettings
        );

        const startRowY = Math.floor(rowLayout.getRowYAt(dataGridScrollPos.y));
        const stopRowY = Math.ceil(rowLayout.getRowYAt(dataGridScrollPos.y + 1600));

        if (cachedRowIndexesInView &&
            cachedRowIndexesInView.startRowY === startRowY &&
            cachedRowIndexesInView.stopRowY === stopRowY) {

            return cachedRowIndexesInView.rowIndexesIncHeadings;
        }

        const rowYIndexes = dataGroupingSettings.rowYIndexes;

        const rowIndexesIncHeadings = tabularData.HasSubheadings ? [0, 1] : [0];

        // Read from the inverse of rowYs, as scanning rowYs would visit every row.  Each row shown
        // has a y of its own, so this finds the same rows.  The heading rows' ys are below
        // HeadingCount, so are left out here as they are added above.
        const fromY = Math.max(startRowY, tabularData.HeadingCount);
        const toY = Math.min(stopRowY, rowYIndexes.length);

        for (let y = fromY; y < toY; y++) {

            const r = rowYIndexes[y];

            if (r !== undefined) rowIndexesIncHeadings.push(r);
        }

        if (dataGroupingSettings.totalsRow.position === Ren.DataGridTotalsRowPositionEnum.BottomFixed) {

            // Always rendered in Bottom - Fixed mode, rather than once scrolled to the bottom.

            const totalsRowIndexIncHeadings =
                dataGroupingSettings.groupings.totalsRowIndex() + tabularData.HeadingCount;

            if (totalsRowIndexIncHeadings !== -1) {
                rowIndexesIncHeadings.push(totalsRowIndexIncHeadings);
            }
        }

        cachedRowIndexesInView = { startRowY, stopRowY, rowIndexesIncHeadings };

        return rowIndexesIncHeadings;
    };

    // How far (in rows) beyond those rendered as in view a row has to be before it is removed, so
    // that scrolling back and forth a little doesn't keep removing and re-rendering rows.
    const outOfViewRowMargin = 100;

    /**
     * Removes the rows that are well out of view from the DOM, so that the page doesn't keep
     * growing (and restyling it keep getting slower) as the grid is scrolled.  The heading rows
     * and the frozen rows are always kept.
     */
    const removeRowsOutOfView = () => {

        const rowYs = dataGroupingSettings.rowYs;
        const { startRowY, stopRowY } = cachedRowIndexesInView;
        const keepFromY = startRowY - outOfViewRowMargin;
        const keepToY = stopRowY + outOfViewRowMargin;
        const totalsRowIndexIncHeadings =
            dataGroupingSettings.groupings.totalsRowIndex() + tabularData.HeadingCount;

        const rowIndexesIncHeadingsToRemove = [];

        rowIndexesIncHeadingsRendered.forEach(r => {

            if (r < tabularData.HeadingCount || r === totalsRowIndexIncHeadings) return;

            const rowY = rowYs[r];

            if (rowY === undefined || rowY < freezePanesCoords.y + 1) return;
            if (rowY >= keepFromY && rowY < keepToY) return;

            rowIndexesIncHeadingsToRemove.push(r);
        });

        for (let i = 0; i < rowIndexesIncHeadingsToRemove.length; i++) {

            const r = rowIndexesIncHeadingsToRemove[i];

            rowIndexesIncHeadingsRendered.delete(r);
            renderedCellsCache.removeRow(r);

            rowHeadingElements.get(r)?.remove();
            rowHeadingElements.delete(r);
            rowHeadingsRendered.delete(r);

            if (r - tabularData.HeadingCount >= tabularData.DataRowCount) {

                dataGridSections.frozenLeftSection
                    .querySelector(".ren-data-grid__group-ctrls.ren-r-" + r)
                    ?.remove();
            }
        }
    };

    /**
     * Renders any rows that are currently in view and have not been rendered yet, first removing
     * any that are well out of view.
     */
    const renderNewlyVisibleRows = () => {

        // First, as the view may have moved sideways, and new rows are given the columns near it.
        renderAnyNewlyVisibleColumns();

        const rowIndexesIncHeadingsInView = getRowIndexesIncHeadingsInView();

        const rowIndexesIncHeadingsToRender = rowIndexesIncHeadingsInView
            .filter(r => !rowIndexesIncHeadingsRendered.has(r));

        if (rowIndexesIncHeadingsToRender.length === 0) return;

        removeRowsOutOfView();

        renderRowHeadings(rowIndexesIncHeadingsToRender);

        const visibleColumnIndexes = gridState.visibleColumnIndexes();
        const columnIndexesToRender = [];

        for (let i = 0; i < visibleColumnIndexes.length; i++) {

            if (columnIndexesRendered.has(visibleColumnIndexes[i])) {
                columnIndexesToRender.push(visibleColumnIndexes[i]);
            }
        }

        renderCells(rowIndexesIncHeadingsToRender, columnIndexesToRender);

        Ren.GroupCtrls.renderGroupCtrls(
            rowIndexesIncHeadingsToRender,
            dataGridSections.frozenLeftSection,
            tabularData,
            dataGroupingSettings,
            expandedGroups,
            contextMenu,
            gridState
        );

        dataGridCellSelection.addRowHeadingContextMenus(rowIndexesIncHeadingsToRender);

        Ren.ArrayUtils.pushAll(rowIndexesIncHeadingsToRecord, rowIndexesIncHeadingsToRender);
    };

    // Rows rendered but not yet recorded in rowIndexesIncHeadingsRendered, which they are on the
    // next repaint, or the next frame after a scroll (see recordRenderedRows).
    let rowIndexesIncHeadingsToRecord = [];

    /**
     * Records the rows rendered since this was last called in rowIndexesIncHeadingsRendered.
     */
    const recordRenderedRows = () => {

        if (rowIndexesIncHeadingsToRecord.length === 0) return;

        const rowIndexesIncHeadings = rowIndexesIncHeadingsToRecord;
        rowIndexesIncHeadingsToRecord = [];

        for (let i = 0; i < rowIndexesIncHeadings.length; i++) {

            // Not where the row has been removed again since, being out of view by now.
            if (rowHeadingsRendered.has(rowIndexesIncHeadings[i])) {
                rowIndexesIncHeadingsRendered.add(rowIndexesIncHeadings[i]);
            }
        }
    };

    Ren.Messages.Requests.repaint.handle(() => {

        if (visualisation.isDestroyed) return false;

        recordRenderedRows();
    });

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
                    ? "ren-data-grid__cell--align-right"
                    : "ren-data-grid__cell--align-left";
            }
        }

        return classNames;
    };

    const populateStatsUsedByStyleFunctions = (columnStyleFunctions, grouping,
        groupRowStatsTarget) => {

        for (let columnIndex = 0; columnIndex < columnStyleFunctions.length; columnIndex++) {

            if (!columnStyleFunctions[columnIndex]) continue;

            dataGroupingSettings.summaryStats.populateStatsUsedByFunctions(
                columnStyleFunctions[columnIndex],
                columnIndex,
                grouping,
                groupRowStatsTarget
            );
        }
    };

    /**
     * Renders the cells of the specified rows and columns.  With keepsUnchangedContent, a cell
     * already rendered is only touched where what it shows has changed.
     */
    const renderCells =(rowIndexesIncHeadingsToRender, columnIndexes, keepsUnchangedContent) => {

        if (rowIndexesIncHeadingsToRender.length === 0 || columnIndexes.length === 0) return;

        // The rendered cells that are being drawn elsewhere first, as { cell, draft }.
        const drafts = keepsUnchangedContent ? [] : null;

        const overallSummaryStats = dataGroupingSettings.groupings.firstGroupOfOutermostGrouping()?.summaryStats;
        const columnFormats = dataGroupingSettings.getDataRowsColumnFormats();
        const columnValueFormats = columnFormats.columnValueFormats;
        const columnFormatFunctions = columnFormats.columnFormatFunctions;
        const columnCalcFunctions = columnFormats.columnCalcFunctions;
        const anyColumnHasFormatFunction = columnFormatFunctions.some(Boolean);
        const anyColumnHasCalcFunction = columnCalcFunctions.some(Boolean);
        const columnCellRenderers = columnFormats.columnCellRenderers;
        const columnCellStyleFunctions = columnFormats.columnCellStyleFunctions;
        const columnRowStyleFunctions = columnFormats.columnRowStyleFunctions;

        /**
         * Gets the merged style of a data row's row style functions, which is worked out from
         * every column, and not just those being rendered, then cached with the row's data.
         */
        const getDataRowStyle = (rowData, grouping) => {

            if (rowData.rowStyle !== undefined) return rowData.rowStyle;

            if (!columnRowStyleFunctions) {

                rowData.rowStyle = null;
                return null;
            }

            const groupSummaryStats = rowData.group.summaryStats;

            const getValue = (columnIndex) => {

                dataGroupingSettings.summaryStats.populateStatsUsedByFunctions(
                    columnCalcFunctions[columnIndex],
                    columnIndex,
                    grouping
                );

                return applyCalcFunctions(
                    tabularData.CompressionDictionary.decompressValue(
                        rowData.rowModel.CV[columnIndex],
                        columnIndex
                    ),
                    columnCalcFunctions[columnIndex],
                    rowData.rowVals,
                    columnIndex,
                    groupSummaryStats,
                    overallSummaryStats,
                    rowData.compressedRowVals
                );
            };

            populateStatsUsedByStyleFunctions(columnRowStyleFunctions, grouping);

            rowData.rowStyle = cellStyles.getRowStyle(
                columnRowStyleFunctions,
                getValue,
                rowData.rowVals,
                groupSummaryStats,
                overallSummaryStats,
                rowData.compressedRowVals
            );

            return rowData.rowStyle;
        };

        const createRowData = (rowIndex) => {

            const isDataRow = rowIndex >= 0 && tabularData.isDataRow(rowIndex);

            const rowData = {
                isDataRow,
                rowIndex,
                rowModel: null,
                group: null,
                rowVals: null,
                compressedRowVals: null,
                rowStyle: undefined
            };

            if (isDataRow) {

                rowData.rowModel = tabularData.RowModels[rowIndex];
                rowData.group = dataGroupingSettings.groupings.getGroupContainingRow(rowIndex);

                rowData.rowVals = Ren.RowValues.getRowValuesForFormatFunction(
                    tabularData,
                    rowData.rowModel.CV,
                    true
                );

                rowData.compressedRowVals = Ren.RowValues.getCompressedRowValuesForFormatFunction(
                    tabularData,
                    rowData.rowModel.CV
                );
            }

            return rowData;
        };

        const rowDataCache = new Map();

        for (let ri = 0; ri < rowIndexesIncHeadingsToRender.length; ri++) {

            const r = rowIndexesIncHeadingsToRender[ri];

            rowDataCache.set(r, createRowData(r - tabularData.HeadingCount));
        }

        const dataRowsGrouping = dataGroupingSettings.groupings.entries[0];

        // The columns whose cell style functions have had the stats they read populated, which
        // takes parsing the functions, so is done once per column rather than once per row.
        const statsPopulatedColumnIndexes = new Set();

        /**
         * Sets backgrounds[i] to the background colour the data row's cell in columnIndexes[i] is
         * styled with, or null where it has none.  The row's data and style are made once for all
         * the columns.
         */
        const getDataRowBackgrounds = (rowIndex, columnIndexes, backgrounds) => {

            let rowData = null;
            let rowStyle = null;

            for (let i = 0; i < columnIndexes.length; i++) {

                const columnIndex = columnIndexes[i];
                const cellStyleFunctions = columnCellStyleFunctions[columnIndex];

                if (!cellStyleFunctions && !columnRowStyleFunctions) {

                    backgrounds[i] = null;
                    continue;
                }

                if (!rowData) {

                    rowData = createRowData(rowIndex);
                    rowStyle = getDataRowStyle(rowData, dataRowsGrouping);
                }

                backgrounds[i] = getDataRowCellBackground(
                    rowData,
                    rowStyle,
                    columnIndex,
                    cellStyleFunctions
                );
            }
        };

        /**
         * Gets the background colour of a data row's cell, given the row's data and style.
         */
        const getDataRowCellBackground = (rowData, rowStyle, columnIndex, cellStyleFunctions) => {

            if (!cellStyleFunctions) return cellStyles.getBackgroundColour(rowStyle);

            if (!statsPopulatedColumnIndexes.has(columnIndex)) {

                dataGroupingSettings.summaryStats.populateStatsUsedByFunctions(
                    cellStyleFunctions,
                    columnIndex,
                    dataRowsGrouping
                );

                statsPopulatedColumnIndexes.add(columnIndex);
            }

            const calculatedValue = applyCalcFunctions(
                tabularData.CompressionDictionary.decompressValue(
                    rowData.rowModel.CV[columnIndex],
                    columnIndex
                ),
                columnCalcFunctions[columnIndex],
                rowData.rowVals,
                columnIndex,
                rowData.group.summaryStats,
                overallSummaryStats,
                rowData.compressedRowVals
            );

            return cellStyles.getBackgroundColour(
                cellStyles.getCellStyle(
                    rowStyle,
                    cellStyleFunctions,
                    columnIndex,
                    calculatedValue,
                    rowData.rowVals,
                    rowData.group.summaryStats,
                    overallSummaryStats,
                    rowData.compressedRowVals
                )
            );
        };

        const groupingsEntriesLength = dataGroupingSettings.groupings.entries.length;

        const fragments = {
            frozenTopLeftSection: document.createDocumentFragment(),
            frozenLeftSection: document.createDocumentFragment(),
            frozenTopSection: document.createDocumentFragment(),
            dataGridMainSection: document.createDocumentFragment()
        };

        // Data rows are rendered once, outside the groupings' passes, as their stats are read from
        // the groups of the data rows' grouping whichever pass renders them.  Their menus stand for
        // the grouping one in from the outermost, or none where there is only the one grouping.
        const dataRowsMenuGrouping = groupingsEntriesLength > 1
            ? dataGroupingSettings.groupings.entries[groupingsEntriesLength - 2]
            : null;

        for (let ri = 0; ri < rowIndexesIncHeadingsToRender.length; ri++) {

            const r = rowIndexesIncHeadingsToRender[ri];
            const rowData = rowDataCache.get(r);
            const rowIndex = rowData.rowIndex;

            if (!rowData.isDataRow) continue;

            const group = rowData.group;
            if (!group) continue;

            const rowModel = rowData.rowModel;
            const rowVals = rowData.rowVals;

            for (let ci = 0; ci < columnIndexes.length; ci++) {

                const columnIndex = columnIndexes[ci];

                if (anyColumnHasFormatFunction) {

                    dataGroupingSettings.summaryStats.lazyPopulateSummaryStats(
                        columnFormats,
                        columnIndex,
                        dataRowsGrouping
                    );
                }

                // setCellValue passes the stats to data-row calc functions too.
                if (anyColumnHasCalcFunction) {

                    dataGroupingSettings.summaryStats.populateStatsUsedByFunctions(
                        columnCalcFunctions[columnIndex],
                        columnIndex,
                        dataRowsGrouping
                    );
                }

                const cell = addCellToFragment(columnIndex, r, fragments, drafts);

                const compressedValue = rowModel.CV[columnIndex];

                const cellValue = tabularData.CompressionDictionary.decompressValue(
                    compressedValue,
                    columnIndex
                );

                const calculatedValue = applyCalcFunctions(
                    cellValue,
                    columnCalcFunctions[columnIndex],
                    rowVals,
                    columnIndex,
                    group.summaryStats,
                    overallSummaryStats,
                    rowData.compressedRowVals
                );

                const formattedValue = setCellValue(
                    cell,
                    calculatedValue,
                    columnValueFormats[columnIndex],
                    columnFormatFunctions[columnIndex],
                    rowVals,
                    columnIndex,
                    group.summaryStats,
                    overallSummaryStats,
                    rowData.compressedRowVals
                );

                if (columnCellRenderers[columnIndex]) {

                    Ren.DataGridCellRenderers.renderCell(cell, columnCellRenderers[columnIndex], {
                        value: getValueForCellRenderer(calculatedValue),
                        formattedValue,
                        rowVals,
                        rowIndex,
                        columnIndex,
                        isGroupRow: false
                    });
                }

                const autoMenuName = getColumnAutoMenuName(columnIndex);

                if (autoMenuName) {
                    Ren.AutoMenu.applyMenu(cell, autoMenuName, cellValue);
                }

                const cellStyleFunctions = columnCellStyleFunctions[columnIndex];

                if (cellStyleFunctions) {

                    dataGroupingSettings.summaryStats.populateStatsUsedByFunctions(
                        cellStyleFunctions,
                        columnIndex,
                        dataRowsGrouping
                    );
                }

                cellStyles.applyStyle(
                    cell,
                    cellStyles.getCellStyle(
                        getDataRowStyle(rowData, dataRowsGrouping),
                        cellStyleFunctions,
                        columnIndex,
                        calculatedValue,
                        rowVals,
                        group.summaryStats,
                        overallSummaryStats,
                        rowData.compressedRowVals
                    )
                );

                const menuState = cell.dataRowMenuState;

                if (menuState) {

                    menuState.rowIndex = rowIndex;
                    menuState.grouping = dataRowsMenuGrouping;
                    menuState.cellValue = cellValue;
                    menuState.rowVals = rowVals;
                }
                else {

                    cell.dataRowMenuState = {
                        rowIndex,
                        grouping: dataRowsMenuGrouping,
                        cellValue,
                        rowVals
                    };

                    contextMenuItems.addCellMenuItems(columnIndex, cell);
                }
            }
        }

        for (let i = 0; i < groupingsEntriesLength; i++) {

            const grouping = dataGroupingSettings.groupings.entries[i];
            const groupingColumnFormats = dataGroupingSettings.getColumnValueFormats(grouping.columns);
            const groupingColumnValueFormats = groupingColumnFormats.columnValueFormats;
            const groupingColumnFormatFunctions = groupingColumnFormats.columnFormatFunctions;
            const anyGroupingColumnHasFormatFunction = groupingColumnFormatFunctions.some(Boolean);
            const groupingColumnCellRenderers = groupingColumnFormats.columnCellRenderers;
            const groupingColumnCellStyleFunctions = groupingColumnFormats.columnCellStyleFunctions;
            const groupingColumnRowStyleFunctions = groupingColumnFormats.columnRowStyleFunctions;
            const groupingColumnMergesDataRowBackgrounds =
                groupingColumnFormats.columnMergesDataRowBackgrounds;
            const anyGroupingColumnHasCellStyleFunction =
                groupingColumnCellStyleFunctions.some(Boolean);
            const groups = grouping.groups();
            const aggregationIndicators = groups ? getAggregationIndicators(grouping, columnIndexes) : null;

            const alignmentClassNames = groups
                ? getGroupCellAlignmentClassNames(groupingColumnValueFormats, columnIndexes)
                : null;

            let parentGrouping = null;

            if (grouping.parentGroupingIndex || grouping.parentGroupingIndex === 0) {

                parentGrouping = dataGroupingSettings.groupings.entries[grouping.parentGroupingIndex];
            }

            for (let ri = 0; ri < rowIndexesIncHeadingsToRender.length; ri++) {

                const r = rowIndexesIncHeadingsToRender[ri];
                const rowData = rowDataCache.get(r);
                const rowIndex = rowData.rowIndex;

                if (rowIndex < 0 || rowData.isDataRow) continue;

                if (groups && r >= tabularData.DataRowCount) { // group row

                    const groupIndex = rowIndex - tabularData.DataRowCount;
                    const group = groups.get(groupIndex);

                    if (!group) continue;

                    // The outermost grouping has no parent, and its one group spans the whole grid.
                    let groupSummaryStats = overallSummaryStats;
                    let parentGroup = null;

                    if (parentGrouping) {

                        parentGroup = parentGrouping.getGroupContainingGroup(groupIndex);
                        groupSummaryStats = parentGroup?.summaryStats;
                    }

                    const styleStatsTarget =
                        groupingColumnRowStyleFunctions || anyGroupingColumnHasCellStyleFunction
                            ? dataGroupingSettings.summaryStats.getGroupRowStatsTarget(
                                grouping,
                                group,
                                parentGroup
                            )
                            : null;

                    const groupValues = group.groupValues;
                    const groupPosition = group.position;
                    const groupRow = groupValues.getRow(groupPosition);

                    const rowVals = Ren.RowValues.getRowValuesForFormatFunction(
                        tabularData,
                        groupRow,
                        true
                    );

                    // The group row's values are already compressed.
                    const compressedGroupRowValues =
                        Ren.RowValues.getCompressedRowValuesForFormatFunction(
                            tabularData,
                            groupRow
                        );

                    let rowStyle = null;

                    if (groupingColumnRowStyleFunctions) {

                        populateStatsUsedByStyleFunctions(
                            groupingColumnRowStyleFunctions,
                            parentGrouping,
                            styleStatsTarget
                        );

                        rowStyle = cellStyles.getRowStyle(
                            groupingColumnRowStyleFunctions,
                            (c) => tabularData.CompressionDictionary.decompressValue(
                                groupValues.get(groupPosition, c),
                                c
                            ),
                            rowVals,
                            dataGroupingSettings.summaryStats.getGroupRowStats(styleStatsTarget),
                            overallSummaryStats,
                            compressedGroupRowValues
                        );
                    }

                    for (let ci = 0; ci < columnIndexes.length; ci++) {

                        const columnIndex = columnIndexes[ci];

                        if (anyGroupingColumnHasFormatFunction) {

                            dataGroupingSettings.summaryStats.lazyPopulateSummaryStats(
                                groupingColumnFormats,
                                columnIndex,
                                parentGrouping
                            );
                        }

                        const cell = addCellToFragment(columnIndex, r, fragments, drafts);

                        // Group values are compressed where possible, so decompress for display.
                        const cellValue = tabularData.CompressionDictionary.decompressValue(
                            groupValues.get(groupPosition, columnIndex),
                            columnIndex
                        );

                        const formattedValue = setCellValue(
                            cell,
                            cellValue,
                            groupingColumnValueFormats[columnIndex],
                            groupingColumnFormatFunctions[columnIndex],
                            rowVals,
                            columnIndex,
                            groupSummaryStats,
                            overallSummaryStats,
                            compressedGroupRowValues
                        );

                        // formattedRowValues is only used for the purpose of text measurement.
                        group.formattedRowValues[columnIndex] = formattedValue;

                        const cellRenderer = groupingColumnCellRenderers[columnIndex];

                        if (cellRenderer) {

                            Ren.DataGridCellRenderers.renderCell(cell, cellRenderer, {
                                value: getValueForCellRenderer(cellValue),
                                formattedValue,
                                rowVals,
                                rowIndex,
                                columnIndex,
                                isGroupRow: true
                            });
                        }

                        const autoMenuName = getColumnAutoMenuName(columnIndex);

                        if (autoMenuName) {

                            Ren.AutoMenu.applyMenu(
                                cell,
                                autoMenuName,
                                isGroupedByRawValue(grouping, columnIndex)
                                    ? cellValue
                                    : rawValueReader.getSharedAggregateValue(
                                        grouping,
                                        columnIndex,
                                        cellValue
                                    )
                            );
                        }

                        const cellStyleFunctions = groupingColumnCellStyleFunctions[columnIndex];

                        if (cellStyleFunctions) {

                            dataGroupingSettings.summaryStats.populateStatsUsedByFunctions(
                                cellStyleFunctions,
                                columnIndex,
                                parentGrouping,
                                styleStatsTarget
                            );
                        }

                        const mergesBackground =
                            groupingColumnMergesDataRowBackgrounds?.[columnIndex];

                        const mergedBackground = mergesBackground
                            ? mergedBackgrounds.getMergedBackground(
                                grouping,
                                group,
                                columnIndex,
                                getDataRowBackgrounds,
                                groupingColumnMergesDataRowBackgrounds
                            )
                            : null;

                        // The group row's own style functions are given the last word.
                        const baseStyle = mergedBackground
                            ? Object.assign({ "background-color": mergedBackground }, rowStyle)
                            : rowStyle;

                        cellStyles.applyStyle(
                            cell,
                            cellStyles.getCellStyle(
                                baseStyle,
                                cellStyleFunctions,
                                columnIndex,
                                cellValue,
                                rowVals,
                                styleStatsTarget
                                    ? dataGroupingSettings.summaryStats.getGroupRowStats(
                                        styleStatsTarget
                                    )
                                    : null,
                                overallSummaryStats,
                                compressedGroupRowValues
                            )
                        );

                        Ren.AggregationIndicator.applyToCell(
                            cell,
                            aggregationIndicators[ci],
                            formattedValue === "" || formattedValue == null ||
                                cell.classList.contains("ren-data-grid__cell--null")
                        );

                        const alignmentClassName = alignmentClassNames[ci];

                        cell.classList.toggle(
                            "ren-data-grid__cell--align-right",
                            alignmentClassName === "ren-data-grid__cell--align-right"
                        );

                        cell.classList.toggle(
                            "ren-data-grid__cell--align-left",
                            alignmentClassName === "ren-data-grid__cell--align-left"
                        );

                        const menuState = cell.groupRowMenuState ?? {};

                        menuState.rowIndex = rowIndex;
                        menuState.group = group;
                        menuState.grouping = grouping;
                        menuState.groupingIndex = i;
                        menuState.cellValue = cellValue;
                        menuState.rowVals = rowVals;

                        cell.groupRowMenuState = menuState;

                        if (!cell.alreadyExisted) {

                            cell.classList.add(
                                "ren-data-grid__cell--group",
                                Ren.DataGridAlignment.getLevelClassName(i)
                            );

                            tabularData.CompressionDictionary.compressValue(
                                cellValue,
                                columnIndex
                            );

                            contextMenuItems.addGroupRowCellMenuItems(columnIndex, cell);
                        }
                    }
                }
            }

        }

        if (fragments.frozenTopLeftSection.childNodes.length > 0) {
            dataGridSections.frozenTopLeftSection.appendChild(fragments.frozenTopLeftSection);
        }

        if (fragments.frozenLeftSection.childNodes.length > 0) {
            dataGridSections.frozenLeftSection.appendChild(fragments.frozenLeftSection);
        }

        if (fragments.frozenTopSection.childNodes.length > 0) {
            dataGridSections.frozenTopSection.appendChild(fragments.frozenTopSection);
        }

        if (fragments.dataGridMainSection.childNodes.length > 0) {
            dataGridSections.dataGridMainSection.appendChild(fragments.dataGridMainSection);
        }

        drafts?.forEach(({ cell, draft }) => applyDraft(cell, draft));

        cellStyles.writeRules();

        Ren.PopupReports.setupPopupReports();
    };

    const renderedCellsCache = Ren.DataGridRenderedCellsCache(tabularData);

    /**
     * Creates an empty copy of a rendered cell to draw it in, which shares its menu.
     */
    const createDraft = (cell) => {

        const draft = cell.cloneNode(false);

        draft.dataRowMenuState = cell.dataRowMenuState;
        draft.groupRowMenuState = cell.groupRowMenuState;
        draft.cellStyleClassName = cell.cellStyleClassName;

        return draft;
    };

    /**
     * Gets a value indicating whether two elements have the same content.  What is drawn on a
     * canvas can't be compared, so one is never the same as another.
     */
    const hasSameContent = (element, otherElement) => {

        const nodes = element.childNodes;
        const otherNodes = otherElement.childNodes;

        if (nodes.length !== otherNodes.length) return false;

        for (let i = 0; i < nodes.length; i++) {
            if (!nodes[i].isEqualNode(otherNodes[i])) return false;
        }

        return !otherElement.firstElementChild || !otherElement.querySelector("canvas");
    };

    /**
     * Makes a rendered cell the same as its draft, leaving alone whatever already is.
     */
    const applyDraft = (cell, draft) => {

        cell.cellStyleClassName = draft.cellStyleClassName;

        Array.from(cell.attributes).forEach(({ name }) => {

            if (!draft.hasAttribute(name)) cell.removeAttribute(name);
        });

        Array.from(draft.attributes).forEach(({ name, value }) => {

            if (cell.getAttribute(name) !== value) cell.setAttribute(name, value);
        });

        if (hasSameContent(cell, draft)) return;

        // Changing the text alone keeps any of it that is selected.
        const isTextOnly = (element) =>
            element.childNodes.length === 1 && element.firstChild.nodeType === Node.TEXT_NODE;

        if (isTextOnly(cell) && isTextOnly(draft)) {
            cell.firstChild.data = draft.firstChild.data;
        }
        else {

            cell.replaceChildren(...draft.childNodes);
        }
    };

    /**
     * Adds a cell DOM element to the appropriate fragment if it doesn't exist already.  Where
     * drafts are given, a draft is returned in place of a cell that does.
     */
    const addCellToFragment = (columnIndex, rowIndexIncHeadings, fragments, drafts) => {

        const existingCell = renderedCellsCache.get(rowIndexIncHeadings, columnIndex);

        if (existingCell) {

            existingCell.alreadyExisted = true;

            if (!drafts) return existingCell;

            const draft = createDraft(existingCell);

            draft.alreadyExisted = true;
            drafts.push({ cell: existingCell, draft });

            return draft;
        }

        const cell = document.createElement("div");
        cell.className = getCellClassName(columnIndex, rowIndexIncHeadings);

        let fragmentKey = 'dataGridMainSection';

        if (columnIndex < freezePanesCoords.x && rowIndexIncHeadings - 1 < freezePanesCoords.y) {
            fragmentKey = 'frozenTopLeftSection';
        }
        else if (columnIndex < freezePanesCoords.x) {

            fragmentKey = 'frozenLeftSection';
        }

        fragments[fragmentKey].appendChild(cell);

        renderedCellsCache.add(rowIndexIncHeadings, columnIndex, cell);

        return cell;
    };

    /**
     * Removes existing group rows from the DOM and from rowIndexesIncHeadingsRendered.
     */
    const removeRenderedGroupRows = () => {

        const rowIndexesIncHeadingsToRemove = Array.from(rowIndexesIncHeadingsRendered)
            .filter(r => r - tabularData.HeadingCount >= tabularData.DataRowCount);

        for (let i = 0; i < rowIndexesIncHeadingsToRemove.length; i++) {

            rowIndexesIncHeadingsRendered.delete(rowIndexesIncHeadingsToRemove[i]);
        }

        // Those not recorded yet would otherwise be recorded as rendered once they are gone.
        rowIndexesIncHeadingsToRecord = rowIndexesIncHeadingsToRecord.filter(r => !isGroupR(r));

        renderedCellsCache.removeGroupRows();

        const groupCells = dataGridSections.dataGrid.querySelectorAll(".ren-data-grid__cell--group");
        groupCells.forEach(cell => cell.remove());

        const groupCtrls = dataGridSections.dataGrid.querySelectorAll(".ren-data-grid__group-ctrls");
        groupCtrls.forEach(ctrl => ctrl.remove());
    };

    const applyCalcFunctions = (cellValue, calcFunction, rowDecompressedValues, columnIndex,
        groupSummaryStats, overallSummaryStats, compressedValues) => {

        if (!calcFunction?.length) return cellValue;

        for (let i = 0; i < calcFunction.length; i++) {

            try {

                cellValue = calcFunction[i](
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

    // A NULL is null in numeric columns, and the sentinel string in compressed ones.
    const getValueForCellRenderer = (cellValue) =>
        cellValue == null || cellValue === Ren.NullSentinel ? null : cellValue;

    const setCellValue = (cell, cellValue, columnFormat, formatFunction, rowDecompressedValues,
        columnIndex, groupSummaryStats, overallSummaryStats, compressedValues) => {

        // Clear any null styling from a prior render so it is only re-applied if the current
        // value (after calc function) is still null.
        cell.classList.remove("ren-data-grid__cell--null");

        // SQL NULL is the sentinel string in compressed columns, and null in numeric ones.
        const isNullSentinel = cellValue == null || cellValue === Ren.NullSentinel;

        // Numeric NULLs reach the format functions as the sentinel too, so that the "Show NULL
        // as" functions can recognise them.
        if (isNullSentinel) {
            cellValue = Ren.NullSentinel;
        }

        // Null sentinels embedded in a longer string (e.g. "\x01 ᵡ 3，val ᵡ 2") are shown as
        // "NULL".
        if (!isNullSentinel && typeof cellValue === "string" && cellValue.includes(Ren.NullSentinel)) {
            cellValue = cellValue.replaceAll(Ren.NullSentinel, Ren.NullSentinelDisplayLabel);
        }

        if (isNullSentinel && !formatFunction) {

            cell.classList.add("ren-data-grid__cell--null");
            cell.textContent = "";
            return "";
        }

        if (columnFormat === null && !formatFunction) {

            cell.textContent = isNullSentinel ? "" : cellValue;

            if (isNullSentinel) {
                cell.classList.add("ren-data-grid__cell--null");
            }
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

        // A null the format functions left as it was still reads as NULL, but one they turned into
        // an empty string was blanked on purpose (Show NULL as blank, Format as blank).
        if (isNullSentinel) {

            if (formattedValue == null || formattedValue === cellValue) {
                cell.classList.add("ren-data-grid__cell--null");
            }
        }

        if (typeof formattedValue === "string" && formattedValue.includes("<")) {
            cell.innerHTML = formattedValue;
        }
        else if (formattedValue === "" || formattedValue === null || formattedValue === undefined) {

            cell.textContent = "";
        }
        else if (formattedValue === Ren.NullSentinel) {

            cell.textContent = "";

            if (!cell.classList.contains("ren-data-grid__cell--null")) {
                cell.classList.add("ren-data-grid__cell--null");
            }
        }
        else {

            cell.textContent = formattedValue.toString();
        }

        return formattedValue;
    };

    /**
     * Adds context menu items to a row heading element.
     */
    const addRowHeadingContextMenu = (rowHeadingElement) => {

        contextMenuItems.addRowHeadingMenuItems(rowHeadingElement);
    };

    /**
     * Adds context menu items to all rendered row headings (for group rows).
     */
    const addContextMenuItemsToRowHeadings = () => {

        rowHeadingsRendered.forEach(rowIndex => {

            if (tabularData.isGroupRow(rowIndex)) {

                const rowHeading = document.querySelector(`.${gridState.dataGridGuid} .ren-data-grid__row-heading.ren-r-${rowIndex}`);

                if (rowHeading) {
                    addRowHeadingContextMenu(rowHeading);
                }
            }
        });
    };

    // A column's cells are rendered once it is within this many pixels of the view, and removed
    // once it is more than three times as far, so that scrolling a little sideways and back
    // neither renders nor removes any.  A wide grid would otherwise have cells for every column in
    // every row rendered, which the browser restyles on every frame of a scroll.
    const columnRenderMargin = 500;

    // A grid no wider than this has all its columns rendered, as it did before only those near
    // the view were, since its cells are few enough to restyle quickly.  This keeps every column's
    // cells of most grids in the page, for anything reading the page's HTML, however narrow the
    // window.  (Ren's Find searches the data rather than the page, so finds cells either way.)
    const allColumnsRenderedMaxWidth = 3000;

    /**
     * Gets a value indicating whether a column is within the given number of pixels of the view.
     * Frozen columns, which never scroll out of view, always are, as are the columns of a grid no
     * wider than allColumnsRenderedMaxWidth.
     */
    const isColumnNearView = (columnIndex, margin) => {

        if (columnIndex < freezePanesCoords.x) return true;

        const columnLeftPositions = dataGridColumnLeftPositions.columnLeftPositions;
        const gridWidth = columnLeftPositions[tabularData.ColumnCount];

        if (gridWidth === undefined || gridWidth <= allColumnsRenderedMaxWidth) return true;

        const left = columnLeftPositions[columnIndex];

        if (left === undefined) return true;

        const right = left + gridState.getColumnWidth(columnIndex);

        return right >= dataGridScrollPos.x - margin &&
            left <= dataGridScrollPos.x + window.innerWidth + margin;
    };

    /**
     * Removes a column's cells from the rows rendered, other than the heading rows, so that they
     * are rendered afresh if the column comes back near the view.
     */
    const removeColumnCells = (columnIndex) => {

        rowIndexesIncHeadingsRendered.forEach((r) => {

            if (r >= tabularData.HeadingCount) renderedCellsCache.removeCell(r, columnIndex);
        });

        for (let i = 0; i < rowIndexesIncHeadingsToRecord.length; i++) {

            const r = rowIndexesIncHeadingsToRecord[i];

            if (r >= tabularData.HeadingCount) renderedCellsCache.removeCell(r, columnIndex);
        }
    };

    /**
     * Renders the cells of any visible columns near the view which have not been rendered yet,
     * forgets any columns that have just been hidden so that they are rendered afresh if shown
     * again, and removes the cells of any that are now far out of view.
     */
    const renderAnyNewlyVisibleColumns = () => {

        const newlyVisibleColumnIndexes = [];

        for (let columnIndex = 0; columnIndex < tabularData.ColumnCount; columnIndex++) {

            const isVisible = gridState.isColumnVisible(columnIndex);
            const isRendered = columnIndexesRendered.has(columnIndex);

            if (isVisible && !isRendered) {

                if (!isColumnNearView(columnIndex, columnRenderMargin)) continue;

                newlyVisibleColumnIndexes.push(columnIndex);
                columnIndexesRendered.add(columnIndex);
            }
            else if (!isVisible && isRendered) {

                // Dropped so that re-showing it re-creates its cells for every rendered row, as
                // rows scrolled into view while it was hidden have none.
                columnIndexesRendered.delete(columnIndex);
            }
            else if (isRendered && !isColumnNearView(columnIndex, columnRenderMargin * 3)) {

                columnIndexesRendered.delete(columnIndex);
                removeColumnCells(columnIndex);
            }
        }

        if (newlyVisibleColumnIndexes.length === 0) return;

        // The rows with cells: those recorded as rendered, and those rendered since, which are
        // recorded on the next repaint.  Rows yet to be rendered are given the column then.
        const rowIndexesIncHeadingsToRender = Array.from(rowIndexesIncHeadingsRendered);

        for (let i = 0; i < rowIndexesIncHeadingsToRecord.length; i++) {

            if (!rowIndexesIncHeadingsRendered.has(rowIndexesIncHeadingsToRecord[i])) {

                rowIndexesIncHeadingsToRender.push(rowIndexesIncHeadingsToRecord[i]);
            }
        }

        renderCells(rowIndexesIncHeadingsToRender, newlyVisibleColumnIndexes);
    };

    Ren.Messages.Events.columnVisibilityChanged.handle(renderAnyNewlyVisibleColumns);
    Ren.Messages.Events.columnResized.handle(renderAnyNewlyVisibleColumns);

    // Each of these can bring columns near the view without a scroll: a repaint follows a resize
    // of the window, and the others move columns.  Ren.DataGridColumnLeftPositions, created
    // before this, has updated the left positions by then, and moves them again after a move.
    Ren.Messages.Requests.repaint.handle(() => {

        if (visualisation.isDestroyed) return false;

        renderAnyNewlyVisibleColumns();
    });

    Ren.Messages.Events.columnsMoved.handle(() => {

        if (visualisation.isDestroyed) return false;

        renderAnyNewlyVisibleColumns();

        Ren.FnUtils.defer(() => {

            if (!visualisation.isDestroyed) renderAnyNewlyVisibleColumns();
        }, 300);
    });

    Ren.Messages.Events.gridStateChanged.handle((changedGridState) => {

        if (visualisation.isDestroyed) return false;
        if (!changedGridState || changedGridState.gridStateGroup !== gridState.gridStateGroup) return;

        Ren.FnUtils.defer(() => {

            if (!visualisation.isDestroyed) renderAnyNewlyVisibleColumns();
        });
    });

    /**
     * Renders the cells of the specified column.
     */
    const renderColumn = (columnIndex) => {

        renderCells(
            Array.from(rowIndexesIncHeadingsRendered),
            [columnIndex]
        );
    };

    const isGroupR = (r) => r - tabularData.HeadingCount >= tabularData.DataRowCount;

    /**
     * Gets the indexes (including headings) of the rendered rows that satisfy a condition, which
     * the heading rows aren't tested for.
     */
    const getRenderedRows = (condition) => {

        recordRenderedRows();

        return Array.from(rowIndexesIncHeadingsRendered)
            .filter(r => r >= tabularData.HeadingCount && condition(r));
    };

    /**
     * Redraws what a change to the data's values has changed in the rows already rendered: all of
     * them, or the rows with changed data and the group rows, whose totals may have changed too.
     */
    const refreshRows = (isRowChanged) => {

        mergedBackgrounds.clear();

        redrawRenderersOfRenumberedRows();

        renderCells(
            getRenderedRows(r => isGroupR(r) || isRowChanged(r)),
            Array.from(columnIndexesRendered),
            true
        );

        Ren.GroupCtrls.updateGroupCtrls(
            getRenderedRows(isGroupR),
            dataGridSections.frozenLeftSection,
            tabularData,
            dataGroupingSettings
        );
    };

    // The indexes (including headings) of the rows moveRenderedRows has given new ones, until
    // they're next refreshed.
    let renumberedRows = [];

    /**
     * Calls the cell renderers again for the rows with new indexes, as a renderer is given its
     * row's index, which a control it made can go on using.  The focus is put back where it was.
     */
    const redrawRenderersOfRenumberedRows = () => {

        const rowIndexesIncHeadings = renumberedRows;
        renumberedRows = [];

        if (rowIndexesIncHeadings.length === 0) return;

        const columnSettings = dataGroupingSettings.groupings.entries
            .map(grouping => dataGroupingSettings.getColumnValueFormats(grouping.columns))
            .concat(dataGroupingSettings.getDataRowsColumnFormats());

        const columnIndexes = Array.from(columnIndexesRendered).filter(columnIndex =>
            columnSettings.some(formats => formats.columnCellRenderers[columnIndex])
        );

        if (columnIndexes.length === 0) return;

        const focussedElement = document.activeElement;
        const focussedCell = dataGridSections.dataGrid.contains(focussedElement)
            ? focussedElement.closest(".ren-data-grid__cell")
            : null;

        const focussedIndex = focussedCell
            ? Array.from(focussedCell.querySelectorAll("*")).indexOf(focussedElement)
            : -1;

        renderCells(rowIndexesIncHeadings, columnIndexes);

        if (focussedIndex !== -1 && !focussedElement.isConnected) {
            focussedCell.querySelectorAll("*")[focussedIndex]?.focus({ preventScroll: true });
        }
    };

    /**
     * Gives the rendered rows the indexes a change to the data has given them, keeping their
     * elements, and removes those that are gone.  Returns a value indicating whether there were
     * any of either.
     *
     * @param {function(number): number} getNewR - Gets a row's new index including headings from
     *     its old one, or -1 where it is gone.
     */
    const moveRenderedRows = (getNewR) => {

        recordRenderedRows();

        const groupCtrlsByR = new Map();

        dataGridSections.frozenLeftSection
            .querySelectorAll(".ren-data-grid__group-ctrls")
            .forEach(element => {

                const r = Ren.HtmlUtils.getRowIndex(element);

                // A row rendered again before it was recorded has two.
                groupCtrlsByR.get(r)?.remove();
                groupCtrlsByR.set(r, element);
            });

        const newIndexes = new Map();
        let anyRemoved = false;

        rowIndexesIncHeadingsRendered.forEach(r => {

            if (r < tabularData.HeadingCount) return;

            const newR = getNewR(r);

            if (newR === r) return;

            if (newR === -1) {

                renderedCellsCache.removeRow(r);
                rowHeadingElements.get(r)?.remove();
                groupCtrlsByR.get(r)?.remove();
                anyRemoved = true;
            }
            else {

                newIndexes.set(r, newR);
            }

            rowIndexesIncHeadingsRendered.delete(r);
            rowHeadingsRendered.delete(r);
        });

        const headingsByNewR = new Map();

        newIndexes.forEach((newR, r) => {

            const renumber = (element) => element?.classList.replace("ren-r-" + r, "ren-r-" + newR);

            const headingElement = rowHeadingElements.get(r);

            renumber(headingElement);
            renumber(groupCtrlsByR.get(r));

            renderedCellsCache.forEachCellInRow(r, (cell) => {

                renumber(cell);

                if (cell.dataRowMenuState) {
                    cell.dataRowMenuState.rowIndex = newR - tabularData.HeadingCount;
                }
            });

            headingsByNewR.set(newR, headingElement);
        });

        renderedCellsCache.moveRows(newIndexes);

        Array.from(rowHeadingElements.keys()).forEach(r => {

            if (!rowHeadingsRendered.has(r)) rowHeadingElements.delete(r);
        });

        headingsByNewR.forEach((headingElement, r) => {

            rowIndexesIncHeadingsRendered.add(r);
            rowHeadingsRendered.add(r);
            if (headingElement) rowHeadingElements.set(r, headingElement);
        });

        renumberedRows = Array.from(newIndexes.values());

        return anyRemoved || newIndexes.size > 0;
    };

    /**
     * Renders the heading row, and the subheading row where there is one.
     */
    const renderHeadingRows = () => {

        for (let columnIndex = 0; columnIndex < tabularData.ColumnModels.length; columnIndex++) {

            const headingCell = addHeaderCell(columnIndex, 0, getColumnHeadingText(columnIndex));

            contextMenuItems.addColumnMenuItems(columnIndex, headingCell);
        }

        if (tabularData.HasSubheadings) {

            for (let columnIndex = 0; columnIndex < tabularData.ColumnModels.length; columnIndex++) {

                const columnModel = tabularData.ColumnModels[columnIndex];
                const subheadingCell = addHeaderCell(columnIndex, 1, columnModel.Subheading);

                contextMenuItems.addColumnMenuItems(columnIndex, subheadingCell);
            }
        }
    };

    /**
     * Updates the rendered text of a column's main heading to match the current grid state.
     */
    const updateColumnHeading = (columnIndex) => {

        const columnHeading = dataGridSections.dataGrid.querySelector(
            `.ren-data-grid__column-heading.ren-c-${columnIndex}`
        );

        if (columnHeading) {
            columnHeading.title = getColumnHeadingTooltip(columnIndex);
        }

        const headerCell = dataGridSections.dataGrid.querySelector(
            `.ren-data-grid__cell.ren-h.ren-c-${columnIndex}.ren-r-0`
        );

        if (!headerCell) return;

        const valueElement = headerCell.querySelector(".ren-data-grid__header-cell-value");

        if (!valueElement) return;

        const headingText = applyHeaderValueTransforms(getColumnHeadingText(columnIndex)) || "";

        // Skip if unchanged to avoid needless reflow when this fires on unrelated grid state
        // changes such as column resizes.
        if (valueElement.innerHTML === headingText) return;

        Ren.HtmlUtils.setHTML(valueElement, headingText);
    };

    // Deferred so that, where the change came from another grid in the same group, the
    // GridStateApplyer has synced the columns array into this grid's state first.
    Ren.Messages.Events.gridStateChanged.handle((changedGridState) => {

        if (visualisation.isDestroyed) return false;
        if (!changedGridState || changedGridState.gridStateGroup !== gridState.gridStateGroup) return;

        Ren.FnUtils.defer(() => {

            for (let columnIndex = 0; columnIndex < tabularData.ColumnCount; columnIndex++) {

                updateColumnHeading(columnIndex);
            }
        });
    });

    const initialrepaint = () => {

        renderColumnHeadings();
        renderRowHeadingsForHeadingRows();

        Ren.FnUtils.defer(() => {

            renderNewlyVisibleRows();
        });
    };

    return {
        clearCache,
        forEachRenderedRow,
        getRowIndexesIncHeadingsInView,
        initialrepaint,
        moveRenderedRows,
        recordRenderedRows,
        refreshRows,
        removeRenderedGroupRows,
        renderAnyNewlyVisibleColumns,
        renderColumn,
        renderColumnHeadings,
        renderHeadingRows,
        renderNewlyVisibleRows,
        addRowHeadingContextMenu,
        addContextMenuItemsToRowHeadings
    };
};
