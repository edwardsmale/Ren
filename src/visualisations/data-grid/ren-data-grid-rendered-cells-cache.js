/**
 * Caches cells that have been rendered in a datagrid.  Firstly, this means that if there are
 * value or formatting changes, we can just update the cells rather than removing and re-rendering
 * them; secondly, it allows us to avoid re-rendering cells that have already been rendered, since
 * this causes problems.
 */
Ren.DataGridRenderedCellsCache = (tabularData) => {

    // Preallocate outer array for rows
    const renderedCells = new Array(tabularData.ActualRowCount);

    const get = (rowIndexIncHeadings, columnIndex) => {

        const row = renderedCells[rowIndexIncHeadings];
        return row ? row[columnIndex] : undefined;
    };

    const add = (rowIndexIncHeadings, columnIndex, cell) => {

        let row = renderedCells[rowIndexIncHeadings];

        if (!row) {

            row = [];
            renderedCells[rowIndexIncHeadings] = row;
        }
        row[columnIndex] = cell;
    };

    /**
     * Removes a row's cells from the DOM and forgets them, so that they are rendered afresh if the
     * row comes back into view.
     */
    const removeRow = (rowIndexIncHeadings) => {

        const row = renderedCells[rowIndexIncHeadings];
        if (!row) return;

        for (let c = 0; c < row.length; c++) row[c]?.remove();

        renderedCells[rowIndexIncHeadings] = undefined;
    };

    /**
     * Removes a cell from the DOM and forgets it, so that it is rendered afresh.
     */
    const removeCell = (rowIndexIncHeadings, columnIndex) => {

        const row = renderedCells[rowIndexIncHeadings];
        if (!row || !row[columnIndex]) return;

        row[columnIndex].remove();
        row[columnIndex] = undefined;
    };

    /**
     * Gives rendered rows new indexes, along with their cells.
     *
     * @param {Map<number, number>} newIndexes - Each row's new index, by its old one, all
     *     including headings.
     */
    const moveRows = (newIndexes) => {

        const movedRows = [];

        newIndexes.forEach((newIndex, oldIndex) => {

            movedRows.push({ newIndex, row: renderedCells[oldIndex] });
            renderedCells[oldIndex] = undefined;
        });

        for (let i = 0; i < movedRows.length; i++) {
            renderedCells[movedRows[i].newIndex] = movedRows[i].row;
        }
    };

    const forEachCellInRow = (rowIndexIncHeadings, callback) => {

        renderedCells[rowIndexIncHeadings]?.forEach(cell => { if (cell) callback(cell); });
    };

    const removeGroupRows = () => {

        if (renderedCells.length > tabularData.ActualRowCount) {
            renderedCells.length = tabularData.ActualRowCount;
        }
    };

    return {
        get,
        add,
        forEachCellInRow,
        moveRows,
        removeRow,
        removeCell,
        removeGroupRows
    };
};
