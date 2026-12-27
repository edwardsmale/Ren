/**
 * Factory for a ticked menu item that toggles a single boolean property on a visualisation.
 */
Ren.ContextMenuItems_DataGridVisibilityToggle = (visualisation, propertyName, text, id) => {

    const getMenuItem = () => {

        const toggleVisibility = () => {

            visualisation[propertyName] = !visualisation[propertyName];

            Ren.VisualisationSettingsSynchroniser.commitChange(visualisation);
        };

        return {
            text,
            id,
            ticked: () => !!visualisation[propertyName],
            action: toggleVisibility
        };
    };

    return {
        getMenuItem
    };
};

/**
 * Adds a menu item to toggle the visibility of the data grid filter arrow buttons.  Showing them
 * turns off sorting by clicking the headings, which hides them.
 */
Ren.ContextMenuItems_DataGridColumnHeaderDownArrows = (visualisation) => {

    const areShown = () => Ren.DataGridHeadingSort.areDownArrowsShown(visualisation);

    const toggleVisibility = () => {

        const show = !areShown();

        visualisation.showColumnHeaderDownArrows = show;

        if (show && visualisation.sortByHeadingClick) visualisation.sortByHeadingClick = false;

        Ren.VisualisationSettingsSynchroniser.commitChange(visualisation);
    };

    const getMenuItem = () => ({
        text: "Show filter arrow buttons",
        id: "layout-filter-arrow-buttons",
        ticked: areShown,
        action: toggleVisibility
    });

    return {
        getMenuItem
    };
};

/**
 * Adds a menu item to toggle sorting the data grid by clicking its column headings.
 */
Ren.ContextMenuItems_DataGridSortByHeadingClick = (visualisation) =>
    Ren.ContextMenuItems_DataGridVisibilityToggle(
        visualisation,
        "sortByHeadingClick",
        "Sort by clicking headings",
        "layout-sort-by-heading-click"
    );

