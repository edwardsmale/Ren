/**
 * Handles cell selection in a datagrid.  This includes selecting cells, rows, and columns, and
 * copying the selected cells to the clipboard.
 */
Ren.DataGridCellSelection = (tabularData, dataGroupingSettings, dataGridGuid, gridState, visualisation) => {

    const cellParser = Ren.DataGridCellSelection_CellParser(
        dataGroupingSettings
    );

    const cellValueReader = Ren.DataGridCellSelection_CellValueReader(
        tabularData,
        dataGroupingSettings
    );

    const selectedCellsCalculator = Ren.DataGridCellSelection_SelectedCellsCalculator(
        tabularData,
        dataGroupingSettings,
        gridState
    );

    const tsvGenerator = Ren.DataGridCellSelection_TsvGenerator(
        tabularData,
        dataGroupingSettings,
        gridState
    );

    const firstLastCell = Ren.DataGridCellSelection_FirstLastCell(
        tabularData,
        dataGroupingSettings,
        gridState
    );

    const selection = Ren.DataGridCellSelection_State(
        dataGroupingSettings,
        firstLastCell
    );

    const cellSelectionStatBar = Ren.DataGridCellSelection_StatBar(
        tabularData,
        dataGroupingSettings,
        selectedCellsCalculator,
        selection,
        cellValueReader
    );

    const selectionStateReader = Ren.DataGridCellSelection_StateReader(
        tabularData,
        dataGroupingSettings,
        selection
    );

    let contextMenuItems = null;

    /**
     * Sets the context menu items handler for row headings.  This is called after the context
     * menu items are created.
     */
    const setRowHeadingContextMenuItems = (contextMenuItemsHandler) => {

        contextMenuItems = contextMenuItemsHandler;
    };

    /**
     * Adds context menu items to a row heading element.
     */
    const addContextMenuItemsToRowHeading = (rowHeadingElement) => {

        if (contextMenuItems) {
            contextMenuItems.addRowHeadingMenuItems(rowHeadingElement);
        }
    };

    const adHocVisualisationCreator = Ren.DataGridCellSelection_AdHocVisualisationCreator(
        tabularData,
        dataGroupingSettings,
        dataGridGuid,
        gridState,
        selection
    );

    const rawValueReader = Ren.DataGridCellSelection_RawValueReader(
        tabularData,
        dataGroupingSettings
    );

    const doubleClickVisualisationCreator =
        Ren.DataGridCellSelection_DoubleClickVisualisationCreator(
            tabularData,
            dataGroupingSettings,
            adHocVisualisationCreator,
            rawValueReader
        );

    const filterChangedHandler = Ren.DataGridCellSelection_FilterChangedHandler(
        dataGroupingSettings,
        selection
    );

    const styleUpdater = Ren.DataGridCellSelection_StyleUpdater(
        dataGroupingSettings,
        dataGridGuid,
        selection,
        gridState,
        firstLastCell
    );

    Ren.Messages.Events.filterChanged.handle((
        _tabularDataGuid, dataGroupingSettingsGroup, containingReportGuid) => {

        if (visualisation.isDestroyed) return false;

        if (!Ren.ReportContextMatch.isSameGroup(
            dataGroupingSettingsGroup,
            containingReportGuid,
            dataGroupingSettings.dataGroupingSettingsGroup,
            dataGroupingSettings.containingReportGuid
        )) return;

        filterChangedHandler.handleFilterChanged(updateUI, getSelectedColumnIndexes);
    });

    Ren.Messages.Requests.createAdHocVisualisation.handle((requestedDataGridGuid, visualisationTypeName, popupReuseId, options) => {

        if (visualisation.isDestroyed) return false;
        if (requestedDataGridGuid !== dataGridGuid) return;

        adHocVisualisationCreator.createAdHocVisualisation(visualisationTypeName, popupReuseId, options);
    });

    const rowHoverStyles = Ren.DataGridCellSelection_RowHoverStyles(
        dataGridGuid,
        gridState,
        visualisation
    );

    // --- Sub-modules ------------------------------------------------------------------------

    // Reading the selection, reacting to the mouse, and wiring the mouse up to the grid are three
    // separate jobs, and each is a body of code in its own right, so each lives in its own module
    // (see the -queries, -pointer-handlers and -event-delegation modules).  They all work on the
    // same collaborators built above, so those are gathered once here and handed over whole.
    const parts = {
        visualisation,
        tabularData,
        dataGroupingSettings,
        dataGridGuid,
        gridState,
        cellParser,
        cellValueReader,
        selectedCellsCalculator,
        tsvGenerator,
        firstLastCell,
        selection,
        cellSelectionStatBar,
        selectionStateReader,
        adHocVisualisationCreator,
        doubleClickVisualisationCreator,
        rawValueReader,
        rowHoverStyles
    };

    const {
        getSelectedColumnIndexes,
        getSelectedColumnIdsOrHeadings,
        getSelectedCellsTsv,
        areMultipleCellsSelected,
        areSelectedCellsAllInSameColumn,
        areSelectedCellValuesValidForFiltering,
        getCompressedValuesOfSelectedCells,
        getExportSelection,
        getStatBarValues,
        getSelectedCells,
        getSelectedRowIndexesInDisplayOrder,
        getSelectedDataRowIndexes,
        getSelectedRawValuesInColumn
    } = Ren.DataGridCellSelection_Queries(parts);

    const { hasSelectedDates, getSelectedDates } = Ren.DataGridCellSelection_DateReader(parts);

    const { getColumnsText } = Ren.DataGridCellSelection_QA(parts, getSelectedCellsTsv);

    const rectCalculator = Ren.DataGridCellSelection_RectCalculator(dataGroupingSettings);

    /**
     * Gets a key that is the same for two selections of the same cells, whether the cells are in
     * the rect being dragged or in the rects a drag leaves once the mouse is released.
     */
    const getSelectedCellsKey = () => {

        const extents = [];

        const addRect = (rect) => {

            if (!rect?.startCell || !rect.endCell) return;

            const { minX, maxX, minY, maxY } = rectCalculator.getRectExtent(rect);
            const last = extents[extents.length - 1];

            // A drag across columns leaves a rect for each column.
            if (last && last.minY === minY && last.maxY === maxY && last.maxX + 1 === minX) {

                last.maxX = maxX;
            }
            else {

                extents.push({ minX, maxX, minY, maxY });
            }
        };

        addRect(selection.state.dragRect);
        selection.state.selectedRects.forEach(addRect);

        return selection.selectionType() + ":" +
            extents.map(e => `${e.minX}-${e.maxX},${e.minY}-${e.maxY}`).join(";");
    };

    // Counts the changes to the selection, or to the grid it is of, as updateUI is told of each.
    let selectionVersion = 0;

    /**
     * Gets a number that changes whenever the selection, or the rows of the grid it is of, may
     * have changed.
     */
    const getSelectionVersion = () => selectionVersion;

    // The stat bar values last read since the grid or its selection last changed in other ways
    // than by the mouse, with the key of the cells they were read from.
    let lastStatBarValues = null;

    /**
     * Tells the stat bars that the selection has changed.  A drag ending, when the mouse is
     * released, mostly leaves the cells it selected as they were, so the stat bar values read as
     * the mouse moved are used again rather than read again, which takes a second or more for a
     * million cells.
     */
    const updateUI = (options) => {

        selectionVersion++;

        if (!options?.isEndOfDrag) lastStatBarValues = null;

        const cellsKey = getSelectedCellsKey();

        // Read every selected cell once, however many stat bars show this grid.
        let statBarValues = null;

        Ren.Messages.Events.selectedValuesChanged.notify(dataGridGuid, () => {

            if (statBarValues) return statBarValues;

            if (lastStatBarValues?.cellsKey === cellsKey) {

                statBarValues = lastStatBarValues.values;
            }
            else {

                statBarValues = getStatBarValues();
                lastStatBarValues = { cellsKey, values: statBarValues };
            }

            return statBarValues;
        });
    };

    Ren.Messages.Events.reportAddedToDom.handle(() => {

        Ren.FnUtils.defer(updateUI);
    });

    // The repaint handler below runs once only, so settings applied after it (as when a report is
    // reloaded for new parameters) would otherwise leave the stat bar's row count stale.
    dataGroupingSettings.sortFilterGroup.onChanged((isDataChange) => {

        if (visualisation.isDestroyed) return;

        if (isDataChange) return; // See onDataChanged.

        updateUI();
    });

    // The handlers change the selection and then ask for the UI to be brought up to date, which is
    // this module's business rather than theirs, so updateUI is passed in.
    const handlers = Ren.DataGridCellSelection_PointerHandlers(parts, updateUI);

    // Find works on the same collaborators, and reports the UI change in the same way.
    const find = Ren.DataGridCellSelection_Find(parts, updateUI);

    const { findNext, selectMatchingRows, filterMatchingRows, clearFilterRows, hasFilterRows } =
        find;

    /**
     * Brings the selection up to date with a change to the data, keeping the same cells selected.
     *
     * @param {function(number): number|null} getNewY - Gets a row's new rowY from its old one: -1
     *     where it has none, or null for a gap between groups.  Null where no row has moved.
     */
    const onDataChanged = (getNewY) => {

        if (getNewY) {

            selection.moveRows(getNewY);
            find.moveRows(getNewY);
        }
        else if (!selection.state.selectedRects.length && !selection.state.dragRect) {

            // The stat bars show the same as they did.
            selectionVersion++;
            lastStatBarValues = null;
            return;
        }

        updateUI();
    };

    const { setupDelegatedEvents } = Ren.DataGridCellSelection_EventDelegation(parts, handlers);

    /**
     * Gets the index (including headings) of the one row the selection lies in, where that row can
     * be opened in a row visualiser, or else null.
     */
    const getSelectedVisualisableRowIndex = () => {

        const rowIndexes = getSelectedRowIndexesInDisplayOrder();

        if (rowIndexes.length !== 1) return null;

        const rowIndex = rowIndexes[0] + tabularData.HeadingCount;

        return doubleClickVisualisationCreator.isVisualisableRow(rowIndex) ? rowIndex : null;
    };

    /**
     * Selects the whole of the one row the selection lies in and opens the named row visualiser
     * for it, always in a new popup.
     */
    const createRowVisualisation = (visualisationTypeName) => {

        const rowIndex = getSelectedVisualisableRowIndex();

        if (rowIndex === null) return;

        handlers.selectRow(rowIndex);

        doubleClickVisualisationCreator.createRowVisualisation(
            visualisationTypeName,
            rowIndex,
            null
        );
    };

    const initialise = () => {

        selection.clearSelectedRects();

        const dataGridContainer = document.querySelector("." + dataGridGuid);

        if (!dataGridContainer) return; // Can happen when reloading report after parameter change.

        // When the top-left corner is clicked, select all cells.  Unless any cells are already
        // selected, in which case de-select all cells.
        const headingCorner = dataGridContainer.querySelector(".js-ren-heading-corner");

        if (headingCorner && !headingCorner.selectAllClickHandlerAttached) {

            headingCorner.selectAllClickHandlerAttached = true;

            headingCorner.addEventListener("click", (e) => {

                if (e.button !== 0) return; // Left mouse button only.
                e.preventDefault();

                if (selection.selectionType() === "all") {
                    selection.clearSelection();
                }
                else {

                    selection.selectAll();
                }

                selection.clearDragRect();
                selection.isFoundCell(false);
                updateUI();
            });
        }

        setupDelegatedEvents(dataGridContainer);

        updateUI();
    };

    /**
     * Adds the right-click context-menu items to the row headings of the given rows.  Mouse
     * selection handlers are attached once via event delegation (see setupDelegatedEvents), so this
     * only needs to wire up the per-row-heading context menus as new rows are rendered.
     */
    const addRowHeadingContextMenus = function (rowIndexesIncHeadings) {

        rowIndexesIncHeadings.forEach(r => {

            const rowHeading = document.querySelector(
                `.${gridState.dataGridGuid} .ren-data-grid__row-heading.ren-r-${r}`
            );

            if (rowHeading && !rowHeading.contextMenuItemsAdded) {

                rowHeading.contextMenuItemsAdded = true;
                addContextMenuItemsToRowHeading(rowHeading);
            }
        });
    };

    Ren.Messages.Requests.repaint.handleOnce(() => {

        if (visualisation.isDestroyed) return false;
        initialise();
    });

    Ren.Messages.Events.reportGenerating.handle(() => {

        if (visualisation.isDestroyed) return false;
        selection.clearSelection();
        updateUI();
    });

    /**
     * Gets what the grid shows each selected column as where its heading has been overridden,
     * keyed by column ID or heading, or null where none has.
     */
    const getSelectedColumnDisplayHeadings = () => {

        let displayHeadings = null;
        const columnIndexes = getSelectedColumnIndexes();

        for (let i = 0; i < columnIndexes.length; i++) {

            const override = gridState?.getDisplayHeadingOverride(columnIndexes[i]);

            if (!override) continue;

            displayHeadings ??= {};
            displayHeadings[tabularData.columnResolver.getColumnIdOrHeading(columnIndexes[i])] =
                override;
        }

        return displayHeadings;
    };

    return {
        findNext,
        selectMatchingRows,
        filterMatchingRows,
        clearFilterRows,
        hasFilterRows,
        getSelectedCellsTsv,
        getColumnsText,
        addRowHeadingContextMenus,
        setRenderedRows: styleUpdater.setRenderedRows,
        getSelectionVersion,
        onDataChanged,
        onRowsRendered: styleUpdater.onRowsRendered,
        setIsRowHighlighted: rowHoverStyles.setIsRowHighlighted,
        updateRowHover: rowHoverStyles.updateRowHover,
        getSelectedColumnIndexes,
        getSelectedColumnIdsOrHeadings,
        getSelectedColumnDisplayHeadings,
        getSelectedCells,
        areMultipleCellsSelected,
        areSelectedCellsAllInSameColumn,
        getCompressedValuesOfSelectedCells,
        areSelectedCellValuesValidForFiltering,
        getExportSelection,
        getSelectedRowIndexesInDisplayOrder,
        getSelectedDataRowIndexes,
        getSelectedRawValuesInColumn,
        hasSelectedDates,
        getSelectedDates,
        selectionType: selection.selectionType,
        getSelectedVisualisableRowIndex,
        getRowVisualisers: doubleClickVisualisationCreator.getRowVisualisers,
        getDefaultRowVisualiser: doubleClickVisualisationCreator.getDefaultRowVisualiser,
        setDefaultRowVisualiser: doubleClickVisualisationCreator.setDefaultRowVisualiser,
        createRowVisualisation,
        setRowHeadingContextMenuItems,
        addContextMenuItemsToRowHeading
    };
};
