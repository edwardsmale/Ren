/**
 * Adds a menu item to toggle the strips of row and column headings around the data grid.
 */
Ren.ContextMenuItems_DataGridRowAndColumnHeadings = (visualisation) => {

    const getMenuItem = () => ({
        text: "Show row and column headings",
        id: "layout-row-and-column-headings",
        ticked: () => Ren.DataGridRowAndColumnHeadings.areShown(visualisation),
        action: () => Ren.DataGridRowAndColumnHeadings.toggle(visualisation)
    });

    return {
        getMenuItem
    };
};
