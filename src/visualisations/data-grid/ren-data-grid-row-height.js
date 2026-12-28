/**
 * The height of a grid set's rows, from its rowHeight setting, which its headingRowHeight and
 * totalsRowHeight settings override for the heading rows and the totals row.  The strip of column
 * headings and the row headings' widths stay as they are, whatever the height of the rows.  Rows
 * whose height isn't set are made tall enough for their font size, where that is (see
 * Ren.DataGridFonts).
 */
Ren.DataGridRowHeight = (() => {

    // The least that shows a row's text in full.
    const minRowHeight = Ren.DataGridConstants.defaultRowHeight;
    const maxRowHeight = 200;

    /**
     * Gets a height setting in whole pixels, or the default where it isn't set.  An attribute, such
     * as row-height, arrives as a string.
     */
    const parseHeight = (setting, defaultHeight) => {

        const height = Math.round(parseFloat(setting));

        if (!(height > 0)) return defaultHeight;

        return Ren.NumberUtils.clamp(height, minRowHeight, maxRowHeight);
    };

    /**
     * Gets the height of a grid set's rows, other than any with a height of their own.
     */
    const getRowHeight = (gridSetVisualisation) =>
        parseHeight(
            gridSetVisualisation?.rowHeight,
            Math.max(
                Ren.DataGridConstants.defaultRowHeight,
                Ren.DataGridFonts.getRowHeightToFit(gridSetVisualisation, "cell")
            )
        );

    /**
     * Gets the heights of a grid set's rows, heading rows and totals row.
     */
    const getRowHeights = (gridSetVisualisation) => {

        const rowHeight = getRowHeight(gridSetVisualisation);

        const headingRowHeight = Math.max(
            rowHeight,
            Ren.DataGridFonts.getRowHeightToFit(gridSetVisualisation, "heading")
        );

        return {
            rowHeight,
            headingRowHeight: parseHeight(gridSetVisualisation?.headingRowHeight, headingRowHeight),
            totalsRowHeight: parseHeight(gridSetVisualisation?.totalsRowHeight, rowHeight)
        };
    };

    const areSameHeights = (heights1, heights2) =>
        heights1.rowHeight === heights2.rowHeight &&
        heights1.headingRowHeight === heights2.headingRowHeight &&
        heights1.totalsRowHeight === heights2.totalsRowHeight;

    /**
     * Gets a value indicating whether a grid set's heading or totals row has a height of its own.
     */
    const hasOwnHeights = (gridSetVisualisation) =>
        parseHeight(gridSetVisualisation.headingRowHeight, null) !== null ||
        parseHeight(gridSetVisualisation.totalsRowHeight, null) !== null;

    /**
     * Sets a grid set's three height settings, of which null removes one.
     */
    const setRowHeights = (
        gridSetVisualisation,
        { rowHeight, headingRowHeight, totalsRowHeight }) => {

        Object.assign(gridSetVisualisation, { rowHeight, headingRowHeight, totalsRowHeight });

        Ren.VisualisationSettingsSynchroniser.commitChange(gridSetVisualisation);
    };

    return {
        areSameHeights,
        getRowHeight,
        getRowHeights,
        hasOwnHeights,
        maxRowHeight,
        minRowHeight,
        setRowHeights
    };
})();
