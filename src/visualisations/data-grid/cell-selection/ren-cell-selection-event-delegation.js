/**
 * Attaches cell selection's mouse listeners to the datagrid container once, and works out from the
 * element under the pointer which handler each event belongs to.  Attaching them per cell, row
 * heading and column heading instead would mean thousands of listeners on a large grid, plus
 * re-attaching them every time rows are rendered.
 *
 * Row hover highlighting lives here too: delegation is what sees the mouse move between rows, so
 * the highlighted row is tracked here to be cleared when the pointer moves off it or leaves the
 * grid altogether.
 */
Ren.DataGridCellSelection_EventDelegation = (parts, handlers) => {

    const {
        visualisation,
        dataGroupingSettings,
        dataGridGuid,
        gridState,
        cellParser,
        selection
    } = parts;

    const {
        dataGridColumnHeadingOnMouseDown,
        dataGridColumnHeadingOnMouseOver,
        dataGridColumnHeadingOnMouseUp,
        dataGridColumnHeadingRightClick,
        dataGridCellOnMouseDown,
        dataGridCellOnMouseOver,
        dataGridCellOnMouseUp,
        dataGridCellOnRightClick,
        dataGridRowHeadingMouseDown,
        dataGridRowHeadingMouseOver,
        dataGridRowHeadingMouseUp,
        dataGridRowHeadingRightClick,
        onDblClick,
        finalizeDragOnMouseUp
    } = handlers;

    const functionEditorCellPicker = Ren.DataGridCellSelection_FunctionEditorCellPicker(parts);

    const functionEditorPreviewSource =
        Ren.DataGridCellSelection_FunctionEditorPreviewSource(parts);

    const rowHoverStyles = Ren.DataGridCellSelection_RowHoverStyles(
        dataGridGuid,
        gridState,
        visualisation
    );

    // The row that currently has the hover highlight (heading-inclusive index), or -1 for none.
    // Because event delegation drives hovering, we track the highlighted row here so it can be
    // cleared when the mouse leaves the grid or moves off any row.
    let currentHoverRow = -1;

    const setRowHover = (r) => {

        currentHoverRow = r;
        rowHoverStyles.rowHoverMouseOver(r);
    };

    const clearRowHover = () => {

        if (currentHoverRow === -1) return;

        rowHoverStyles.rowHoverMouseLeave(currentHoverRow);
        currentHoverRow = -1;
    };

    /**
     * Resolves the datagrid element an event relates to, and the role it plays. Returns null if the
     * event did not occur on a selectable element.  A header cell (.ren-data-grid__cell.ren-h)
     * doubles as a column heading when the row & column headings strip is hidden (e.g. in popup
     * reports), where the .ren-data-grid__column-heading is display:none.
     */
    const resolveEventActor = (target) => {

        const columnHeading = target.closest(".ren-data-grid__column-heading");
        if (columnHeading) return { role: "column", element: columnHeading };

        const cell = target.closest(".ren-data-grid__cell");

        if (cell) {

            if (cell.classList.contains("ren-h") && !gridState.showRowAndColumnHeadings) {
                return { role: "column", element: cell };
            }

            return { role: "cell", element: cell };
        }

        const rowHeading = target.closest(".ren-data-grid__row-heading");
        if (rowHeading) return { role: "row", element: rowHeading };

        const groupCtrls = target.closest(".ren-data-grid__group-ctrls");
        if (groupCtrls) return { role: "groupCtrls", element: groupCtrls };

        return null;
    };

    // The controls a cell can hold, from a format function's HTML or a cell renderer's element.
    const CONTROL_SELECTOR =
        "a, button, input, label, select, textarea, [contenteditable], .ren-checkbox-cell";

    /**
     * Gets a value indicating whether an element is a control in the grid, or part of one, which
     * has the mouse presses on it to itself.
     */
    const isInControl = (target, container) => {

        const control = target.closest(CONTROL_SELECTOR);

        // Not where the grid is itself inside one, such as a page's contenteditable element.
        return !!control && control !== container && container.contains(control);
    };

    /**
     * Gets a value indicating whether an element is a simple column heading, which sorts the grid
     * when clicked.
     */
    const isSortingHeaderCell = (element) =>
        element.classList.contains("ren-h") && Ren.DataGridSimpleHeadings.isEnabled(visualisation);

    // How far the mouse can move after pressing a header cell that sorts the grid, and for how
    // long the button can be held, before the press selects the column rather than sorting by it.
    const CLICK_TOLERANCE_PX = 4;
    const LONG_PRESS_MS = 500;

    // The { element, event, timeout } of a press on a header cell that sorts the grid, until it
    // selects the column instead.  Otherwise null.
    let headerCellPress = null;

    // Whether a press on a header cell that sorts the grid is selecting columns.
    let isSelectingByHeaderCell = false;

    const cancelHeaderCellPress = () => {

        if (headerCellPress) clearTimeout(headerCellPress.timeout);

        headerCellPress = null;
    };

    /**
     * Selects the column of the header cell that was pressed, as pressing the strip of column
     * headings does, so that dragging from there selects more columns.
     */
    const selectPressedColumn = () => {

        const { element, event } = headerCellPress;

        cancelHeaderCellPress();
        isSelectingByHeaderCell = true;

        selection.isFoundCell(false);
        dataGridColumnHeadingOnMouseDown.call(element, event);
    };

    /**
     * Extends a selection of columns started from a header cell to the column under the mouse,
     * whether or not the mouse is still over the header cells.
     */
    const selectColumnsTo = (actor) => {

        if (actor?.role !== "column" && actor?.role !== "cell") return;

        dataGridColumnHeadingOnMouseOver.call(actor.element);
    };

    /**
     * Attaches a single set of mouse-event listeners to the datagrid container and dispatches each
     * event to the appropriate handler based on the element under the pointer.  This replaces
     * attaching the same handlers to every cell, row heading and column heading individually.
     */
    const setupDelegatedEvents = (container) => {

        if (container.delegatedEventsAttached) return;
        container.delegatedEventsAttached = true;

        Ren.FunctionEditorAutoPreview.registerSource(container, functionEditorPreviewSource);

        container.addEventListener("mousedown", (e) => {

            cancelHeaderCellPress();
            isSelectingByHeaderCell = false;

            if (isInControl(e.target, container)) return;

            const actor = resolveEventActor(e.target);
            if (!actor) return;

            // A cell clicked into a function editor's code is not selected.
            if (actor.role === "cell" &&
                functionEditorCellPicker.pick(e, actor.element, container)) {

                return;
            }

            if (isSortingHeaderCell(actor.element)) {

                if (!e.ctrlKey && !e.shiftKey) {

                    if (e.button !== 0) return; // Left mouse button only.

                    e.preventDefault();

                    headerCellPress = {
                        element: actor.element,
                        event: e,
                        timeout: setTimeout(selectPressedColumn, LONG_PRESS_MS)
                    };

                    return;
                }
            }

            // The user is making a selection of their own, so it is no longer the cell that Find
            // landed on.  Each handler below ends by refreshing the selection styles.
            selection.isFoundCell(false);

            if (actor.role === "column") {
                dataGridColumnHeadingOnMouseDown.call(actor.element, e);
            }
            else if (actor.role === "cell") {

                dataGridCellOnMouseDown.call(actor.element, e);
            }
            else if (actor.role === "row") {

                dataGridRowHeadingMouseDown.call(actor.element, e);
            }
        });

        container.addEventListener("click", (e) => {

            const wasHeaderCellPressed = headerCellPress !== null;

            cancelHeaderCellPress();

            if (!wasHeaderCellPressed || e.ctrlKey || e.shiftKey) return;

            const actor = resolveEventActor(e.target);

            if (!actor || !isSortingHeaderCell(actor.element)) return;

            Ren.DataGridSimpleHeadings.toggleSort(
                dataGroupingSettings,
                cellParser.getColumnIndex(actor.element)
            );
        });

        container.addEventListener("mousemove", (e) => {

            if (!headerCellPress) return;

            const { clientX, clientY } = headerCellPress.event;

            if (Math.abs(e.clientX - clientX) <= CLICK_TOLERANCE_PX &&
                Math.abs(e.clientY - clientY) <= CLICK_TOLERANCE_PX) {

                return;
            }

            selectPressedColumn();

            // The mouse may already be over another column.
            selectColumnsTo(resolveEventActor(e.target));
        });

        container.addEventListener("mouseover", (e) => {

            const actor = resolveEventActor(e.target);

            if (!actor) { clearRowHover(); return; }

            if (isSelectingByHeaderCell) {

                selectColumnsTo(actor);
                clearRowHover();
                return;
            }

            if (actor.role === "column") {

                dataGridColumnHeadingOnMouseOver.call(actor.element, e);
                clearRowHover();
            }
            else if (actor.role === "cell") {

                // Only act if the cell is visible (a hidden column has zero-width cells).
                if (actor.element.offsetWidth) {

                    dataGridCellOnMouseOver(e, actor.element);

                    // The highlight would hide which column's heading is picked out as sorted.
                    if (isSortingHeaderCell(actor.element)) {
                        clearRowHover();
                    }
                    else {

                        setRowHover(cellParser.getRowIndex(actor.element));
                    }
                }
            }
            else if (actor.role === "row") {

                dataGridRowHeadingMouseOver.call(actor.element, e);
                setRowHover(cellParser.getRowIndex(actor.element));
            }
            else if (actor.role === "groupCtrls") {

                setRowHover(cellParser.getRowIndex(actor.element));
            }
        });

        container.addEventListener("mouseup", (e) => {

            // The press is kept for the click event that follows, which sorts the grid.
            if (headerCellPress) {

                clearTimeout(headerCellPress.timeout);
                return;
            }

            if (isSelectingByHeaderCell) {

                isSelectingByHeaderCell = false;
                dataGridColumnHeadingOnMouseUp(e);
                return;
            }

            // Route by the element released over, matching the previous per-element handlers.  If
            // released over a gap (or a group-ctrl, which has no mouseup handler), fall back to
            // finalising by the type of drag in progress so the selection is never left dangling.
            const actor = resolveEventActor(e.target);

            if (actor && actor.role === "column") {
                dataGridColumnHeadingOnMouseUp(e);
            }
            else if (actor && actor.role === "cell") {

                dataGridCellOnMouseUp(e);
            }
            else if (actor && actor.role === "row") {

                dataGridRowHeadingMouseUp(e);
            }
            else {

                finalizeDragOnMouseUp(e);
            }
        });

        // Selects what was right-clicked before the menu's items, which look at the selection, are
        // built.
        Ren.ContextMenuRegistry.prepareForRightClick(container, (e) => {

            const actor = resolveEventActor(e.target);
            if (!actor || isSortingHeaderCell(actor.element)) return;

            if (actor.role === "column") {
                dataGridColumnHeadingRightClick.call(actor.element, e);
            }
            else if (actor.role === "cell") {

                dataGridCellOnRightClick.call(actor.element, e);
            }
            else if (actor.role === "row") {

                dataGridRowHeadingRightClick.call(actor.element, e);
            }
        });

        container.addEventListener("dblclick", (e) => {

            if (isInControl(e.target, container)) return;

            const actor = resolveEventActor(e.target);
            if (!actor) return;

            if (actor.role === "cell") {

                // Header cells have no double-click action.
                if (actor.element.classList.contains("ren-h")) return;

                onDblClick(
                    e,
                    cellParser.getRowIndex(actor.element),
                    cellParser.getColumnIndex(actor.element)
                );
            }
            else if (actor.role === "row") {

                onDblClick(e, cellParser.getRowIndex(actor.element), -1);
            }
        });

        // When the mouse leaves the datagrid mid-drag, finalise the selection (the mouseup would
        // otherwise land outside the grid and be missed), and clear any row hover highlight.
        container.addEventListener("mouseleave", (e) => {

            cancelHeaderCellPress();
            isSelectingByHeaderCell = false;
            finalizeDragOnMouseUp(e);
            clearRowHover();
        });
    };

    return { setupDelegatedEvents };
};
