/**
 * Functions for getting the menu items for changing a grid set's gridlines, the backgrounds its
 * rows alternate between, and that of the row last clicked.
 */
Ren.ContextMenuItems_DataGridRowColours = (visualisation) => {

    const { DataGridRowColours } = Ren;

    const getGridlinesCheckbox = (label, qaClassName, propertyName, isChecked) => ({
        label,
        qaClassName,
        isChecked: () => isChecked(visualisation),
        onChange: (isNowChecked) =>
            DataGridRowColours.setSettings(visualisation, { [propertyName]: isNowChecked })
    });

    const gridlinesCheckboxes = [
        getGridlinesCheckbox(
            "Vertical gridlines",
            "qa-ren-gridlines-vertical",
            "showVerticalGridlines",
            DataGridRowColours.areVerticalGridlinesShown
        ),
        getGridlinesCheckbox(
            "Horizontal gridlines",
            "qa-ren-gridlines-horizontal",
            "showHorizontalGridlines",
            DataGridRowColours.areHorizontalGridlinesShown
        ),
        getGridlinesCheckbox(
            "Line under column headings",
            "qa-ren-gridlines-heading",
            "showHeadingGridline",
            DataGridRowColours.isHeadingGridlineShown
        )
    ];

    const openGridlinesPopup = () => Ren.CreateGridColoursPopupWindow({
        title: "Gridlines",
        checkboxes: gridlinesCheckboxes,
        colours: [
            {
                label: "Colour",
                placeholder: "Default",
                pickerTitle: "Gridline colour",
                initialPickerColour: "#E8E8E8",
                hasClearButton: true,
                qaClassName: "qa-ren-gridline-colour",
                getColour: () => DataGridRowColours.getGridlineColour(visualisation),
                onChange: (colour) =>
                    DataGridRowColours.setSettings(visualisation, { gridlineColour: colour })
            }
        ],
        reset: () => DataGridRowColours.setSettings(visualisation, {
            showVerticalGridlines: true,
            showHorizontalGridlines: true,
            showHeadingGridline: null,
            gridlineColour: null
        }),
        point: Ren.LastRightClickPosition
    });

    const getBackgroundOptions = (name, label) => ({
        label,
        placeholder: "None",
        pickerTitle: label + " background",
        initialPickerColour: "#F4F4F4",
        hasClearButton: true,
        qaClassName: "qa-ren-alternate-row-" + name,
        getColour: () => DataGridRowColours.getAlternateBackgrounds(visualisation)[name],
        onChange: (colour) =>
            DataGridRowColours.setAlternateBackgrounds(visualisation, { [name]: colour })
    });

    const openAlternateBackgroundsPopup = () => Ren.CreateGridColoursPopupWindow({
        title: "Alternate Row Backgrounds",
        colours: [
            getBackgroundOptions("first", "First row"),
            getBackgroundOptions("second", "Second row")
        ],
        reset: () => DataGridRowColours.setAlternateBackgrounds(
            visualisation,
            { first: null, second: null }
        ),
        point: Ren.LastRightClickPosition
    });

    const openClickedRowPopup = () => Ren.CreateGridColoursPopupWindow({
        title: "Highlight Clicked Row",
        colours: [
            {
                label: "Background",
                placeholder: "None",
                pickerTitle: "Clicked row background",
                initialPickerColour: "#FFF2CC",
                hasClearButton: true,
                qaClassName: "qa-ren-clicked-row",
                getColour: () => DataGridRowColours.getClickedRowBackground(visualisation),
                onChange: (colour) =>
                    DataGridRowColours.setSettings(visualisation, { clickedRowBackground: colour })
            }
        ],
        reset: () =>
            DataGridRowColours.setSettings(visualisation, { clickedRowBackground: null }),
        point: Ren.LastRightClickPosition
    });

    const getGridlinesMenuItem = () => ({
        text: "Gridlines...",
        id: "layout-gridlines",
        opensWindow: true,
        ticked: () => gridlinesCheckboxes.some(checkbox => checkbox.isChecked()),
        action: openGridlinesPopup
    });

    const getAlternateBackgroundsMenuItem = () => ({
        text: "Alternate row backgrounds...",
        id: "layout-alternate-row-backgrounds",
        opensWindow: true,
        ticked: () => {

            const { first, second } = DataGridRowColours.getAlternateBackgrounds(visualisation);

            return !!(first || second);
        },
        action: openAlternateBackgroundsPopup
    });

    const getHighlightClickedRowMenuItem = () => ({
        text: "Clicked row...",
        id: "layout-highlight-clicked-row",
        opensWindow: true,
        ticked: () => !!DataGridRowColours.getClickedRowBackground(visualisation),
        action: openClickedRowPopup
    });

    return {
        getGridlinesMenuItem,
        getAlternateBackgroundsMenuItem,
        getHighlightClickedRowMenuItem
    };
};
