/**
 * Keeps track of the row of a data grid that was last clicked, with any mouse button, which its
 * clickedRowBackground setting highlights.  It's kept while the grid is sorted, filtered or
 * scrolled, but a group's row is only the same row until the grid is grouped again.  Selecting more
 * than one cell forgets it, until a row is clicked again.
 */
Ren.DataGridClickedRow = (
    tabularData,
    visualisation,
    dataGroupingSettings,
    dataGridGuid,
    dataGrid,
    areMultipleCellsSelected,
    onChange) => {

    const ROW_SELECTOR =
        ".ren-data-grid__cell, .ren-data-grid__row-heading, .ren-data-grid__group-ctrls";

    const cellParser = Ren.DataGridCellSelection_CellParser(dataGroupingSettings);

    const getGroup = (r) =>
        dataGroupingSettings.groupings.getGroupWithRowIndex(r - tabularData.HeadingCount);

    let clickedR = -1; // Including headings.
    let clickedGroup = null;

    // A row whose click may leave more than one cell selected, until it's known whether it has.
    let pendingR = -1;

    /**
     * Gets a value indicating whether a row is the one last clicked, from its index including
     * headings.
     */
    const isClicked = (r) => r === clickedR && getGroup(r) === clickedGroup;

    const setClicked = (r) => {

        if (isClicked(r)) return;

        clickedR = r;
        clickedGroup = r === -1 ? null : getGroup(r);

        onChange();
    };

    // Captured, as controls in cells can keep their presses to themselves.
    dataGrid.addEventListener("mousedown", (e) => {

        const element = e.target.closest(ROW_SELECTOR);
        const r = element ? cellParser.getRowIndex(element) : null;

        pendingR = -1;

        if (r === null || r < tabularData.HeadingCount) return;

        // A right-click on one of several selected cells keeps them all selected.
        const mayKeepSelection =
            e.ctrlKey || e.shiftKey || (e.button !== 0 && areMultipleCellsSelected());

        if (mayKeepSelection) {
            pendingR = r;
        }
        else {

            setClicked(r);
        }
    }, true);

    Ren.Messages.Events.selectedValuesChanged.handle((changedDataGridGuid) => {

        if (visualisation.isDestroyed) return false;
        if (changedDataGridGuid !== dataGridGuid) return;

        if (areMultipleCellsSelected()) {
            setClicked(-1);
        }
        else if (pendingR !== -1) {

            setClicked(pendingR);
        }

        pendingR = -1;
    });

    /**
     * Follows the clicked row to where a change to the data has put it.
     *
     * @param {function(number): number} getNewR - Gets a row's new index including headings, or -1
     *     where it is gone.
     */
    const moveRow = (getNewR) => {

        if (clickedR === -1) return;

        clickedR = getNewR(clickedR);
        clickedGroup = clickedR === -1 ? null : getGroup(clickedR);
    };

    return {
        isClicked,
        moveRow
    };
};
