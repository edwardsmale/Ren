/**
 * The cell renderers registered through Ren.Extensions.registerCellRenderer, which a column's
 * cellRenderer setting names.  A cell renderer returns an element for a cell to show, so that,
 * unlike a format function's HTML, it can have event listeners of its own.
 */
Ren.DataGridCellRenderers = (() => {

    const renderersByName = new Map();
    const missingNamesLogged = new Set();

    Ren.Extensions.handle("cellRenderer", (registration) => {

        renderersByName.set(registration.name, registration.render);
    });

    /**
     * Gets the named cell renderer, or null, which is logged once, if there is none.
     */
    const getRenderer = (name) => {

        const renderer = renderersByName.get(name);

        if (renderer) return renderer;

        if (!missingNamesLogged.has(name)) {

            missingNamesLogged.add(name);

            Ren.GlobalErrorHandler.logError(
                `[DataGridCellRenderers] No cell renderer is registered as "${name}".`
            );
        }

        return null;
    };

    /**
     * Replaces a cell's formatted value with what its column's renderer returns for it.  The
     * formatted value is left where the renderer returns nothing, or fails.
     *
     * @param {function} renderer - Given the cell, described as registerCellRenderer says.
     */
    const renderCell = (cell, renderer, cellInfo) => {

        try {

            const element = renderer(cellInfo);

            if (element === null || element === undefined) return;

            if (!(element instanceof Node)) {
                throw new TypeError("A cell renderer must return an element, or null.");
            }

            cell.replaceChildren(element);

            // Otherwise the cell would be styled as a null as well.
            cell.classList.remove("ren-data-grid__cell--null");
        }
        catch (e) {

            Ren.GlobalErrorHandler.logError(
                "[DataGridCellRenderers] Error executing cell renderer:",
                e
            );
        }
    };

    return {
        getRenderer,
        renderCell
    };
})();
