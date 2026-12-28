/**
 * Gets the menu items for the alignment and padding of a grid's cells and column headings, and the
 * headings' colours (see Ren.DataGridAlignment).  Where the clicked cell or heading is part of the
 * selection, they apply to all the selected columns.
 */
Ren.ContextMenuItems_Alignment = (
    tabularData,
    visualisation,
    dataGroupingSettings,
    gridState,
    dataGridCellSelection) => {

    /**
     * Gets the selected columns, or only the clicked one where it isn't selected.
     */
    const getColumnIndexes = (columnIndex) => {

        const columnIndexes = dataGridCellSelection.getSelectedColumnIndexes()
            .filter(selectedIndex => gridState.isColumnVisible(selectedIndex));

        return columnIndexes.includes(columnIndex) ? columnIndexes : [columnIndex];
    };

    const getRowLevelKey = (rowIndex) => Ren.DataGridAlignment.getLevelKey(
        tabularData.isDataRow(rowIndex)
            ? null
            : dataGroupingSettings.groupings.getGroupingWithRowIndex(rowIndex)
    );

    /**
     * Gets the levels of the selected rows, or only the clicked row's where it isn't selected.  A
     * null row index is a column heading's, which is for every level.
     */
    const getLevelKeys = (columnIndex, rowIndex) => {

        if (rowIndex === null) return Ren.DataGridAlignment.getLevelKeys(dataGroupingSettings);

        const clickedLevelKey = getRowLevelKey(rowIndex);

        if (!dataGridCellSelection.getSelectedColumnIndexes().includes(columnIndex)) {
            return [clickedLevelKey];
        }

        const rowIndexes = dataGridCellSelection.getSelectedRowIndexesInDisplayOrder();

        if (!rowIndexes.includes(rowIndex)) return [clickedLevelKey];

        const levelKeys = new Set([clickedLevelKey]);
        const { groupings } = dataGroupingSettings;

        for (let i = 0; i < rowIndexes.length; i++) {

            if (tabularData.isDataRow(rowIndexes[i])) {
                levelKeys.add(Ren.DataGridAlignment.DATA_ROWS_LEVEL);
            }
            else if (groupings.getGroupingWithRowIndex(rowIndexes[i])) {

                levelKeys.add(getRowLevelKey(rowIndexes[i]));
            }
        }

        return Array.from(levelKeys);
    };

    const openCellAlignment = (columnIndex, rowIndex) => {

        const targets = [];
        const levelKeys = getLevelKeys(columnIndex, rowIndex);

        getColumnIndexes(columnIndex).forEach(targetColumnIndex => {

            for (let i = 0; i < levelKeys.length; i++) {
                targets.push({ levelKey: levelKeys[i], columnIndex: targetColumnIndex });
            }
        });

        const shownLevelKey = rowIndex === null ? levelKeys[0] : getRowLevelKey(rowIndex);

        Ren.CreateAlignmentPopupWindow({
            title: rowIndex === null ? "Column Cell Alignment" : "Cell Alignment",
            getAlignment: () => Ren.DataGridAlignment.getCellAlignment(
                tabularData,
                visualisation,
                dataGroupingSettings,
                shownLevelKey,
                columnIndex
            ),
            setAlignment: (alignment) => Ren.DataGridAlignment.setCellAlignment(
                tabularData,
                dataGroupingSettings,
                targets,
                alignment
            ),
            point: Ren.LastRightClickPosition
        });
    };

    const openHeadingAlignment = (columnIndex) => {

        const columnIndexes = getColumnIndexes(columnIndex);

        Ren.CreateAlignmentPopupWindow({
            title: "Heading Settings",
            hasTextStyle: true,
            getAlignment: () => Ren.DataGridAlignment.getHeadingStyle(
                tabularData,
                visualisation,
                dataGroupingSettings,
                gridState,
                columnIndex
            ),
            setAlignment: (alignment) =>
                gridState.setHeadingStyle(columnIndexes, alignment),
            point: Ren.LastRightClickPosition
        });
    };

    /**
     * Gets the menu item for the cells of a row's level, or of every level - the data rows and each
     * grouping - for a null row index.
     */
    const getCellMenuItem = (columnIndex, rowIndex) => ({
        section: "Functions",
        text: rowIndex === null ? "Column cell alignment..." : "Cell alignment...",
        id: "cell-alignment",
        action: () => openCellAlignment(columnIndex, rowIndex)
    });

    const getHeadingMenuItem = (columnIndex) => ({
        section: "Functions",
        text: "Heading settings...",
        id: "heading-alignment",
        action: () => openHeadingAlignment(columnIndex)
    });

    return {
        getCellMenuItem,
        getHeadingMenuItem
    };
};
