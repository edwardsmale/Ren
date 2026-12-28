/**
 * Adds a menu item to toggle whether clicking a cell of the data grid selects it.  It does unless
 * the setting is false, as grids built without the grid set's default options don't have it.
 */
Ren.ContextMenuItems_DataGridSelectClickedCell = (visualisation) => {

    const isSelectingClickedCell = () => visualisation.selectClickedCell !== false;

    const toggleSelectClickedCell = () => {

        visualisation.selectClickedCell = !isSelectingClickedCell();

        Ren.VisualisationSettingsSynchroniser.commitChange(visualisation);
    };

    const getMenuItem = () => ({
        text: "Select clicked cell",
        id: "layout-select-clicked-cell",
        ticked: isSelectingClickedCell,
        action: toggleSelectClickedCell
    });

    return {
        getMenuItem
    };
};
