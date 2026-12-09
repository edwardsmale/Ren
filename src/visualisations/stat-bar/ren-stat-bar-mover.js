/**
 * Lets the reader move a data grid's stat bar, by holding the mouse down on it until the cursor
 * becomes a grabbing hand and then dragging it, and resize it, by dragging either of its ends.
 * Where it was put is saved with the grid set's settings (see Ren.StatBarPosition) until the
 * position is reset.
 */
Ren.StatBarMover = (statBarVisualisation, gridSetVisualisation, container) => {

    // How long the mouse is held still on the bar before it can be dragged, so that a click, or
    // dragging across the bar's text to select it, does not move it.
    const HOLD_MS = 250;

    // How far the mouse can wander while being held still.
    const HOLD_TOLERANCE_PX = 3;

    const isMoved = () => !!Ren.StatBarPosition.get(gridSetVisualisation);

    const resetPosition = () => {

        if (!gridSetVisualisation.statBarPosition) return;

        delete gridSetVisualisation.statBarPosition;

        commitPosition();
    };

    const commitPosition = () => {

        // The stat bar's own visualisation, for it to be placed again, and the grid set's, as the
        // position is one of its saved settings.
        Ren.Messages.Events.visualisationSettingsChanged.notify(statBarVisualisation);
        Ren.Messages.Events.visualisationSettingsChanged.notify(gridSetVisualisation);
    };

    // The editor page places the stat bar itself.
    if (Ren.UrlContext.onEditorPage()) {

        return {
            isMoved,
            resetPosition
        };
    }

    /**
     * Gets where the bar is shown, as a position relative to the element it is placed in, with
     * the width it is shown at.
     */
    const getShownPosition = () => {

        const offsetParent = statBarVisualisation.element.offsetParent;
        const parentRect = offsetParent.getBoundingClientRect();
        const rect = container.getBoundingClientRect();

        return {
            left: Math.round(rect.left - parentRect.left - offsetParent.clientLeft),
            top: Math.round(rect.top - parentRect.top - offsetParent.clientTop),
            width: Math.round(rect.width)
        };
    };

    /**
     * Shows the bar at the given position, without saving it.
     */
    const show = (position) => {

        const element = statBarVisualisation.element;

        Ren.StatBarPosition.apply(element, position);

        element.style.left = position.left + "px";
        element.style.top = position.top + "px";
        element.style.right = "";
        element.style.bottom = "";
    };

    /**
     * Gets the narrowest the bar can be, which is as wide as its values.
     */
    const getValuesWidth = () => {

        const style = statBarVisualisation.element.style;
        const width = style.getPropertyValue(Ren.StatBarPosition.WIDTH_PROPERTY_NAME);

        // The bar is never narrower than its values, so as narrow as it can be made it is as
        // wide as them.
        style.setProperty(Ren.StatBarPosition.WIDTH_PROPERTY_NAME, "0px");

        const valuesWidth = container.offsetWidth;

        style.setProperty(Ren.StatBarPosition.WIDTH_PROPERTY_NAME, width);

        return valuesWidth;
    };

    const clamp = (value, min, max) => Math.max(min, Math.min(value, max));

    /**
     * Drags the bar from where the mouse is at the given page co-ordinates, showing the cursor
     * given.  getPosition is given where the bar was shown as the drag started, the distance the
     * mouse has moved, and the size of the element the bar is placed in, and returns the bar's
     * position.  The last position is saved once the mouse is released.
     */
    const drag = (startX, startY, cursor, getPosition) => {

        const bodyStyle = document.body.style;
        const previousUserSelect = bodyStyle.userSelect;
        const previousCursor = bodyStyle.cursor;

        bodyStyle.userSelect = "none";
        bodyStyle.cursor = cursor;

        window.getSelection()?.removeAllRanges();

        const offsetParent = statBarVisualisation.element.offsetParent;

        const bounds = {
            width: offsetParent.clientWidth,
            height: offsetParent.clientHeight
        };

        const start = getShownPosition();

        // Shown from where it is placed by its position from here on, in case it was in its
        // default place.
        let position = {
            left: start.left,
            top: start.top,
            width: gridSetVisualisation.statBarPosition?.width
        };

        show(position);

        const mouseMoveHandler = (moveEvent) => {

            moveEvent.preventDefault();

            position = getPosition(start, moveEvent.pageX - startX, moveEvent.pageY - startY, bounds);

            show(position);
        };

        const endDrag = () => {

            document.removeEventListener("mousemove", mouseMoveHandler);
            document.removeEventListener("mouseup", endDrag);
            document.removeEventListener("mouseleave", endDrag);

            bodyStyle.userSelect = previousUserSelect;
            bodyStyle.cursor = previousCursor;

            gridSetVisualisation.statBarPosition = position;

            commitPosition();
        };

        document.addEventListener("mousemove", mouseMoveHandler);
        document.addEventListener("mouseup", endDrag);
        document.addEventListener("mouseleave", endDrag);
    };

    /**
     * Moves the bar by the distance the mouse has moved, keeping it within the element it is
     * placed in.
     */
    const getMovedPosition = (start, dx, dy, bounds) => ({
        left: clamp(start.left + dx, 0, bounds.width - start.width),
        top: clamp(start.top + dy, 0, bounds.height - container.offsetHeight),
        width: gridSetVisualisation.statBarPosition?.width
    });

    container.addEventListener("mousedown", (downEvent) => {

        if (downEvent.button !== 0) return;

        const startX = downEvent.pageX;
        const startY = downEvent.pageY;

        const stopWaiting = () => {

            clearTimeout(holdTimeout);

            document.removeEventListener("mousemove", mouseMoveHandler);
            document.removeEventListener("mouseup", stopWaiting);
        };

        const mouseMoveHandler = (moveEvent) => {

            if (Math.abs(moveEvent.pageX - startX) > HOLD_TOLERANCE_PX ||
                Math.abs(moveEvent.pageY - startY) > HOLD_TOLERANCE_PX) {

                stopWaiting();
            }
        };

        const holdTimeout = setTimeout(() => {

            stopWaiting();

            drag(startX, startY, "grabbing", getMovedPosition);
        }, HOLD_MS);

        document.addEventListener("mousemove", mouseMoveHandler);
        document.addEventListener("mouseup", stopWaiting);
    });

    /**
     * Adds an invisible handle to the given end of the bar ("left" or "right"), which resizes the
     * bar as it is dragged.  The bar is kept at least as wide as its values, and within the
     * element it is placed in.
     */
    const addResizeHandle = (end) => {

        const handle = Ren.HtmlUtils.create("div")
            ._addClass("ren-stat-bar__resize-handle")
            ._addClass("ren-stat-bar__resize-handle--" + end);

        container.appendChild(handle);

        handle.addEventListener("mousedown", (downEvent) => {

            if (downEvent.button !== 0) return;

            // Not the start of a hold to move the bar.
            downEvent.stopPropagation();
            downEvent.preventDefault();

            const minWidth = getValuesWidth();

            drag(downEvent.pageX, downEvent.pageY, "ew-resize", (start, dx, _dy, bounds) => {

                if (end === "right") {

                    return {
                        left: start.left,
                        top: start.top,
                        width: clamp(start.width + dx, minWidth, bounds.width - start.left)
                    };
                }

                const right = start.left + start.width;
                const left = clamp(start.left + dx, 0, right - minWidth);

                return {
                    left,
                    top: start.top,
                    width: right - left
                };
            });
        });
    };

    addResizeHandle("left");
    addResizeHandle("right");

    return {
        isMoved,
        resetPosition
    };
};
