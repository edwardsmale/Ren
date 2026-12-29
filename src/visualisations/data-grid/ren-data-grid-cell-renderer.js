/**
 * Renders a data grid's rows as they come into view, keeps track of which are in the page, and
 * removes those well out of view.  What is in the cells is drawn by Ren.DataGridDataRowCells and
 * Ren.DataGridGroupRowCells.
 */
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

    const headingsRenderer = Ren.DataGridHeadingsRenderer({
        tabularData,
        visualisation,
        dataGroupingSettings,
        dataGridSections,
        gridState,
        dataGridCellSelection,
        freezePanesCoords,
        contextMenuItems
    });

    const dataRowCells = Ren.DataGridDataRowCells({
        tabularData,
        dataGroupingSettings,
        cellStyles,
        contextMenuItems,
        getColumnAutoMenuName
    });

    const groupRowCells = Ren.DataGridGroupRowCells({
        tabularData,
        dataGroupingSettings,
        cellStyles,
        mergedBackgrounds,
        contextMenuItems,
        getColumnAutoMenuName
    });

    const renderedCellsCache = Ren.DataGridRenderedCellsCache(tabularData);

    const clearCache = () => {

        cachedRowIndexesInView = null;
        mergedBackgrounds.clear();
    };

    const getRowClassName = (r) => `ren-data-grid__row-heading ren-r-${r}`;
    const getCellClassName = (c, r) => `ren-data-grid__cell ren-c-${c} ren-r-${r}`;

    /**
     * Gets a value indicating whether a row, by its index including headings, is a group row.
     */
    const isGroupR = (r) => r - tabularData.HeadingCount >= tabularData.DataRowCount;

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
     * growing (and restyling it keep getting slower) as the grid is scrolled, along with those
     * filtered out or in collapsed groups.  The heading rows and the frozen rows are always kept.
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

            if (rowY === undefined) return;

            // A row that isn't shown has a y of -1.
            if (rowY !== -1) {

                if (rowY < freezePanesCoords.y + 1) return;
                if (rowY >= keepFromY && rowY < keepToY) return;
            }

            rowIndexesIncHeadingsToRemove.push(r);
        });

        for (let i = 0; i < rowIndexesIncHeadingsToRemove.length; i++) {

            const r = rowIndexesIncHeadingsToRemove[i];

            rowIndexesIncHeadingsRendered.delete(r);
            renderedCellsCache.removeRow(r);

            rowHeadingElements.get(r)?.remove();
            rowHeadingElements.delete(r);
            rowHeadingsRendered.delete(r);

            if (isGroupR(r)) {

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

        const columnIndexesToRender = gridState.visibleColumnIndexes()
            .filter(columnIndex => columnIndexesRendered.has(columnIndex));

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
     * Renders the cells of the specified rows and columns.  With keepsUnchangedContent, a cell
     * already rendered is only touched where what it shows has changed.
     */
    const renderCells = (rowIndexesIncHeadingsToRender, columnIndexes, keepsUnchangedContent) => {

        if (rowIndexesIncHeadingsToRender.length === 0 || columnIndexes.length === 0) return;

        const overallSummaryStats =
            dataGroupingSettings.groupings.firstGroupOfOutermostGrouping()?.summaryStats;

        // The rendered cells that are being drawn elsewhere first, as { cell, draft }.
        const drafts = keepsUnchangedContent ? [] : null;

        const fragments = {
            frozenTopLeftSection: document.createDocumentFragment(),
            frozenLeftSection: document.createDocumentFragment(),
            dataGridMainSection: document.createDocumentFragment()
        };

        const provideCell = (r, columnIndex) =>
            addCellToFragment(columnIndex, r, fragments, drafts);

        const dataRowsPass = dataRowCells.createPass(overallSummaryStats);
        const groupRs = [];

        for (let i = 0; i < rowIndexesIncHeadingsToRender.length; i++) {

            const r = rowIndexesIncHeadingsToRender[i];

            if (r < tabularData.HeadingCount) continue;

            if (isGroupR(r)) {
                groupRs.push(r);
            }
            else {

                dataRowsPass.drawRow(r, columnIndexes, provideCell);
            }
        }

        groupRowCells.drawRows(
            groupRs,
            columnIndexes,
            provideCell,
            overallSummaryStats,
            dataRowsPass.getBackgrounds
        );

        for (const sectionName in fragments) {

            if (fragments[sectionName].childNodes.length > 0) {
                dataGridSections[sectionName].appendChild(fragments[sectionName]);
            }
        }

        drafts?.forEach(({ cell, draft }) => Ren.DataGridCellDrafts.applyDraft(cell, draft));

        cellStyles.writeRules();

        Ren.PopupReports.setupPopupReports();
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

            const draft = Ren.DataGridCellDrafts.createDraft(existingCell);

            draft.alreadyExisted = true;
            drafts.push({ cell: existingCell, draft });

            return draft;
        }

        const cell = document.createElement("div");
        cell.className = getCellClassName(columnIndex, rowIndexIncHeadings);

        let fragmentKey = "dataGridMainSection";

        if (columnIndex < freezePanesCoords.x && rowIndexIncHeadings - 1 < freezePanesCoords.y) {
            fragmentKey = "frozenTopLeftSection";
        }
        else if (columnIndex < freezePanesCoords.x) {

            fragmentKey = "frozenLeftSection";
        }

        fragments[fragmentKey].appendChild(cell);

        renderedCellsCache.add(rowIndexIncHeadings, columnIndex, cell);

        return cell;
    };

    /**
     * Removes existing group rows from the DOM and from rowIndexesIncHeadingsRendered.
     */
    const removeRenderedGroupRows = () => {

        rowIndexesIncHeadingsRendered.forEach(r => {

            if (isGroupR(r)) rowIndexesIncHeadingsRendered.delete(r);
        });

        // Those not recorded yet would otherwise be recorded as rendered once they are gone.
        rowIndexesIncHeadingsToRecord = rowIndexesIncHeadingsToRecord.filter(r => !isGroupR(r));

        renderedCellsCache.removeGroupRows();

        const groupCells = dataGridSections.dataGrid.querySelectorAll(".ren-data-grid__cell--group");
        groupCells.forEach(cell => cell.remove());

        const groupCtrls = dataGridSections.dataGrid.querySelectorAll(".ren-data-grid__group-ctrls");
        groupCtrls.forEach(ctrl => ctrl.remove());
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

    /**
     * Gives the menus of the data rows' cells the groupings that have been made in place of those
     * they had, as the cells that a change to the data leaves alone aren't drawn again.
     *
     * @param {Object[]} oldGroupings - The groupings from before the change.
     */
    const updateMenuGroupings = (oldGroupings) => {

        const newGroupings = dataGroupingSettings.groupings.entries;

        getRenderedRows(r => !isGroupR(r)).forEach(r => {

            renderedCellsCache.forEachCellInRow(r, (cell) => {

                const menuState = cell.dataRowMenuState;
                if (!menuState?.grouping) return;

                const index = oldGroupings.indexOf(menuState.grouping);
                if (index !== -1) menuState.grouping = newGroupings[index] ?? null;
            });
        });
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

        const renderRows = () => { renderCells(rowIndexesIncHeadings, columnIndexes); };

        if (focussedCell) {
            Ren.DataGridCellDrafts.keepFocus(focussedCell, renderRows);
        }
        else {

            renderRows();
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

    const initialrepaint = () => {

        headingsRenderer.renderColumnHeadings();
        headingsRenderer.renderRowHeadingsForHeadingRows();

        Ren.FnUtils.defer(renderNewlyVisibleRows);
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
        renderHeadingRows: headingsRenderer.renderHeadingRows,
        renderNewlyVisibleRows,
        updateMenuGroupings
    };
};
