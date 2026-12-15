/**
 * The "Export data" menu items of a grid, in its grid set.  An ungrouped grid exports its data rows
 * straight away, and a grouped one offers a choice between its data rows and its grouped data
 * (its second-to-last grouping's group rows).
 */
Ren.ExportDataMenuItems = (gridSetGuid, dataGroupingSettings) => {

    const isGrouped = () => dataGroupingSettings.groupings.numGroupings() > 0;

    const exportData = (exportsGroups) => {

        Ren.Messages.Requests.exportData.notify(gridSetGuid, exportsGroups);
    };

    /**
     * Gets the items a grouped grid offers to choose between.
     */
    const getChoiceMenuItems = () => [
        {
            text: "Export data rows",
            id: "export-data-rows",
            action: () => exportData(false)
        },
        {
            text: "Export grouped data",
            id: "export-grouped-data",
            action: () => exportData(true)
        }
    ];

    /**
     * Gets the "Export data" items for the grid's context menu, in the given section: one that
     * exports straight away, shown while the grid is ungrouped, and one opening the choice, shown
     * while it is grouped.
     */
    const getMenuItems = (section) => [
        {
            section,
            text: "Export data",
            id: "export-data",
            visible: () => !isGrouped(),
            action: () => exportData(false)
        },
        {
            section,
            text: "Export data",
            id: "export-data-choice",
            visible: isGrouped,
            submenu: getChoiceMenuItems()
        }
    ];

    /**
     * Exports the data rows of an ungrouped grid, or opens a menu at the given click offering the
     * choice for a grouped one.  The clicked element needs the js-ren-context-menu-button class,
     * so that the click does not close the menu it opens.
     */
    const exportOrOfferChoice = (e) => {

        if (!isGrouped()) {

            exportData(false);
            return;
        }

        Ren.ContextMenuRenderer.open(getChoiceMenuItems(), { x: e.pageX, y: e.pageY }, e.shiftKey);
    };

    return {
        exportOrOfferChoice,
        getMenuItems
    };
};
