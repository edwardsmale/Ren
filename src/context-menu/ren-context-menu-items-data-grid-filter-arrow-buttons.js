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
 * turns off simple column headings, which hide them.
 */
Ren.ContextMenuItems_DataGridColumnHeaderDownArrows = (visualisation) => {

    const areShown = () => Ren.DataGridSimpleHeadings.areDownArrowsShown(visualisation);

    const toggleVisibility = () => {

        const show = !areShown();

        visualisation.showColumnHeaderDownArrows = show;

        if (show && visualisation.simpleColumnHeadings) visualisation.simpleColumnHeadings = false;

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
 * Adds a menu item to toggle the data grid's simple column headings.
 */
Ren.ContextMenuItems_DataGridSimpleColumnHeadings = (visualisation) =>
    Ren.ContextMenuItems_DataGridVisibilityToggle(
        visualisation,
        "simpleColumnHeadings",
        "Simple column headings",
        "layout-simple-column-headings"
    );

