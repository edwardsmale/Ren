/**
 * Answers the Find window's requests, for the data grid that is active.
 */
Ren.DataGridFindRequests = (parts) => {

    const { visualisation, dataGridGuid, dataGridCellSelection, scrollCellIntoView } = parts;

    /**
     * Handles a request while the grid is in the page, answering it where the grid is active.
     */
    const handleWhereActive = (request, answer) => {

        request.handle((...args) => {

            if (visualisation.isDestroyed) return false;
            if (Ren.ActiveDataGrid.isActive(dataGridGuid)) answer(...args);
        });
    };

    handleWhereActive(Ren.Messages.Requests.dataGridFindNext, (
        searchText,
        columnIndexes,
        matchCase,
        matchWholeCell,
        fromTop) => {

        const foundCell = dataGridCellSelection.findNext(
            searchText,
            columnIndexes,
            matchCase,
            matchWholeCell,
            fromTop
        );

        if (foundCell) scrollCellIntoView(foundCell);

        Ren.Messages.Events.dataGridFindCompleted.notify(dataGridGuid, !!foundCell);
    });

    handleWhereActive(Ren.Messages.Requests.dataGridSelectRowsWithText, (
        searchText,
        columnIndexes,
        matchCase,
        matchWholeCell,
        copyRows) => {

        const result = dataGridCellSelection.selectMatchingRows(
            searchText,
            columnIndexes,
            matchCase,
            matchWholeCell
        );

        // Matching rows may not be rendered, so the first is scrolled to, to show what happened.
        if (result.firstCell) scrollCellIntoView(result.firstCell);

        const wasCopied = !!copyRows && result.rowCount > 0;

        if (wasCopied) {

            navigator.clipboard.writeText(dataGridCellSelection.getSelectedCellsTsv());
        }

        Ren.Messages.Events.dataGridSelectRowsCompleted.notify(
            dataGridGuid,
            result.rowCount,
            wasCopied
        );
    });

    handleWhereActive(Ren.Messages.Requests.dataGridFilterRowsWithText, (
        searchText,
        columnIndexes,
        matchCase,
        matchWholeCell) => {

        const rowCount = dataGridCellSelection.filterMatchingRows(
            searchText,
            columnIndexes,
            matchCase,
            matchWholeCell
        );

        Ren.Messages.Events.dataGridFilterRowsCompleted.notify(
            dataGridGuid,
            rowCount
        );
    });

    handleWhereActive(Ren.Messages.Requests.dataGridClearFilterRows, () => {

        dataGridCellSelection.clearFilterRows();

        Ren.Messages.Events.dataGridClearFilterRowsCompleted.notify(dataGridGuid);
    });
};
