/**
 * Redraws a data grid's rendered cells without touching what hasn't changed, which keeps the focus
 * and any text that is selected.  A cell is drawn in a draft, a copy that isn't in the page, and
 * then made the same as it.
 */
Ren.DataGridCellDrafts = (() => {

    /**
     * Creates an empty copy of a rendered cell to draw it in, which shares its menu.
     */
    const createDraft = (cell) => {

        const draft = cell.cloneNode(false);

        draft.dataRowMenuState = cell.dataRowMenuState;
        draft.groupRowMenuState = cell.groupRowMenuState;
        draft.cellStyleClassName = cell.cellStyleClassName;

        return draft;
    };

    /**
     * Gets a value indicating whether two elements have the same content.  What is drawn on a
     * canvas can't be compared, so one is never the same as another.
     */
    const hasSameContent = (element, otherElement) => {

        const nodes = element.childNodes;
        const otherNodes = otherElement.childNodes;

        if (nodes.length !== otherNodes.length) return false;

        for (let i = 0; i < nodes.length; i++) {
            if (!nodes[i].isEqualNode(otherNodes[i])) return false;
        }

        return !otherElement.firstElementChild || !otherElement.querySelector("canvas");
    };

    /**
     * Makes a rendered cell the same as its draft, leaving alone whatever already is.
     */
    const applyDraft = (cell, draft) => {

        cell.cellStyleClassName = draft.cellStyleClassName;

        Array.from(cell.attributes).forEach(({ name }) => {

            if (!draft.hasAttribute(name)) cell.removeAttribute(name);
        });

        Array.from(draft.attributes).forEach(({ name, value }) => {

            if (cell.getAttribute(name) !== value) cell.setAttribute(name, value);
        });

        if (hasSameContent(cell, draft)) return;

        // Changing the text alone keeps any of it that is selected.
        const isTextOnly = (element) =>
            element.childNodes.length === 1 && element.firstChild.nodeType === Node.TEXT_NODE;

        if (isTextOnly(cell) && isTextOnly(draft)) {
            cell.firstChild.data = draft.firstChild.data;
        }
        else {

            cell.textContent = "";

            while (draft.firstChild) {
                cell.appendChild(draft.firstChild);
            }
        }
    };

    return {
        applyDraft,
        createDraft
    };
})();
