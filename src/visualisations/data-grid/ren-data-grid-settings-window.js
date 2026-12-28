/**
 * The settings window a data grid's cog opens (see Ren.AddDataGridQuickLinks), offering what the
 * Layout menu of its context menu offers as a form (see Ren.MenuSettingsWindow).
 */
Ren.DataGridSettingsWindow = (() => {

    // The grid set's settings that the Layout menu changes, which Reset puts back.
    const LAYOUT_PROPERTY_NAMES = [
        "variations",
        "quickLinks",
        "statBar",
        "simpleSearchColumns",
        "simpleFilterColumns",
        "simpleSearchPlaceholder",
        "simpleFilterAlignment",
        "showRowAndColumnHeadings",
        "showColumnHeaderDownArrows",
        "simpleColumnHeadings",
        "rowHeight",
        "headingRowHeight",
        "totalsRowHeight",
        "showGridlines",
        "showVerticalGridlines",
        "showHorizontalGridlines",
        "showHeadingGridline",
        "gridlineColour",
        "alternateRowBackgrounds",
        "highlightHoveredRow",
        "hoveredRowBackground",
        "clickedRowBackground",
        "selectClickedCell",
        "headingFontStyle",
        "cellFontStyle",
        "autoPreviewEnabled"
    ];

    // visualisation -> Map of data tab index -> the grid last drawn for it, which stays the same
    // object when the grid is drawn again, as it is what the window is for.
    const gridsByVisualisation = new WeakMap();

    // The grids whose open window is to be built afresh.
    const pendingRefreshes = new Set();

    /**
     * Runs a function as if the grid's menu had been opened on it, away from any cell.
     */
    const runAsMenu = (grid, fn) => Ren.ContextMenuRegistry.withOpener(grid.element, fn);

    const buildModel = (grid, memory) => runAsMenu(grid, () => Ren.MenuSettingsModel.build(
        grid.contextMenuItems.getLayoutMenuItem().submenu,
        {
            isTechMode: Ren.UrlContext.onEditorPage(),
            includeHidden: true,
            // So that controls keep their kind as what is ticked changes.
            memory
        }
    ));

    /**
     * Gets the settings the window can change, as they are now, to be put back by restore().
     */
    const snapshot = (grid) => {

        const { visualisation, dataGroupingSettings, gridState } = grid;
        const properties = {};

        LAYOUT_PROPERTY_NAMES.forEach(name => {

            const value = visualisation[name];

            properties[name] = value && typeof value === "object"
                ? Ren.ObjectUtils.clone(value)
                : value;
        });

        return {
            properties,
            pageSize: Ren.DataGridPaging.getPageSize(visualisation),
            totalsRowPosition: dataGroupingSettings.totalsRow.position,
            scrollToBottom: !!gridState.scrollToBottom
        };
    };

    const restore = (grid, settings) => {

        const { visualisation, dataGroupingSettings, gridState } = grid;

        LAYOUT_PROPERTY_NAMES.forEach(name => {

            const value = settings.properties[name];

            if (value !== undefined) {

                visualisation[name] = value && typeof value === "object"
                    ? Ren.ObjectUtils.clone(value)
                    : value;
            }
            else if (name === "simpleColumnHeadings" && visualisation[name]) {

                // Off rather than unset, as only set options are copied to the grids sharing them.
                visualisation[name] = false;
            }
            else {

                delete visualisation[name];
            }
        });

        // The stat bar restyles itself when its own visualisation is committed.
        Ren.VisualisationSettingsSynchroniser.commitChange(
            Ren.VisualisationCollection.getVisualisationByVisualisationGuid(
                visualisation.statBarVisualisationGuid
            )
        );

        Ren.VisualisationSettingsSynchroniser.commitChange(visualisation);

        if (settings.pageSize !== Ren.DataGridPaging.getPageSize(visualisation)) {

            if (settings.pageSize === null) Ren.DataGridPaging.disablePaging(visualisation);
            else Ren.DataGridPaging.setPageSize(visualisation, settings.pageSize);
        }

        if (settings.totalsRowPosition !== dataGroupingSettings.totalsRow.position) {

            dataGroupingSettings.sortFilterGroup.setTotalsRowPosition(settings.totalsRowPosition);
        }

        if (settings.scrollToBottom !== !!gridState.scrollToBottom) {

            gridState.scrollToBottom = settings.scrollToBottom;
            gridState.notifyColumnWidthChanged();
        }
    };

    const refreshSoon = (grid) => {

        if (!Ren.MenuSettingsWindow.isOpen(grid) || pendingRefreshes.has(grid)) return;

        pendingRefreshes.add(grid);

        setTimeout(() => {

            pendingRefreshes.delete(grid);
            Ren.MenuSettingsWindow.refresh(grid);
        });
    };

    /**
     * Keeps the grid's open window showing its settings as they are changed elsewhere, such as from
     * its menu, until it is closed.
     */
    const refreshOnChanges = (grid) => {

        if (grid.isListening) return;

        grid.isListening = true;

        const onChange = () => {

            if (!Ren.MenuSettingsWindow.isOpen(grid)) {

                grid.isListening = false;

                return false;
            }

            refreshSoon(grid);
        };

        // Each stops being handled once the window is closed, so they are one handler's worth.
        const handleWhileOpen = (event) => {

            let isHandling = true;

            event.handle(() => {

                if (!isHandling) return false;

                isHandling = onChange() !== false;

                return isHandling ? undefined : false;
            });
        };

        handleWhileOpen(Ren.Messages.Events.visualisationSettingsChanged);
        handleWhileOpen(Ren.Messages.Events.dataGroupingSettingsChanged);
        handleWhileOpen(Ren.Messages.Events.gridStateChanged);
    };

    const open = (grid) => {

        const memory = new Map();
        const settingsWhenOpened = snapshot(grid);

        Ren.MenuSettingsWindow.open({
            owner: grid,
            title: "Grid Settings",
            popupReuseId: "ren-data-grid-settings-" + grid.visualisation.visualisationGuid +
                "-" + grid.dataTabIndex,
            tabs: [{ title: "Layout", buildModel: () => buildModel(grid, memory) }],
            runAction: fn => runAsMenu(grid, fn),
            onReset: () => {

                restore(grid, settingsWhenOpened);
                refreshSoon(grid);
            },
            resetTitle: "Puts the grid's layout back as it was when this window was opened"
        });

        refreshOnChanges(grid);
    };

    /**
     * Creates the cog that opens the window on a grid, given { visualisation, dataTabIndex,
     * element, contextMenuItems, dataGroupingSettings, gridState }.  A window already open on an
     * earlier drawing of the grid is for this one from now on.
     */
    const createButton = (gridDetails) => {

        const { visualisation, dataTabIndex } = gridDetails;

        if (!gridsByVisualisation.has(visualisation)) {
            gridsByVisualisation.set(visualisation, new Map());
        }

        const grids = gridsByVisualisation.get(visualisation);

        if (!grids.has(dataTabIndex)) grids.set(dataTabIndex, {});

        const grid = Object.assign(grids.get(dataTabIndex), gridDetails);

        refreshSoon(grid);

        const button = Ren.HtmlUtils.create("button")
            ._attr("type", "button")
            ._addClass("ren-data-grid__settings-button", "qa-ren-data-grid-settings")
            ._attr("title", "Grid settings")
            ._append(Ren.CogIcon.create("ren-data-grid__settings-icon", 12));

        button.addEventListener("click", () => open(grid));

        return button;
    };

    return {
        createButton
    };
})();
