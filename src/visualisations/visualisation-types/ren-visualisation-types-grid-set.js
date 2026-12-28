Ren.VisualisationTypes_GridSet = {
    visualisationTypeName: "GridSet",
    tagName: "ren-grid",
    availableOptions: {
        dataSourceUri: "String",
        settingsGroup: "String",
        dataTabIndex: "Number",
        dataTabIndexes: "Number[]",
        dataTabGroup: "String",
        includeAllTabs: "Boolean",

        // Gives the set's tabs with the same columns one set of data grouping settings, so that a
        // grouping, sort or format set on one tab is set on them all.  Each tab keeps its own
        // filters.  Without it, each tab has settings of its own.
        syncTabSettings: "Boolean",
        maxWidth: "String",
        maxHeight: "String",
        settingsNonSerializable: "Boolean",
        isAlreadyCreated: "Boolean",

        // Not synchronised, so that each grid set has its own (see
        // Ren.DataGridRowAndColumnHeadings).
        showRowAndColumnHeadings: "Boolean",
        showTabTitles: "Boolean",
        columnDefaults: "Object",
        statBar: "Boolean",
        totalsRow: "string",
        quickLinks: "Boolean",
        undoLinks: "Boolean",
        variations: "Boolean",
        showColumnHeaderDownArrows: "Boolean",

        // Plain column headings without down arrows, which sort by their column when clicked (see
        // Ren.DataGridSimpleHeadings).
        simpleColumnHeadings: "Boolean",
        highlightHoveredRow: "Boolean",

        // The height of each row in pixels, at least the default of 22, such as for rows of buttons
        // (see Ren.DataGridRowHeight).
        rowHeight: "Number",

        // Override rowHeight for the heading rows and the totals row.
        headingRowHeight: "Number",
        totalsRowHeight: "Number",

        // On unless false, other than the line under the headings, which depends on the others
        // unless set.  showGridlines is for both directions, where they aren't set.  The colour is
        // the theme's where it isn't set.  Like the alternate row backgrounds, not synchronised, so
        // that each grid set has its own (see Ren.DataGridRowColours).
        showGridlines: "Boolean",
        showVerticalGridlines: "Boolean",
        showHorizontalGridlines: "Boolean",
        showHeadingGridline: "Boolean",
        gridlineColour: "String",

        // The backgrounds the rows of the second-to-outermost grouping alternate between,
        // { first, second }, either of which can be left out.
        alternateRowBackgrounds: "Object",

        // Highlights the row last clicked, where it is set.
        clickedRowBackground: "String",

        // The background of the row under the mouse, in place of the theme's.
        hoveredRowBackground: "String",

        // The fonts of the column headings and the cells, as CSS such as "font-weight: bold;
        // font-size: 14px".  Not synchronised, so that each grid set has its own (see
        // Ren.DataGridFonts).
        headingFontStyle: "String",
        cellFontStyle: "String",

        // The columns searched by a search box above the grid, and those with a filter button
        // beside it, as arrays or comma-separated.  A filter's can be { column, label, placeholder
        // }, to change the column's name and what the button shows when the filter is off.  Not
        // synchronised, so that each grid set has its own (see Ren.DataGridSimpleFilters).
        simpleSearchColumns: "Object",
        simpleFilterColumns: "Object",

        // The search box's placeholder, in place of one naming the columns.
        simpleSearchPlaceholder: "String",

        // The side of the grid the simple filters are on, "left" or "right", the default.
        simpleFilterAlignment: "String",

        // On unless false, when clicking a cell only clears the selection.  Dragging still selects.
        selectClickedCell: "Boolean",

        // Previews function editor code for the row of the cell the editor was opened from (see
        // Ren.FunctionEditorAutoPreview).  Undefined, the default, is on until a preview is slow.
        autoPreviewEnabled: "Boolean",

        // The number of the second-to-last grouping's groups (or data rows, without groupings)
        // shown per page, paged client-side.
        pageSize: "Number",

        // Lists every row the data holds, whatever the filters on the grid's settings group say.
        // The filters go on being kept and edited as they are on any other grid - its column
        // heading popups and the filter modules opened from them still write them, and whatever
        // else follows the group still filters by them - but the grid itself stops hiding rows for
        // them, so a grid whose rows are the list a reader is choosing from stays the whole list.
        // Only worth setting on a grid that says which rows the filters keep in some other way of
        // its own: the date/value chart's dates grid, whose tick column does (see
        // Ren.DateValueChart_DateMarkersGrid).
        ignoreRowFilters: "Boolean"
    },
    defaultOptions: {
        dataTabIndexes: [1],
        dataTabGroup: null,
        includeAllTabs: false,
        syncTabSettings: false,
        showRowAndColumnHeadings: false,
        showTabTitles: false,
        maxHeight: "37rem",
        statBar: true,
        totalsRow: "Bottom",
        quickLinks: true,
        undoLinks: true,
        variations: true,
        showColumnHeaderDownArrows: true,
        highlightHoveredRow: true,
        horizontalScrollbar: true,
        verticalScrollbar: true,
        settingsNonSerializable: false,
        fillAvailableSpace: true,
        ignoreRowFilters: false,
        pageSize: null,
        rowHeight: null,
        headingRowHeight: null,
        totalsRowHeight: null
    },
    synchronisedOptions: {
        statBar: "Boolean",
        totalsRow: "string",
        quickLinks: "Boolean",
        undoLinks: "Boolean",
        variations: "Boolean",
        showColumnHeaderDownArrows: "Boolean",
        simpleColumnHeadings: "Boolean",
        highlightHoveredRow: "Boolean",
        autoPreviewEnabled: "Boolean",
        pageSize: "Number",
        rowHeight: "Number",
        headingRowHeight: "Number",
        totalsRowHeight: "Number"
    },

    // The properties saved with the report settings (see Ren.VisualisationPropertiesTransformer).
    // A grid declared as <ren-grid> markup is rebuilt from that markup on every load rather than
    // written to the settings file's visualisations list, so the parts of it the reader turns on
    // and off through its context menu are only remembered by being listed here.  The values are
    // saved as they stand rather than only when they differ from the markup, which is not
    // recorded: a grid whose markup hides its variations and whose reader has shown them has to
    // save the shown state to keep it.
    persistedProperties: [
        "statBar",
        "variations",
        "quickLinks",
        "showRowAndColumnHeadings",
        "showColumnHeaderDownArrows",

        // Left out of the settings unless it has been set.
        "simpleColumnHeadings",
        {

            // Highlighting is the default, so only turning it off is worth saving.
            name: "highlightHoveredRow",
            transform: (highlightHoveredRow) => highlightHoveredRow === false ? false : undefined
        },

        // Saved once set, as undefined is not the same as true: only undefined turns itself off.
        "autoPreviewEnabled",
        {

            // Null is the unpaged default, so only a set page size is worth saving.
            name: "pageSize",
            transform: (pageSize) => pageSize === null ? undefined : pageSize
        },
        {

            // Null is the default height, so only a set height is worth saving.
            name: "rowHeight",
            transform: (rowHeight) => rowHeight === null ? undefined : rowHeight
        },
        {
            name: "headingRowHeight",
            transform: (headingRowHeight) => headingRowHeight === null ? undefined : headingRowHeight
        },
        {
            name: "totalsRowHeight",
            transform: (totalsRowHeight) => totalsRowHeight === null ? undefined : totalsRowHeight
        },

        // Left out of the settings unless they have been set.
        "showGridlines",
        "showVerticalGridlines",
        "showHorizontalGridlines",
        "showHeadingGridline",
        "gridlineColour",
        "alternateRowBackgrounds",
        "clickedRowBackground",
        "hoveredRowBackground",
        "selectClickedCell",
        "headingFontStyle",
        "cellFontStyle",
        "simpleSearchColumns",
        "simpleFilterColumns",
        "simpleSearchPlaceholder",
        "simpleFilterAlignment",

        // Left out of the settings unless the grid set's bottom edge has been dragged.
        "resizedMaxHeight",

        // Left out of the settings unless the stat bar has been moved or resized (see
        // Ren.StatBarPosition).
        "statBarPosition"
    ],

    applyDefaultLogic: (_visualisation, parameters) => {

        if (parameters.dataTabGroup) {
            parameters.dataTabIndexes = null;
        }
        else if (parameters.includeAllTabs) {

            parameters.dataTabIndexes = "";
        }
        else if (parameters.dataTabIndex && !parameters.dataTabIndexes) {

            parameters.dataTabIndexes = [parameters.dataTabIndex];
        }

        if (parameters.includeAllTabs) parameters.showTabTitles = true;
        if (parameters.dataTabIndexes?.includes(",")) parameters.showTabTitles = true;
    },
    render: (visualisation, tabularDataSet) => {

        tabularDataSet = tabularDataSet ??
            Ren.DataSources.getTabularDataSet(visualisation.dataSourceUri);

        visualisation.instance = Ren.CreateGridSet(tabularDataSet, visualisation);

        if (!visualisation.instance) return;

        const report = Ren.HtmlUtils.create("report")
            ._append(visualisation.instance.element);

        if (visualisation.gridSetWidth) report._style("width", visualisation.gridSetWidth);

        // An empty <report-tabs> element stops the first row of data ending up hidden behind the
        // header row.
        report.prepend(Ren.HtmlUtils.create("report-tabs"));

        visualisation.instance.container = visualisation.element;

        // Not setHTML, which would run any script that a cell's data happens to contain.
        visualisation.instance.container.innerHTML = "";

        visualisation.instance.container.append(
            visualisation.instance.simpleFilterBarElement,
            report
        );

        //visualisation.settingsWindow = Ren.GridStateEditWindow(visualisation);

        Ren.VisualisationSettingsSynchroniser.commitChange(visualisation);
    }
};
