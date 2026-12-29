/**
 * Creates a datagrid in the DOM.
 */
Ren.CreateDataGrid = (
    tabularData,
    dataTabIndex,
    dataTabTitle,
    visualisation,
    visualisationStyles,
    gridStateGroup,
    container,
    containerViewport,
    gridSetGuid,
    dataGridGuid,
    contextMenu,
    dataGridDataGroupingSettingsGroup,
    tabularDataTransformers,
    dataGroupingSettingsGroupOption,
    settingsTabs) => {

    tabularData = Ren.TabularDataPool.provideClone(
        tabularData,
        visualisation.dataSourceUri,
        [dataTabIndex],
        null, //dataTabGroup,
        dataGridDataGroupingSettingsGroup,
        tabularDataTransformers
    );

    // Settings hold columns by position, so a grid set's grids each need a group of their own, or
    // one grid would take another's settings and apply them to whatever columns it has there.
    const dataGroupingSettingsGroup =
        dataGroupingSettingsGroupOption ?? visualisation.dataGroupingSettingsGroup;

    const existingDataGroupingSettings =
        Ren.DataGroupingSettingsCollection.getDataGroupingSettingsTransformed(
            dataGroupingSettingsGroup,
            tabularData
        );

    const expandedGroups = new Set();

    const dataGroupingSettings = Ren.DataGroupingSettingsFactory.createDataGroupingSettings(
        tabularData,
        visualisation,
        expandedGroups,
        true,
        dataGroupingSettingsGroup
    );

    // Set before any settings are applied, so that the first rows placed are already paged.
    dataGroupingSettings.paging.pageSize = Ren.DataGridPaging.getPageSize(visualisation);

    Ren.Messages.Requests.tabularDataColumnSummary.handle((guid, columnIndex, anchorElement) => {

        if (visualisation.isDestroyed) return false;

        if (tabularData.tabularDataGuid === guid) {

            Ren.ShowTabularDataColumnSummaryWindow(tabularData, columnIndex, anchorElement);
        }
    });

    Ren.DataGroupingSettings_Debug(tabularData, dataGridGuid, dataGroupingSettings);

    // A height dragged with the grid set's resize handle takes the place of the declared one.
    const maxHeight = visualisation.resizedMaxHeight || visualisation.maxHeight;

    visualisationStyles.setMaxWidthAndHeight(
        visualisation.maxWidth,
        maxHeight,
        !!maxHeight  // explicitMaxHeightSet
    );

    const sortFilterGroup = dataGroupingSettings.sortFilterGroup;

    const existingGridState = Ren.GridStateCollection.getGridStateTransformed(
        gridStateGroup,
        visualisation.visualisationGuid,
        tabularData
    );

    const gridState = Ren.GridState(
        tabularData,
        visualisation,
        dataGroupingSettings,
        gridStateGroup,
        dataGridGuid
    );

    const dataGridColumnLeftPositions = Ren.DataGridColumnLeftPositions(
        dataGroupingSettings,
        gridState
    );

    const dataGridCellSelection = Ren.DataGridCellSelection(
        tabularData,
        dataGroupingSettings,
        dataGridGuid,
        gridState,
        visualisation
    );

    Ren.GridState_Debug(tabularData, gridState);

    const setColumnVisibility = (columnIndex, visible) => {

        gridState.setColumnVisibility(columnIndex, visible);
        Ren.Messages.Events.gridStateChanged.notify(gridState);
        Ren.Messages.Events.columnVisibilityChanged.notify();
    };

    // rowTopBase is taken from the tops of the rows below any frozen ones, keeping the numbers
    // positioning them far down a tall grid small enough for the browser to hold exactly (see
    // Ren.DataGridScroller).  0 unless the grid's scroll is scaled.
    const dataGridScrollPos = { x: 0, y: 0, rowTopBase: 0 };

    const freezePanesCoords = {
        x: tabularData.FreezePanesColumnIndex,
        y: 0
    };

    // The qa-ren-grid-index class lets the IVTs address a grid.  It must stay in step with the
    // grid's index in Ren.QA's list, which is why Ren.QA.init is called from this same function.
    const className = `${gridState.dataGridGuid} qa-ren-grid-index-${Ren.QADataGridCount}`;
    Ren.QADataGridCount++;

    const dataGridSections = Ren.DataGridSections(
        gridState,
        containerViewport,
        className
    );

    const dimensionManager = Ren.DataGridDimensionManager(
        tabularData,
        visualisation,
        dataGroupingSettings,
        dataGridGuid,
        dataGridSections,
        dataGridColumnLeftPositions,
        visualisationStyles,
        containerViewport,
        freezePanesCoords
    );

    const dimensions = dimensionManager.dimensions;

    const _dataGrid = {
        element: dataGridSections.dataGrid,
        container,
        dataGridGuid,
        dataGroupingSettings,
        dataTabIndex,
        dimensions,
        gridState,
        tabularData,
        expandedGroups
    };

    dataGridSections.dataGrid.addEventListener("click", (e) => {

        if (!e.target.classList.contains("ren-data-grid__group-expand-collapse-button")) return;

        const cell = e.target.closest(".ren-data-grid__cell");
        if (!cell) return;

        const r = Ren.HtmlUtils.getRowIndex(cell);
        Ren.Messages.Requests.groupExpandCollapse.notify(gridState.dataGridGuid, r - tabularData.HeadingCount);
    });

    const contextMenuItems = Ren.ContextMenuItems(
        tabularData,
        dataGroupingSettings,
        expandedGroups,
        setColumnVisibility,
        contextMenu,
        gridSetGuid,
        dataGridGuid,
        dataGridCellSelection,
        gridState,
        visualisation
    );

    dataGridCellSelection.setRowHeadingContextMenuItems(contextMenuItems);

    const totalsRowPositioner = Ren.DataGridTotalsRowPositioner(
        tabularData,
        visualisation,
        dataGroupingSettings,
        dataGridSections,
        dataGridScrollPos,
        gridState
    );

    const getRowLayout = (heights) => Ren.DataGridRowLayout.getLayout(
        tabularData,
        visualisation,
        dataGroupingSettings,
        heights
    );

    // The renderer and the style updater are created below.
    const scroller = Ren.DataGridScroller({
        visualisation,
        dataGroupingSettings,
        gridState,
        dimensions,
        containerViewport,
        dataGridSections,
        dataGridColumnLeftPositions,
        dataGridScrollPos,
        totalsRowPositioner,
        getRowLayout,
        renderNewlyVisibleRows: () => dataGridRenderer.renderNewlyVisibleRows(),
        recordRenderedRows: () => dataGridRenderer.recordRenderedRows(),
        updateDataGridStyles: () => dataGridStyleUpdater.updateDataGridStyles()
    });

    _dataGrid.onViewportScroll = scroller.onViewportScroll;

    /**
     * Shows the page of groups or data rows at the given index, from its top.
     */
    const setPageIndex = (pageIndex) => {

        sortFilterGroup.setPageIndex(pageIndex);

        scroller.scrollToY(0);
    };

    _dataGrid.setPageIndex = setPageIndex;

    _dataGrid.updateDimensions = () => dimensionManager.updateDimensions();

    Ren.Messages.Requests.qaDataGridScroll.handle((scrollTop) => {

        if (visualisation.isDestroyed) return false;

        scroller.scrollToY(scrollTop);
    });

    const show = () => {

        dataGridSections.show();

        // To where it was when the grid's grid set tab was last viewed.
        scroller.restoreScrollPos();
    };

    _dataGrid.show = show;

    Ren.DataGridColumnInitialVisibility.setInitialColumnVisibility(
        tabularData,
        gridState
    );

    // Shared by the two drags that move every cell at once, each turning transitions off meanwhile.
    const transitionSuppression = Ren.DataGridTransitionSuppression(dataGridGuid);

    Ren.CreateDataGridColumnResizeHandles(
        dataGridGuid,
        tabularData.ColumnCount,
        freezePanesCoords,
        dataGridSections,
        gridState,
        dataGridColumnLeftPositions,
        transitionSuppression
    );

    gridState.resetColumnWidths();

    const rowIndexesIncHeadingsRendered = new Set();

    const columnIndexesRendered = new Set();

    const dataGridRenderer = Ren.DataGridCellRenderer(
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
        dataGridColumnLeftPositions
    );

    // Only the rows in the page are styled as selected.
    dataGridCellSelection.setRenderedRows(dataGridRenderer.forEachRenderedRow);

    const dataGridColumnDrag = Ren.DataGridColumnDrag(
        gridState,
        dataGridSections.dataGrid,
        transitionSuppression
    );

    // Deferred until the headings are rendered.
    Ren.FnUtils.defer(() => {

        dataGridColumnDrag.initialiseDragListeners();
    });

    const clickedRow = Ren.DataGridClickedRow(
        tabularData,
        visualisation,
        dataGroupingSettings,
        dataGridGuid,
        dataGridSections.dataGrid,
        dataGridCellSelection.areMultipleCellsSelected,
        () => {

            if (Ren.DataGridRowColours.getClickedRowBackground(visualisation)) {

                dataGridStyleUpdater.updateDataGridStyles();
                dataGridCellSelection.updateRowHover();
            }
        }
    );

    dataGridCellSelection.setIsRowHighlighted((r) =>
        clickedRow.isClicked(r) &&
        Ren.DataGridRowColours.getClickedRowBackground(visualisation) !== null);

    const dataGridStyleUpdater = Ren.DataGridStyleUpdater(
        tabularData,
        visualisation,
        dataGroupingSettings,
        expandedGroups,
        dimensions,
        dataGridGuid,
        gridState,
        dataGridColumnLeftPositions,
        dataGridRenderer.getRowIndexesIncHeadingsInView,
        (rowY) => rowY < freezePanesCoords.y + 1 ? 0 : dataGridScrollPos.rowTopBase,
        clickedRow.isClicked
    );

    Ren.DataGridTooltips(
        tabularData,
        dataGroupingSettings,
        gridState,
        dataGridSections.dataGrid
    );

    let lastProcessedColumnRenderSignifier = null;
    let lastProcessedDimensionUpdateSignifier = null;

    Ren.Messages.Events.dataGridColumnFormattingChanged.handle((changedDataGroupingSettings, columnIndex) => {

        if (visualisation.isDestroyed) return false;
        if (changedDataGroupingSettings !== dataGroupingSettings) return;

        if (columnIndexesRendered.has(columnIndex)) dataGridRenderer.renderColumn(columnIndex);
    });

    Ren.Messages.Requests.redrawColumn.handle((columnHeading) => {

        if (visualisation.isDestroyed) return false;

        const columnIndex = tabularData.columnResolver.getColumnIndex(columnHeading);

        // Otherwise the column's cells are drawn when it comes into view.
        if (!columnIndexesRendered.has(columnIndex)) return;

        // Rows a scroll has just drawn are otherwise not recorded until the next frame.
        dataGridRenderer.recordRenderedRows();
        dataGridRenderer.renderColumn(columnIndex);
    });

    Ren.Messages.Events.dataGroupingSettingsChanged.handle((changedDataGroupingSettings) => {

        if (visualisation.isDestroyed) return false;

        if (!Ren.ReportContextMatch.isSameDataGroupingSettingsGroup(
            changedDataGroupingSettings,
            dataGroupingSettings
        )) {

            return;
        }

        if (changedDataGroupingSettings.signifier === lastProcessedColumnRenderSignifier) return;
        if (changedDataGroupingSettings.isDestroyedCleanup) return;

        lastProcessedColumnRenderSignifier = changedDataGroupingSettings.signifier;

        // Tooltips and alignment are not in the DOM, so a change to them alone renders nothing
        // again.
        if (changedDataGroupingSettings.stylesOnlySignifier ===
            changedDataGroupingSettings.signifier) {

                return;
        }

        Ren.FnUtils.defer(() => {

            columnIndexesRendered.forEach((columnIndex) => {

                dataGridRenderer.renderColumn(columnIndex);
            });
        });
    });

    Ren.Messages.Events.dataGridTabChanged.handle((dataGridGuid) => {

        if (visualisation.isDestroyed) return false;
        if (dataGridGuid !== gridState.dataGridGuid) return;

        Ren.FnUtils.defer(() => {

            totalsRowPositioner.positionTotalsRow();
        });
    });

    Ren.Messages.Requests.groupExpandCollapse.handle((guid, rowIndex) => {

        if (visualisation.isDestroyed) return false;
        if (guid !== gridState.dataGridGuid) return;

        const grouping = dataGroupingSettings.groupings.getGroupingWithRowIndex(rowIndex);

        if (!grouping) return;

        const group = grouping.getGroupWithRowIndex(rowIndex);

        if (!group) return;

        const isGroupExpanded = Ren.DataGrid_ExpandCollapse.isGroupExpanded(
            tabularData,
            expandedGroups,
            grouping,
            group
        );

        if (!isGroupExpanded) {

            dataGroupingSettings.sortFilterGroup.expandGroup(group);
        }
        else {

            dataGroupingSettings.sortFilterGroup.collapseGroup(group);
        }
    });

    Ren.Messages.Requests.collapseAllGroups.handle((dataGridGuid) => {

        if (visualisation.isDestroyed) return false;

        // A null dataGridGuid collapses every datagrid's groups.
        if (dataGridGuid && dataGridGuid !== gridState.dataGridGuid) return;

        dataGroupingSettings.sortFilterGroup.collapseAllGroups();
        dataGridRenderer.renderNewlyVisibleRows();
        Ren.Messages.Requests.repaint.notify();
    });

    Ren.Messages.Events.variationsChanged.handle(() => {

        if (visualisation.isDestroyed) return false;

        dataGridRenderer.renderNewlyVisibleRows();
        Ren.Messages.Requests.repaint.notify();
    });

    sortFilterGroup.onChanged((isDataChange) => {

        if (isDataChange) return; // See Ren.DataGridDataChanges.

        dataGridRenderer.clearCache();

        dataGridRenderer.removeRenderedGroupRows();

        dataGridRenderer.renderNewlyVisibleRows();
        dataGridStyleUpdater.updateDataGridStyles();

        Ren.Messages.Requests.repaint.notify();

        // The rows on screen are the filtered ones as of here, so the grid is undimmed now rather
        // than at the end of the turn.
        Ren.VisualisationFilterDim.undimVisualisation(visualisation);
    });

    Ren.Messages.Requests.dataGridShowHideColumnsWindow.handle((guid, element, scope) => {

        if (visualisation.isDestroyed) return false;

        if (guid === dataGridGuid) {

            Ren.ShowShowHideColumnsWindow(
                tabularData,
                gridState,
                setColumnVisibility,
                element,
                scope
            );

            Ren.VisualisationCollection.setFocus(visualisation);
        }
    });

    Ren.DataGridDataChanges({
        tabularData,
        visualisation,
        dataGridGuid,
        dataGroupingSettings,
        dataGridRenderer,
        dataGridCellSelection,
        clickedRow,
        dataGridScrollPos,
        getRowLayout,
        updateDimensions: () => {

            dimensionManager.updateDimensions();
            scroller.updateVerticalScrollScale();
        },
        updateDataGridStyles: dataGridStyleUpdater.updateDataGridStyles,
        scrollDataGridTo: scroller.scrollDataGridTo
    });

    contextMenuItems.addDataGridMenuItems(dataGridSections.dataGrid);

    const gridStateApplyer = Ren.GridStateApplyer(
        tabularData,
        visualisation,
        gridState,
        visualisation.containingReportGuid,
        gridStateGroup
    );

    _dataGrid.gridStateApplyer = gridStateApplyer;

    // Before applying gridState, so that unhiddenColumnWidths is populated.
    gridState.resetColumnWidths();

    // Transformers change the columns that saved settings are checked against, so with any, the
    // settings are found by key alone rather than checked against the grid set's queries.
    const hasTransformers = tabularDataTransformers && tabularDataTransformers.length > 0;
    const gridStateTabs = hasTransformers ? null : settingsTabs?.gridState;
    const dataGroupingSettingsTabs = hasTransformers ? null : settingsTabs?.dataGroupingSettings;

    Ren.DataGridInitialSettings.applyGridState(
        gridStateApplyer,
        existingGridState,
        gridStateGroup,
        gridStateTabs,
        dataTabIndex,
        hasTransformers
    );

    let areRowAndColumnHeadingsLaidOut = null;

    /**
     * Makes room for the row and column headings, or takes it back, if they have been shown or
     * hidden.  Returns whether they had been.
     */
    const layOutRowAndColumnHeadings = () => {

        const { showRowAndColumnHeadings } = gridState;

        if (showRowAndColumnHeadings === areRowAndColumnHeadingsLaidOut) return false;

        areRowAndColumnHeadingsLaidOut = showRowAndColumnHeadings;

        dataGridSections.resizeHeadingCorner();
        dataGridColumnLeftPositions.updatePositions();

        return true;
    };

    // An older gridState can have shown or hidden them.
    layOutRowAndColumnHeadings();

    // After gridState has been applied, so that column visibility is correct.
    dataGridStyleUpdater.updateDataGridStyles();

    dataGridRenderer.renderHeadingRows();

    const dataGroupingSettingsApplyer = Ren.DataGroupingSettingsApplyer(
        tabularData,
        dataGroupingSettings
    );

    _dataGrid.dataGroupingSettingsApplyer = dataGroupingSettingsApplyer;

    Ren.DataGridInitialSettings.applyDataGroupingSettings(
        visualisation,
        dataGroupingSettingsApplyer,
        existingDataGroupingSettings,
        dataGroupingSettingsGroup,
        dataGroupingSettingsTabs,
        dataTabIndex
    );

    Ren.QueryParameterFilter.applyFiltersToDataGroupingSettings(
        dataGroupingSettings,
        tabularData,
        visualisation
    );

    // A visualisation following this grid's filterGroup (e.g. a date/value chart) may have drawn
    // before these filters were applied, and would otherwise keep showing, and caching under this
    // signifier, the unfiltered data.
    const hasAppliedFilters = dataGroupingSettings.hasFilter() ||
        Ren.DataGroupingSettings_Services_FilterAccessors
            .getRowFilterableGroupingColumnValueFilters(dataGroupingSettings, tabularData).length > 0;

    if (hasAppliedFilters) {

        dataGroupingSettings.signifier = Ren.RandomUtils.generateRandomClassName();
        dataGroupingSettings.notifyFilterGroupChanged();
    }

    dataGridRenderer.initialrepaint();

    let appliedTextMetrics = Ren.DataGridTextMetrics.getTextMetrics(visualisation);

    // { signifier, restore } for the column widths from before a font was previewed.
    let widthsBeforePreview = null;

    // Fits the columns to their text again if its font has changed.  They go back to just what they
    // were when a preview ends.
    const refitColumnsToFont = () => {

        const isPreviewing = Ren.DataGridFonts.isPreviewing(visualisation);

        const textMetrics = Ren.DataGridTextMetrics.getTextMetrics(visualisation);
        const { signifier } = textMetrics;

        if (signifier !== appliedTextMetrics.signifier) {

            if (isPreviewing && !widthsBeforePreview) {

                widthsBeforePreview = {
                    signifier: appliedTextMetrics.signifier,
                    restore: gridState.keepColumnWidths()
                };
            }

            if (widthsBeforePreview?.signifier === signifier) widthsBeforePreview.restore();
            else gridState.refitColumnWidths(appliedTextMetrics, textMetrics);

            appliedTextMetrics = textMetrics;
        }

        if (!isPreviewing) widthsBeforePreview = null;
    };

    Ren.Messages.Events.themeChanged.handle(() => {

        if (visualisation.isDestroyed) return false;

        refitColumnsToFont();
        dataGridStyleUpdater.updateColourScheme();
    });

    Ren.Messages.Events.dataGridDimensionsUpdated.handle((guid) => {

        if (visualisation.isDestroyed) return false;
        if (guid !== dataGridGuid) return;

        dataGridSections.resizeFrozenSectionsToMatchViewport();
        scroller.updateVerticalScrollScale();
    });

    // Shown behind initialrepaint's deferred first rows, and sized to them, as the first repaint
    // can come before them.  Not by notifying a repaint: the other repaint listeners are sensitive
    // to when one comes.
    Ren.Messages.Requests.repaint.handleOnce(() => {

        if (visualisation.isDestroyed) return false;

        Ren.FnUtils.defer(() => {

            if (visualisation.isDestroyed) return;

            dimensionManager.updateDimensions();
            dataGridStyleUpdater.updateDataGridStyles();
            container.classList.add("ren-grid-set--shown");
        });
    });

    Ren.Messages.Events.popupResized.handle(() => {

        if (visualisation.isDestroyed) return false;
        dimensionManager.updateDimensions();
        dataGridStyleUpdater.updateDataGridStyles();
    });

    // The follow-up passes of the last repaint, which a later repaint replaces rather than adds to,
    // so that a run of repaints (as while the window is resized) doesn't pile them up.
    let repaintFollowUpTimeouts = [];

    Ren.Messages.Requests.repaint.handle(() => {

        if (visualisation.isDestroyed) return false;

        dimensionManager.updateDimensions();
        dataGridStyleUpdater.updateDataGridStyles();

        for (let i = 0; i < repaintFollowUpTimeouts.length; i++) {
            clearTimeout(repaintFollowUpTimeouts[i]);
        }

        const followUp = () => {

            if (visualisation.isDestroyed) return;

            dimensionManager.updateDimensions();
            dataGridStyleUpdater.updateDataGridStyles();
            totalsRowPositioner.positionTotalsRow();
        };

        repaintFollowUpTimeouts = [setTimeout(followUp, 50), setTimeout(followUp, 500)];
    });

    Ren.Messages.Events.columnResized.handle(() => {

        if (visualisation.isDestroyed) return false;
        dimensionManager.updateDimensions();
        dataGridStyleUpdater.updateDataGridColumnStyles();
    });

    Ren.Messages.Events.columnVisibilityChanged.handle(() => {

        if (visualisation.isDestroyed) return false;
        dimensionManager.updateDimensions();
        dataGridStyleUpdater.updateDataGridColumnStyles();

        // Avoids truncation of the frozen top section after a column is made visible.
        Ren.FnUtils.defer(() => { dimensionManager.updateDimensions(); }, 20);
    });

    Ren.Messages.Events.dataGroupingSettingsChanged.handle((changedDataGroupingSettings) => {

        if (visualisation.isDestroyed) return false;

        const isSameReportContext = Ren.ReportContextMatch.isSameReportContext(
            changedDataGroupingSettings.containingReportGuid,
            dataGroupingSettings.containingReportGuid
        );

        // Any settings group in this grid's own report instance, not another instance's.
        if (!isSameReportContext) return;

        if (changedDataGroupingSettings.signifier === lastProcessedDimensionUpdateSignifier) return;
        if (changedDataGroupingSettings.isDestroyedCleanup) return;

        lastProcessedDimensionUpdateSignifier = changedDataGroupingSettings.signifier;

        Ren.FnUtils.defer(() => {

            if (visualisation.isDestroyed) return;

            dimensionManager.updateDimensions();
            dataGridStyleUpdater.updateDataGridColumnStyles();
        });
    });

    Ren.Messages.Events.tabbedModuleTabChanged.handle(() => {

        if (visualisation.isDestroyed) return false;
        dimensionManager.updateDimensions(); // Necessary to keep stat bar position updated.
        Ren.Messages.Requests.repaint.notify();
    });

    Ren.Messages.Events.gridStateChanged.handle((newGridState) => {

        if (visualisation.isDestroyed) return false;
        if (!newGridState) return;
        if (newGridState.gridStateGroup !== gridStateGroup) return;

        dataGridStyleUpdater.updateDataGridStyles();
    });

    const getSelectedCellsTsv = () => dataGridCellSelection.getSelectedCellsTsv();

    _dataGrid.getSelectedCellsTsv = getSelectedCellsTsv;

    _dataGrid.cellSelection = dataGridCellSelection;

    Object.assign(_dataGrid, Ren.DataGridRowKeys(
        tabularData,
        dataGroupingSettings,
        dataGridSections.dataGrid
    ));

    Ren.DataGridFindRequests({
        visualisation,
        dataGridGuid,
        dataGridCellSelection,
        scrollCellIntoView: scroller.scrollCellIntoView
    });

    Ren.DataGridUpdater.bindDataGroupingSettingsChangedMessages(
        tabularData,
        dataGroupingSettings,
        dataGroupingSettingsApplyer
    );

    if (!Ren.UrlContext.onEditorPage()) {

        Ren.AddDataGridVariations(
            dataGridSections,
            dataGridGuid,
            visualisation
        );
    }

    Ren.AddDataGridQuickLinks(
        gridSetGuid,
        dataGridGuid,
        dataGridSections,
        dimensions,
        container,
        visualisation,
        dataGridCellSelection,
        dataGroupingSettings,
        Ren.DataGridSettingsWindow.createButton({
            visualisation,
            dataTabIndex,
            element: dataGridSections.dataGrid,
            contextMenuItems,
            dataGroupingSettings,
            gridState
        })
    );

    Ren.QA.init(dataGroupingSettings, dataGridCellSelection);

    const getRowValue = (rowModel, columnIndex) => {

        return tabularData.CompressionDictionary.decompressValue(
            rowModel.CV[columnIndex],
            columnIndex
        );
    };

    _dataGrid.getRowValue = getRowValue;

    Ren.Messages.Requests.applyDeserialisedGridState.handle((
        settings,
        containingReportGuid) => {

        if (visualisation.isDestroyed) return false;

        const isSameGroup = Ren.ReportContextMatch.isSameGroup(
            settings.gridStateGroup,
            containingReportGuid,
            gridStateGroup,
            visualisation.containingReportGuid
        );

        if (!isSameGroup) return;

        gridStateApplyer.applyDeserializedGridState(settings, false, true);
        dataGridRenderer.renderNewlyVisibleRows();
        Ren.Messages.Requests.repaint.notify();
    });

    Ren.Messages.Requests.reapplyQueryParameterFilters.handle((
        dataGroupingSettingsGroup,
        containingReportGuid) => {

        if (visualisation.isDestroyed) return false;

        const isSameGroup = Ren.ReportContextMatch.isSameGroup(
            dataGroupingSettingsGroup,
            containingReportGuid,
            visualisation.dataGroupingSettingsGroup,
            visualisation.containingReportGuid
        );

        if (!isSameGroup) return;

        // A cached popup reopen re-applies default settings, which may reinstate a default column
        // filter, so the URL query parameter filter is re-asserted over it.
        Ren.QueryParameterFilter.reapplyFiltersToDataGroupingSettings(
            dataGroupingSettings,
            tabularData,
            visualisation
        );

        dataGridRenderer.renderNewlyVisibleRows();
        Ren.Messages.Requests.repaint.notify();
    });

    Ren.Messages.Requests.applyDeserialisedDataGroupingSettings.handle((
        settings,
        containingReportGuid) => {

        if (visualisation.isDestroyed) return false;

        const isSameGroup = Ren.ReportContextMatch.isSameGroup(
            settings.dataGroupingSettingsGroup,
            containingReportGuid,
            dataGroupingSettingsGroup,
            visualisation.containingReportGuid
        );

        if (!isSameGroup) return;

        dataGroupingSettingsApplyer.applyDataGroupingSettings(settings);

        // Open settings editors rebuild only when this fires, and it re-renders rendered columns,
        // whose aggregated values renderNewlyVisibleRows would not update.
        dataGroupingSettings.fireChangedEvent();

        // Whether or not the settings changed the filters, as they may have removed them.
        dataGroupingSettings.notifyFilterGroupChanged();

        dataGridRenderer.renderNewlyVisibleRows();
        Ren.Messages.Requests.repaint.notify();
    });

    // The paging bar is only added once the grid is paged, which it may become later on.
    const addPagingBarIfPaged = () => {

        if (_dataGrid.pagingBarVisualisation) return;
        if (dataGroupingSettings.paging.pageSize === null) return;

        Ren.DataGrid_PagingBar(_dataGrid, gridStateGroup, visualisation.element, visualisation);
    };

    const removePagingBarIfNotPaged = () => {

        if (!_dataGrid.pagingBarVisualisation) return;
        if (dataGroupingSettings.paging.pageSize !== null) return;

        const pagingBarVisualisation = _dataGrid.pagingBarVisualisation;

        _dataGrid.pagingBarVisualisation = null;

        if (visualisation.pagingBarVisualisationGuid === pagingBarVisualisation.visualisationGuid) {
            visualisation.pagingBarVisualisationGuid = null;
        }

        Ren.VisualisationCollection.destroyVisualisation(pagingBarVisualisation, true);
    };

    // The stat bar is in a settings group of its own, so hears nothing of the grid set's paging.
    const repositionStatBar = () => {

        const statBarVisualisation = Ren.VisualisationCollection.getVisualisationByVisualisationGuid(
            visualisation.statBarVisualisationGuid
        );

        if (!statBarVisualisation) return;

        Ren.Messages.Events.visualisationSettingsChanged.notify(statBarVisualisation);
    };

    let appliedRowHeights = Ren.DataGridRowHeight.getRowHeights(visualisation);

    /**
     * Lays the grid out again if its rows' heights have changed, keeping the same row at the top,
     * beneath the heading rows.
     */
    const applyRowHeights = () => {

        const rowLayout = getRowLayout();

        if (Ren.DataGridRowHeight.areSameHeights(rowLayout.heights, appliedRowHeights)) return;

        const appliedLayout = getRowLayout(appliedRowHeights);
        const topRowY =
            appliedLayout.getRowYAt(dataGridScrollPos.y + appliedLayout.headingRowsHeight);

        const y = Math.round(rowLayout.getOffsetAt(topRowY) - rowLayout.headingRowsHeight);

        appliedRowHeights = rowLayout.heights;

        dimensionManager.updateDimensions();
        scroller.scrollToY(y);
        dataGridStyleUpdater.updateDataGridStyles();
        Ren.Messages.Requests.repaint.notify();
    };

    Ren.Messages.Events.dataGridFontPreviewChanged.handle((previewedVisualisation) => {

        if (visualisation.isDestroyed) return false;
        if (previewedVisualisation !== visualisation) return;

        refitColumnsToFont();
        applyRowHeights();
        dataGridStyleUpdater.updateDataGridStyles();
    });

    Ren.Messages.Events.visualisationSettingsChanged.handle((changedVisualisation) => {

        if (visualisation.isDestroyed) return false;

        if (changedVisualisation.visualisationSettingsGroup !==
            visualisation.visualisationSettingsGroup) return;

        refitColumnsToFont();
        applyRowHeights();

        if (layOutRowAndColumnHeadings()) {

            dimensionManager.updateDimensions();
            Ren.Messages.Requests.repaint.notify();
        }

        dataGridStyleUpdater.updateDataGridStyles();
        dataGridCellSelection.updateRowHover();

        const pageSize = Ren.DataGridPaging.getPageSize(visualisation);

        if (pageSize === dataGroupingSettings.paging.pageSize) return;

        sortFilterGroup.setPageSize(pageSize);

        scroller.scrollToY(0);

        addPagingBarIfPaged();
        removePagingBarIfNotPaged();
        repositionStatBar();
    });

    Ren.FnUtils.defer(() => {

        // Before the stat bar, which is positioned according to whether the paging bar is there.
        addPagingBarIfPaged();

        Ren.DataGrid_StatBar(_dataGrid, gridStateGroup, visualisation.element, visualisation);
    });

    return _dataGrid;
};
