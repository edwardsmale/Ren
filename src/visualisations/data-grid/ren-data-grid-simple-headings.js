/**
 * A data grid's simple column headings, which its simpleColumnHeadings setting turns on.  They are
 * plain text over a line, and clicking one sorts the grid by its column.  They have no down arrow
 * buttons, whose menus are shown by right-clicking the headings instead.
 */
Ren.DataGridSimpleHeadings = (() => {

    /**
     * Gets a value indicating whether a grid has simple column headings.
     */
    const isEnabled = (visualisation) => !!visualisation.simpleColumnHeadings;

    /**
     * Gets a value indicating whether a grid's column headings have down arrow buttons, which
     * simple ones don't.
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
     * Gets the style rules for how simple headings look.  They must come after the last column's
     * border, which they override.
     */
    const getStyles = (visualisation) => {

        if (!isEnabled(visualisation)) return [];

        const { cssValue } = Ren.Theme;

        const background = cssValue(
            "data-grid-heading-row-background",
            cssValue("data-grid-background", "white")
        );

        const colour = cssValue(
            "data-grid-heading-row-colour",
            cssValue("data-grid-text-colour", "#5B6378")
        );

        const borderColour = cssValue("data-grid-heading-row-border-colour", "#E3E6EE");

        return [

            // Outranked by the selection's rules, so that a selected column's heading shows it.
            ".ren-data-grid__cell:where(.ren-h) { " +
            `background-color: ${background}; ` +
            `border-color: transparent transparent ${borderColour}; }`,

            ".ren-data-grid__cell.ren-h.ren-h { " +
            `font-weight: ${cssValue("data-grid-heading-row-font-weight", "normal")}; ` +
            `color: ${colour}; }`
        ];
    };

    /**
     * Gets the font weight of the heading of the column the grid is sorted by, which is at least as
     * heavy as the others.
     */
    const getSortedWeight = (visualisation) =>
        Math.max(600, Ren.DataGridFonts.getShownWeight(visualisation, "heading") || 0);

    /**
     * Gets the style rules picking out the heading of the column the grid is sorted by.
     */
    const getSortStyles = (visualisation, dataGroupingSettings) => {

        const sort = isEnabled(visualisation) ? getSort(dataGroupingSettings) : null;

        if (!sort) return [];

        const selector = `.ren-data-grid__cell.ren-h.ren-r-0.ren-c-${sort.columnIndex}`;

        const weight = getSortedWeight(visualisation);

        return [
            `${selector} { font-weight: ${weight}; ` +
            `color: ${Ren.Theme.cssValue("data-grid-sorted-heading-colour", "#1D3FA8")}; }`,

            `${selector} ` +
            ".ren-data-grid__header-cell-value::after " +
            `{ content: ' ${sort.isDescending ? "\\25BE" : "\\25B4"}'; }`
        ];
    };

    /**
     * Gets how far down to move the quick links, in pixels, which otherwise sit on top of the
     * heading row.  Simple headings have no box, so the space above their text looks like a gap.
     */
    const getQuickLinksOffset = (visualisation) => {

        // The strip of column headings is between them.
        if (!isEnabled(visualisation) || visualisation.showRowAndColumnHeadings) return 0;

        const { headingRowHeight } = Ren.DataGridRowHeight.getRowHeights(visualisation);

        const textRowHeight = Math.max(
            Ren.DataGridConstants.defaultRowHeight,
            Ren.DataGridFonts.getRowHeightToFit(visualisation, "heading")
        );

        return 3 + Math.max(0, Math.floor((headingRowHeight - textRowHeight) / 2));
    };

    return {
        isEnabled,
        getQuickLinksOffset,
        areDownArrowsShown,
        getSort,
        toggleSort,
        getStyles,
        getSortedWeight,
        getSortStyles
    };
})();
