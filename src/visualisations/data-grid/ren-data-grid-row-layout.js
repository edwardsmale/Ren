/**
 * Where a datagrid's rows are, and how high.  A row is placed by its rowY: its position in the
 * grid, counting the heading rows from 0.  All are the same height, other than the heading rows and
 * the totals row where they have heights of their own (see Ren.DataGridRowHeight).
 */
Ren.DataGridRowLayout = (() => {

    /**
     * Gets the layout of a datagrid's rows as they now are.
     *
     * @param {object} [heights] - The rows' heights, if not the grid set's present ones.
     */
    const getLayout = (tabularData, visualisation, dataGroupingSettings, heights) => {

        heights = heights ?? Ren.DataGridRowHeight.getRowHeights(visualisation);

        const { rowHeight, headingRowHeight, totalsRowHeight } = heights;
        const headingCount = tabularData.HeadingCount;
        const headingRowsHeight = headingRowHeight * headingCount;

        const totalsRowY = dataGroupingSettings.totalsRowY();
        const hasTotalsRow = totalsRowY >= headingCount;

        /**
         * Gets the distance from the top of the first heading row to the top of a row.
         */
        const getRowTop = (rowY) => {

            if (rowY < headingCount) return headingRowHeight * rowY;

            const top = headingRowsHeight + rowHeight * (rowY - headingCount);

            return hasTotalsRow && rowY > totalsRowY ? top + totalsRowHeight - rowHeight : top;
        };

        const getHeight = (rowY) => {

            if (rowY < headingCount) return headingRowHeight;

            return rowY === totalsRowY ? totalsRowHeight : rowHeight;
        };

        /**
         * Gets the rowY at a distance from the top of the first heading row, with how far down that
         * row it is as a fraction.
         */
        const getRowYAt = (offset) => {

            if (offset < headingRowsHeight) return offset / headingRowHeight;

            const rowY = headingCount + (offset - headingRowsHeight) / rowHeight;

            if (!hasTotalsRow || rowY <= totalsRowY) return rowY;

            const offsetInTotalsRow = offset - getRowTop(totalsRowY);

            return offsetInTotalsRow < totalsRowHeight
                ? totalsRowY + offsetInTotalsRow / totalsRowHeight
                : totalsRowY + 1 + (offsetInTotalsRow - totalsRowHeight) / rowHeight;
        };

        /**
         * Gets the distance from the top of the first heading row to a rowY from getRowYAt.
         */
        const getOffsetAt = (rowY) => {

            const wholeRowY = Math.floor(rowY);

            return getRowTop(wholeRowY) + (rowY - wholeRowY) * getHeight(wholeRowY);
        };

        return {
            heights,
            headingRowsHeight,
            getHeight,
            getOffsetAt,
            getRowTop,
            getRowYAt,
            totalHeight: getRowTop(dataGroupingSettings.getActiveRowCount())
        };
    };

    return {
        getLayout
    };
})();
