/**
 * Maintains the datagrid's dynamic stylesheet for cell positions and styles.
 */
Ren.DataGridStyleUpdater = (
    tabularData,
    visualisation,
    dataGroupingSettings,
    expandedGroups,
    dimensions,
    dataGridGuid,
    gridState,
    dataGridColumnLeftPositions,
    getRowIndexesIncHeadingsInView,
    getRowTopBase, // Taken from a row's top, given its rowY (see Ren.DataGrid's rowTopBase).
    isRowClicked) => {

    const dataGridStylesheet = Ren.DynamicStylesheets.setupDynamicStylesheet(
        dataGridGuid,
        "cellpositions"
    );

    const dataGridColumnPositionStylesheet = Ren.DynamicStylesheets.setupDynamicStylesheet(
        dataGridGuid,
        "columnpositions"
    );

    const dataGridMiscStylesheet = Ren.DynamicStylesheets.setupDynamicStylesheet(
        dataGridGuid,
        "misc"
    );

    const groupingIndentation = Ren.GroupingIndentation(dataGroupingSettings);
    const borderStyleProvider = Ren.BorderStyleProvider(dataGroupingSettings);
    const groupColourProvider = Ren.GroupColourProvider(dataGroupingSettings, visualisation);
    const totalsRowStyleProvider = Ren.TotalsRowStyleProvider(dataGroupingSettings);

    /**
     * Gets the left padding of a group level's cells: the cells' own, plus the level's indentation.
     */
    const getGroupLevelPadding = (groupLevel) => {

        const { cellPadding } = Ren.DataGridConstants;
        const indentation = groupingIndentation.groupCellPadding(groupLevel) - cellPadding;

        return "calc(" + Ren.Theme.cssValue("data-grid-cell-padding", cellPadding + "px") +
            " + " + indentation + "px + var(--ren-cell-added-padding-left, 0px))";
    };

    const getTextColour = (defaultColour) =>
        Ren.Theme.cssValue("data-grid-text-colour", defaultColour);

    /**
     * Updates the datagrid's dynamic stylesheet for cell positions and column styles.
     */
    const updateDataGridStyles = () => {

        const rowHeadingWidth = gridState.rowHeadingWidth;
        const columnHeadingHeight = gridState.showRowAndColumnHeadings
            ? Ren.DataGridConstants.columnHeadingHeight
            : 0;

        const nullCellBackgroundColor =
            Ren.Theme.cssValue("data-grid-null-cell-background", "#FEFFE3");
        const nullCellText = Ren.Theme.cssValue("data-grid-null-cell-text", "'NULL'");
        const headingRowBackground =
            Ren.Theme.cssValue("data-grid-heading-row-background", "#EEEEEE");
        const headingRowBorderColour =
            Ren.Theme.cssValue("data-grid-heading-row-border-colour", "#CCCCCC");
        const rowLayout = Ren.DataGridRowLayout.getLayout(
            tabularData,
            visualisation,
            dataGroupingSettings
        );

        const { rowHeight, headingRowHeight, totalsRowHeight } = rowLayout.heights;
        const rowYs = dataGroupingSettings.rowYs;
        const styles = Ren.DataGridRowColours.getGridlineStyles(visualisation);

        const groupCtrlsWidth = groupingIndentation.groupCtrlsWidth(
            dataGroupingSettings.groupings,
            dataGroupingSettings.getGroupCtrlsCountMode()
        );

        // Cells have a bottom border, which is concealed by setting the height of cells to
        // rowHeight + 2.  This means that when there is a gap row (when grouping with a large
        // depth) the bottom border is visible.
        styles.push(`.ren-data-grid__row { height: ${rowHeight + 2}px; }`);
        styles.push(`.ren-data-grid__cell { height: ${rowHeight + 2}px; }`);
        styles.push(`.ren-data-grid__row-heading { height: ${rowHeight + 2}px; }`);
        styles.push(`.ren-data-grid__group-ctrls { height: ${rowHeight + 2}px; }`);

        // Only the rows in view are positioned below, but others stay in the page for a while. They
        // are kept above the grid, as at its top they would show beneath a heading row shorter than
        // them.
        const outOfViewTop = -2 * Math.max(rowHeight, totalsRowHeight);

        styles.push(`.ren-data-grid__cell { top: ${outOfViewTop}px; }`);
        styles.push(`.ren-data-grid__row-heading { top: ${outOfViewTop}px; }`);
        styles.push(`.ren-data-grid__group-ctrls { top: ${outOfViewTop}px; }`);

        const { defaultRowHeight } = Ren.DataGridConstants;

        // Safe, so that content taller than its row is cut off at the bottom only.
        const centredContent = "align-content: safe center;";

        if (rowHeight > defaultRowHeight) {

            styles.push(`.ren-data-grid__cell { ${centredContent} }`);
            styles.push(`.ren-data-grid__row-heading { ${centredContent} }`);
        }

        if (headingRowHeight > defaultRowHeight) {

            for (let r = 0; r < tabularData.HeadingCount; r++) {
                styles.push(`.ren-r-${r} { ${centredContent} }`);
            }

            styles.push(
                ".ren-data-grid__header-cell-down-arrow-button-container { " +
                `margin-top: ${Math.floor((headingRowHeight - defaultRowHeight) / 2)}px; }`
            );
        }

        styles.push(`.ren-r-0 { top: ${columnHeadingHeight}px; height: ${headingRowHeight + 1}px; }`);

        if (tabularData.HasSubheadings) {

            styles.push(
                `.ren-r-1 { top: ${columnHeadingHeight + headingRowHeight + 2}px; ` +
                `height: ${headingRowHeight + 2}px; }`
            );
        }

        styles.push(`.ren-data-grid__row-heading { width: ${rowHeadingWidth}px }`);

        const { DataGridRowColours } = Ren;

        const headingRowBorderColours = [
            DataGridRowColours.areHorizontalGridlinesShown(visualisation),
            DataGridRowColours.areVerticalGridlinesShown(visualisation)
        ].map(isShown => isShown ? headingRowBorderColour : "transparent").join(" ");

        for (let i = 0; i < tabularData.HeadingCount; i++) {

            styles.push(`.ren-data-grid__row-heading.ren-r-${i}::before { content: '${i}'; color: transparent }`);

            // Simple headings have a look of their own.
            if (!gridState.showRowAndColumnHeadings &&
                !Ren.DataGridSimpleHeadings.isEnabled(visualisation)) {

                styles.push(`.ren-data-grid__cell.ren-r-${i} { background-color: ${headingRowBackground}!important; border-color: ${headingRowBorderColours} }`);
            }
        }

        Ren.ArrayUtils.pushAll(
            styles,
            DataGridRowColours.getHeadingGridlineStyles(visualisation, tabularData.HeadingCount - 1)
        );

        // A copy, as the renderer caches the array it returns and the totals row is added to it.
        const rowIndexesIncHeadings = getRowIndexesIncHeadingsInView().slice();

        if (tabularData.HasTotals || tabularData.HasCounts) {
            rowIndexesIncHeadings.push(tabularData.DataRowCount + 1);
        }

        let lastRowTop = -1;
        let lastR = -1;
        let lastRowY = -1;

        const expandCollapseButtonLeftPos = gridState.showRowAndColumnHeadings ? rowHeadingWidth : 0;

        styles.push(".ren-data-grid__group-ctrls { " +
            `left: ${expandCollapseButtonLeftPos}px; width: ${groupCtrlsWidth}px }`);

        if (gridState.showRowAndColumnHeadings) {

            styles.push(".ren-data-grid__group-ctrls { border-left: none }");
        }
        else {

            styles.push(".ren-data-grid__column-heading { display: none }");
            styles.push(".ren-data-grid__row-heading { display: none }");
            styles.push(".ren-data-grid__group-ctrls-heading { display: none }");
        }

        styles.push(`.ren-data-grid__group-ctrls-heading { left: ${expandCollapseButtonLeftPos}px; width: ${groupCtrlsWidth}px }`);

        const maxGroupLevel = dataGroupingSettings.groupings.numGroupings();
        const groupBackgroundColours = [];
        const groupForegroundColours = [];
        const childRowBackgroundColours = [];
        const childRowForegroundColours = [];
        const groupLevelPadding = [];
        const groupCtrlsPadding = [];

        for (let groupLevel = 0; groupLevel <= maxGroupLevel + 1; groupLevel++) {

            groupBackgroundColours.push(groupColourProvider.getGroupBackground(groupLevel));
            groupForegroundColours.push(groupColourProvider.getGroupForeground(groupLevel));
            childRowBackgroundColours.push(groupColourProvider.childRowBackground());
            childRowForegroundColours.push(groupColourProvider.childRowForeground(groupLevel));
            groupLevelPadding.push(getGroupLevelPadding(groupLevel));
            groupCtrlsPadding.push(groupingIndentation.groupCtrlsPadding(groupLevel));
        }

        const lightChildRowForeground = groupColourProvider.lightChildRowForeground();

        // The rows inside groups have text colours of their own, rather than the one set for cells.
        const unsetSelectedColour =
            Ren.DataGridFonts.getProperty(visualisation, "cell", "color") !== null
                ? ";--ren-selected-cell-colour:initial"
                : "";

        let cachedDataRowStyles = null;

        const alternateBackgrounds =
            Ren.DataGridRowColours.getAlternateBackgrounds(visualisation);
        const clickedRowBackground =
            Ren.DataGridRowColours.getClickedRowBackground(visualisation);

        const { flattenOver } = Ren.Colours;
        const baseBackground = Ren.Theme.cssValue("data-grid-background", "white");

        // Any see-through background is mixed with what's behind it, as rows scroll beneath the
        // frozen ones and overlap one another.
        const addBaseBackgroundStyle = (r, background) => {

            if (!background) return;

            styles.push(Ren.DataGridRowColours.getBaseBackgroundStyle(r, background));
        };

        // The clicked row's background takes the place of the one it would have had.
        const addAlternateRowStyle = (r, ordinal) => {

            const alternateBackground =
                ordinal % 2 === 0 ? alternateBackgrounds.first : alternateBackgrounds.second;

            const background =
                alternateBackground && flattenOver(alternateBackground, baseBackground);

            addBaseBackgroundStyle(
                r,
                clickedRowBackground && isRowClicked(r)
                    ? flattenOver(clickedRowBackground, background || baseBackground)
                    : background
            );
        };

        // For a row whose cells have a background of their own already.
        const addInnerClickedRowStyles = (r, rowBackground) => {

            if (!clickedRowBackground || !isRowClicked(r)) return;

            const background = flattenOver(clickedRowBackground, rowBackground);

            addBaseBackgroundStyle(r, flattenOver(clickedRowBackground, baseBackground));
            styles.push(`.ren-data-grid__cell.ren-r-${r}{background-color:${background}}`);
        };

        // The data rows, where there are no groupings, have a totals row before them if it is at
        // the top.
        const totalsRowY = dataGroupingSettings.totalsRowY();
        const firstDataRowY =
            tabularData.HeadingCount + (totalsRowY === tabularData.HeadingCount ? 1 : 0);

        const rowCountIncludingHeadings = rowIndexesIncHeadings.length;

        for (let i = tabularData.HeadingCount; i < rowCountIncludingHeadings; i++) {

            const r = rowIndexesIncHeadings[i]; // Row index including headings.
            const rowIndex = r - tabularData.HeadingCount; // Row index excluding headings.
            const rowY = rowYs[r];

            // Below 0 for a row that isn't shown, such as the totals row when its position is None.
            if (rowY === undefined || rowY < 0) continue;

            const top = Math.round(rowLayout.getRowTop(rowY) + columnHeadingHeight);

            styles.push(".ren-r-" + r + " {top:" + (top - getRowTopBase(rowY)) + "px;}");
            styles.push(
                ".ren-data-grid__row-heading.ren-r-" + r + "::before{content:'" + rowY + "'}"
            );

            if (top > lastRowTop) {

                lastR = r;
                lastRowTop = top;
            }

            lastRowY = Math.max(lastRowY, rowY);

            if (rowIndex >= tabularData.DataRowCount) { // tabularData.isGroupRow(rowIndex)

                const group = dataGroupingSettings.groupings.getGroupWithRowIndex(rowIndex);
                const grouping = dataGroupingSettings.groupings.getGroupingWithRowIndex(rowIndex);

                if (group) {

                    const isGroupExpanded = Ren.DataGrid_ExpandCollapse.isGroupExpanded(
                        tabularData,
                        expandedGroups,
                        grouping,
                        group
                    );

                    if (isGroupExpanded) {

                        styles.push(
                            ".ren-r-" + r +
                            " .ren-data-grid__group-expand-collapse-button::before{" +
                            "content:'\\2212'}" // Vertically-centred minus symbol.
                        );
                    }

                    // Hidden rather than removed, so the group count keeps its place.
                    if (grouping?.preventExpansion) {

                        styles.push(
                            ".ren-r-" + r + " .ren-data-grid__group-expand-collapse-button{" +
                            "visibility:hidden}"
                        );
                    }

                    styles.push(".ren-r-" + r + ".ren-data-grid__group-ctrls{padding-left:" +
                        groupCtrlsPadding[group.groupLevel] + "px}");

                    if (group.groupLevel === 1) addAlternateRowStyle(r, group.shownOrdinal);

                    if (group.groupLevel > 1) {

                        // Apply styles to rows to indicate they are children of a group.
                        // Exclude group level 0, so that these appear as normal rows.

                        styles.push(
                            ".ren-data-grid__cell.ren-r-" + r + "{" +
                            "padding-left:" + groupLevelPadding[group.groupLevel] + ";" +
                            "background-color:" + groupBackgroundColours[group.groupLevel] + ";" +
                            "color:" + getTextColour(groupForegroundColours[group.groupLevel]) +
                            unsetSelectedColour + "}"
                        );

                        addInnerClickedRowStyles(r, groupBackgroundColours[group.groupLevel]);
                    }

                    if (group.groupLevel > 0) {

                        styles.push(".ren-data-grid__cell.ren-r-" + r + ".ren-data-grid__cell--null{background-color:" + nullCellBackgroundColor + "}");
                        styles.push(".ren-data-grid__cell.ren-r-" + r + ".ren-data-grid__cell--null::before{content:" + nullCellText + ";font-style:italic}");
                    }
                }
            }
            else if (rowIndex >= 0 && rowIndex < tabularData.DataRowCount) {

                // tabularData.isDataRow(rowIndex)

                const group = dataGroupingSettings.groupings.getGroupContainingRow(rowIndex);

                if (group?.groupLevel === 0) addAlternateRowStyle(r, rowY - firstDataRowY);

                if (group && group.groupLevel > 0) {

                    // Apply styles to rows to indicate they are children of a group.
                    // Exclude group level 0, so that these appear as normal rows.

                    if (!cachedDataRowStyles) {

                        cachedDataRowStyles = "{padding-left:" + groupLevelPadding[group.groupLevel + 1] + ";" +
                            "background-color:" + childRowBackgroundColours[group.groupLevel] + ";" +
                            "color:" + getTextColour(childRowForegroundColours[group.groupLevel]);

                        if (group.groupLevel > 1) {

                            // When there is grouping, style data rows differently to increase
                            // readability.
                            cachedDataRowStyles += ";font-family:" +
                                Ren.Theme.cssValue("data-grid-font-family", "Calibri") +
                                ";color:" + getTextColour(lightChildRowForeground);
                        }

                        cachedDataRowStyles += unsetSelectedColour + "}";
                    }

                    styles.push(".ren-data-grid__cell.ren-r-" + r + cachedDataRowStyles);

                    addInnerClickedRowStyles(r, childRowBackgroundColours[group.groupLevel]);
                }

                styles.push(".ren-data-grid__cell.ren-r-" + r + ".ren-data-grid__cell--null{background-color:" + nullCellBackgroundColor + "}");
                styles.push(".ren-data-grid__cell.ren-r-" + r + ".ren-data-grid__cell--null::before{content:" + nullCellText + ";font-style:italic}");
            }
        }

        // Last row.
        const lastRowBorder = borderStyleProvider.lastRowBorder();
        styles.push(`.ren-r-${lastR} { ${lastRowBorder}}`);
        styles.push(`.ren-r-${lastR} .ren-data-grid__cell{height: ${rowHeight}px}`);

        Ren.ArrayUtils.pushAll(
            styles,
            DataGridRowColours.getBottomEdgeStyles(visualisation, lastR)
        );

        // Totals row.

        // There is an intermediate state during initialisation when the datagrid has no groupings
        // (and therefore no totals row), so skip in that case.
        if (dataGroupingSettings.groupings.hasGroupings()) {

            const totalsRowIndex = dataGroupingSettings.groupings.totalsRowIndex();

            const totalsRowIndexIncHeadings = totalsRowIndex !== -1 ?
                totalsRowIndex + tabularData.HeadingCount :
                -1;

            const totalsRowStyles = totalsRowStyleProvider.getTotalsRowStyles();

            styles.push(".ren-r-" + totalsRowIndexIncHeadings + " {" + totalsRowStyles + "}");

            if (clickedRowBackground && isRowClicked(totalsRowIndexIncHeadings)) {

                const background = flattenOver(
                    clickedRowBackground,
                    Ren.Theme.cssValue("data-grid-totals-row-background", "#EEEEEE")
                );

                styles.push(
                    `:where(.ren-data-grid__cell).ren-r-${totalsRowIndexIncHeadings} ` +
                    `{ background-color: ${background}; }`
                );
            }

            if (totalsRowHeight !== rowHeight) {

                styles.push(
                    ".ren-r-" + totalsRowIndexIncHeadings + " { " +
                    `height: ${totalsRowHeight + 2}px; ` +
                    `${totalsRowHeight > defaultRowHeight ? centredContent : ""} }`
                );
            }

            // Make totals row heading transparent, not blank, because the tests rely on the number.
            styles.push(
                ".ren-data-grid__row-heading.ren-r-" +
                totalsRowIndexIncHeadings + "::before { " +
                "color: transparent }"
            );

            styles.push(
                ".ren-data-grid__row-heading.ren-r-" + totalsRowIndexIncHeadings +
                " { z-index: 999 }"
            );

            // The totals row has no group controls, so the heading's ::after fills their space, to
            // hide the cells scrolled beneath it.  It sits outside the heading's 1px border.
            styles.push(
                ".ren-data-grid__row-heading.ren-r-" + totalsRowIndexIncHeadings + "::after { " +
                "content: ''; position: absolute; box-sizing: border-box; " +
                "top: -1px; left: calc(100% + 1px); height: calc(100% + 2px); " +
                "width: " + groupCtrlsWidth + "px; " +
                totalsRowStyles +
                (totalsRowIndexIncHeadings === lastR &&
                    !DataGridRowColours.areHorizontalGridlinesShown(visualisation)
                    ? "; border-bottom-color: transparent"
                    : "") +
                " }"
            );
        }

        dataGridStylesheet.updateIfChanged(styles);

        updateDataGridColumnStyles();
        updateMiscStyles();
    };

    /**
     * Updates the datagrid's dynamic stylesheet for column positions and styles.
     */
    const updateDataGridColumnStyles = () => {

        const styles = [];

        // In display order, so it follows the column that is last after a reorder.
        const lastColumnIndex = gridState.getLastVisibleColumnIndex();

        for (let columnIndex = 0; columnIndex <= tabularData.ColumnCount; columnIndex++) {

            // The left position applies to everything with a class of ren-c-<columnIndex>.
            styles.push(".ren-c-" + columnIndex + " {left:" + dataGridColumnLeftPositions.columnLeftPositions[columnIndex] + "px;}");

            let columnStyle = "width:" + gridState.getColumnWidth(columnIndex) + "px;";

            if (gridState.getColumnWidth(columnIndex) === 0) columnStyle += "padding:0;border:0;";

            // Width only applies to cells or column headings, not to resize handles.
            styles.push(".ren-c-" + columnIndex + ":not(.ren-data-grid__column-resize-handle){" + columnStyle + "}");

            if (columnIndex < tabularData.ColumnCount && !gridState.isColumnVisible(columnIndex)) {

                styles.push(".ren-data-grid__cell.ren-c-" + columnIndex + "{display:none}");
                styles.push(".ren-data-grid__column-resize-handle.ren-c-" + (columnIndex + 1) + "{display:none}");
            }
        }

        // Override resize handle left positions: each ren-c-(N+1) handle must sit at the right
        // edge of data column N, not at the left edge of data column N+1 (which differs when
        // reordered).
        for (let columnIndex = 0; columnIndex < tabularData.ColumnCount; columnIndex++) {

            const rightEdge = dataGridColumnLeftPositions.columnLeftPositions[columnIndex] +
                gridState.getColumnWidth(columnIndex);
            styles.push(".ren-data-grid__column-resize-handle.ren-c-" + (columnIndex + 1) + " {left:" + rightEdge + "px;}");
        }

        styles.push(".ren-data-grid__column-resize-handle.ren-c-" + (lastColumnIndex + 1) + "{width:3px}");
        styles.push(".ren-data-grid__column-resize-handle.ren-r-0 {height: " + dimensions.dataGridHeight + "px}");

        const isNumberAlignLeft =
            Ren.Theme.getValue("data-grid-number-align", "right", visualisation.element) === "left";

        if (isNumberAlignLeft) {

            // Such as a count of a text column.
            const cellSelector =
                ".ren-data-grid__cell.ren-data-grid__cell--group.ren-data-grid__cell--align-right";

            styles.push(cellSelector + "{text-align:left}");
            styles.push(cellSelector + "[data-agg]::after{right:0.25rem;left:auto}");
        }

        for (let columnIndex = 0; columnIndex < tabularData.ColumnCount; columnIndex++) {

            if (isNumberAlignLeft) break;

            // Right-align number columns.

            const columnFormat = tabularData.ColumnModels[columnIndex].ColumnFormat;

            if (Ren.SpreadsheetColumnFormatEnum.IsArithmetic(columnFormat)) {

                styles.push(".ren-data-grid__cell.ren-c-" + columnIndex + "{text-align:right}");

                // Keeps an aggregation symbol or label clear of the value.
                const cellSelector = ".ren-data-grid__cell.ren-c-" + columnIndex + ".ren-data-grid__cell--agg-";

                styles.push(
                    cellSelector + "symbol::after," +
                    cellSelector + "symbol-on-hover::after," +
                    cellSelector + "label::after," +
                    cellSelector + "label-on-hover::after" +
                    "{right:auto;left:0.25rem}"
                );
            }
        }

        // Last column.
        const lastColumnBorder = borderStyleProvider.lastColumnBorder();
        styles.push(".ren-c-" + lastColumnIndex + "{" + lastColumnBorder + "}");

        Ren.ArrayUtils.pushAll(
            styles,
            Ren.DataGridRowColours.getRightEdgeStyles(visualisation, lastColumnIndex)
        );

        Ren.ArrayUtils.pushAll(styles, Ren.DataGridSimpleHeadings.getStyles(visualisation));
        Ren.ArrayUtils.pushAll(styles, Ren.DataGridFonts.getStyles(visualisation));

        Ren.ArrayUtils.pushAll(styles, Ren.DataGridAlignment.getStyles(
            tabularData,
            visualisation,
            dataGroupingSettings,
            gridState
        ));

        dataGridColumnPositionStylesheet.updateIfChanged(styles);
    };

    const updateColourScheme = () => {

        groupColourProvider.invalidateCachedColours();
        updateDataGridStyles();
        updateDataGridColumnStyles();
    };

    const updateMiscStyles = () => {

        const styles = [];

        tabularData.ColumnModels.forEach((columnModel, columnIndex) => {

            const columnIdOrHeading = columnModel.ColumnIdOrHeading;

            const hasColumnFilter = dataGroupingSettings.hasColumnFilter(columnIdOrHeading);

            const colour = hasColumnFilter ? "pink" : "#FCFCFD";

            styles.push(`.ren-data-grid__cell.ren-c-${columnIndex} .ren-data-grid__header-cell-down-arrow-button { background-color: ${colour} }`);
        });

        Ren.ArrayUtils.pushAll(
            styles,
            Ren.DataGridSimpleHeadings.getSortStyles(visualisation, dataGroupingSettings)
        );

        dataGridMiscStylesheet.updateIfChanged(styles);
    };

    return {
        updateColourScheme,
        updateDataGridStyles,
        updateDataGridColumnStyles
    };
};
