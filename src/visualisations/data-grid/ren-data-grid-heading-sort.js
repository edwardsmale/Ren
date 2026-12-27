/**
 * Sorting a data grid by clicking its column headings, which its sortByHeadingClick setting turns
 * on.  The headings are then centred, without down arrow buttons, whose menus are shown by
 * right-clicking the headings instead.
 */
Ren.DataGridHeadingSort = (() => {

    /**
     * Gets a value indicating whether clicking a grid's column headings sorts it.
     */
    const isEnabled = (visualisation) => !!visualisation.sortByHeadingClick;

    /**
     * Gets a value indicating whether a grid's column headings have down arrow buttons, which
     * sorting by clicking the headings takes the place of.
     */
    const areDownArrowsShown = (visualisation) =>
        !!visualisation.showColumnHeaderDownArrows && !isEnabled(visualisation);

    /**
     * Gets the column the whole grid is sorted by, as { columnIndex, isDescending }, or null where
     * there isn't one, including where its groups and data rows are sorted differently.
     */
    const getSort = (dataGroupingSettings) => {

        const { columnIndex, isDescending } = dataGroupingSettings.dataRows.sortOrder;

        if (!(columnIndex >= 0)) return null;

        const entries = dataGroupingSettings.groupings.entries;

        for (let i = 0; i < entries.length; i++) {

            // The outermost grouping has only the totals row, so its sort order shows nowhere.
            if (entries[i].isOutermostGrouping) continue;

            const sortOrder = entries[i].sortOrder;

            if (sortOrder?.columnIndex !== columnIndex) return null;
            if (!!sortOrder.isDescending !== !!isDescending) return null;
        }

        return { columnIndex, isDescending: !!isDescending };
    };

    /**
     * Sorts the grid by a column: ascending, or descending where it is already sorted ascending.
     */
    const toggleSort = (dataGroupingSettings, columnIndex) => {

        const sort = getSort(dataGroupingSettings);
        const isDescending = sort?.columnIndex === columnIndex && !sort.isDescending;

        dataGroupingSettings.sortFilterGroup.sort(columnIndex, -1, isDescending);
    };

    /**
     * Gets the style rules showing which column the grid is sorted by.
     */
    const getStyles = (visualisation, dataGroupingSettings) => {

        const sort = isEnabled(visualisation) ? getSort(dataGroupingSettings) : null;

        if (!sort) return [];

        return [
            `.ren-data-grid__cell.ren-h.ren-r-0.ren-c-${sort.columnIndex} ` +
            ".ren-data-grid__header-cell-value::after " +
            `{ content: ' ${sort.isDescending ? "\\25BE" : "\\25B4"}'; }`
        ];
    };

    return {
        isEnabled,
        areDownArrowsShown,
        getSort,
        toggleSort,
        getStyles
    };
})();
