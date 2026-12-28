/**
 * Gets the menu item that aligns a grid set's simple filters to the left or right of the grid.
 */
Ren.ContextMenuItem_DataGridSimpleFilterAlignment = (visualisation, id) => {

    const areOnLeft = () => Ren.DataGridSimpleFilters.areFiltersOnLeft(visualisation);

    const getAlignmentMenuItem = (text, alignment) => ({
        text,
        id: `${id}-${alignment}`,
        ticked: () => areOnLeft() === (alignment === "left"),
        action: () => {

            visualisation.simpleFilterAlignment = alignment;

            Ren.VisualisationSettingsSynchroniser.commitChange(visualisation);
        }
    });

    return {
        text: "Simple filter alignment",
        id,
        isChoice: true,
        submenu: [
            getAlignmentMenuItem("Left", "left"),
            getAlignmentMenuItem("Right", "right")
        ]
    };
};

/**
 * Functions for getting the menu items that choose the columns a grid set's simple search box
 * searches, and those it has simple filters for (see Ren.DataGridSimpleFilters).
 */
Ren.ContextMenuItems_DataGridSimpleFilters = (
    visualisation,
    tabularData,
    dataGroupingSettings
) => {

    const { DataGridSimpleFilters } = Ren;

    const openColumnsPopup = (title, propertyName, getColumns, className, textBox) => {

        // Auto-columns, such as __Count, are left out.
        const columnNames = tabularData.ColumnModels
            .map(columnModel => ({ column: columnModel.ColumnIdOrHeading }))
            .filter(({ column }) => column && !column.includes("__"));

        const columns = DataGridSimpleFilters.resolveColumns(tabularData, columnNames);
        const point = Ren.LastRightClickPosition;

        const isChosen = (columnIndex) => DataGridSimpleFilters
            .resolveColumns(tabularData, getColumns(visualisation))
            .some(chosen => chosen.columnIndex === columnIndex);

        const toggle = ({ column, columnIndex }) => {

            if (propertyName === "simpleFilterColumns" && isChosen(columnIndex)) {

                DataGridSimpleFilters.removeFilter(
                    visualisation,
                    tabularData,
                    dataGroupingSettings,
                    column
                );

                return;
            }

            visualisation[propertyName] = DataGridSimpleFilters.toggleColumn(
                tabularData,
                getColumns(visualisation),
                column
            );

            Ren.VisualisationSettingsSynchroniser.commitChange(visualisation);
        };

        Ren.CreateCheckboxListPopupWindow({
            title,
            className,
            items: columns.map(column => ({
                label: column.heading,
                isChecked: () => isChosen(column.columnIndex),
                onToggle: () => toggle(column)
            })),
            textBox,
            leftPos: (point?.x ?? 100) + 24,
            topPos: (point?.y ?? 100) + 24,
            refreshOn: [Ren.Messages.Events.visualisationSettingsChanged]
        });
    };

    const getSearchBoxMenuItem = () => ({
        text: "Simple search box...",
        id: "layout-simple-search-box",
        opensWindow: true,
        ticked: () => DataGridSimpleFilters.getSearchColumns(visualisation).length > 0,
        action: () => openColumnsPopup(
            "Columns to Search",
            "simpleSearchColumns",
            DataGridSimpleFilters.getSearchColumns,
            "qa-ren-simple-search-columns",
            DataGridSimpleFilters.getSearchPlaceholderTextBox(visualisation, tabularData)
        )
    });

    const getFiltersMenuItem = () => ({
        text: "Simple filters...",
        id: "layout-simple-filters",
        opensWindow: true,
        ticked: () => DataGridSimpleFilters.getFilterColumns(visualisation).length > 0,
        action: () => openColumnsPopup(
            "Columns to Filter",
            "simpleFilterColumns",
            DataGridSimpleFilters.getFilterColumns,
            "qa-ren-simple-filter-columns"
        )
    });

    const getAlignmentMenuItem = () => Ren.ContextMenuItem_DataGridSimpleFilterAlignment(
        visualisation,
        "layout-simple-filter-alignment"
    );

    return {
        getSearchBoxMenuItem,
        getFiltersMenuItem,
        getAlignmentMenuItem
    };
};
