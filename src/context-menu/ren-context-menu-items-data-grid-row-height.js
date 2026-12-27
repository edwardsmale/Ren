/**
 * Function for getting the menu item for changing the heights of a grid set's rows.
 */
Ren.ContextMenuItems_DataGridRowHeight = (gridSetVisualisation) => {

    const getMenuItem = () => {

        return {
            text: "Row heights...",
            id: "layout-row-heights",
            action: () => Ren.CreateRowHeightsPopupWindow(
                gridSetVisualisation,
                Ren.LastRightClickPosition
            )
        };
    };

    return {
        getMenuItem
    };
};
