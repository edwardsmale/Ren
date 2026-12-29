/**
 * The cell renderers registered through Ren.Extensions.registerCellRenderer, which a column's
 * cellRenderer setting names.
 */
Ren.DataGridCellRenderers = (() => {

    const { getRenderer, renderElement } = Ren.ElementRenderers("cellRenderer", "cell renderer");

    /**
     * Replaces a cell's formatted value with what its column's renderer returns for it.  The
     * formatted value is left where the renderer returns nothing, or fails.
     *
     * @param {function} renderer - Given the cell, described as registerCellRenderer says.
     */
    const renderCell = (cell, renderer, cellInfo) => {

        const element = renderElement(renderer, cellInfo);

        if (element === null) return;

        cell.replaceChildren(element);
        cell.hasRendererElement = true;

        // Otherwise the cell would be styled as a null as well.
        cell.classList.remove("ren-data-grid__cell--null");
    };

    return {
        getRenderer,
        renderCell
    };
})();
