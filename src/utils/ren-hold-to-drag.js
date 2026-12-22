/**
 * Lets things on the page be picked up by holding the mouse button down on them for half a second,
 * then dragged and dropped.  Moving the mouse before then leaves them where they are, and pressing
 * Escape while dragging one puts it back.
 *
 * @param {object} handlers - What is dragged, and how:
 *     getItem: (event), gets what a pointerdown is on, or null if that can't be dragged.
 *     startDrag: (item), called once the item has been held for long enough.
 *     isDragging: Gets a value indicating whether an item is being dragged, as startDrag may
 *         decline to start.
 *     updateDrag: (clientX, clientY), called as the mouse moves.
 *     endDrag: (commit), called with true when the item is dropped, or false to put it back.
 */
Ren.HoldToDrag = (handlers) => {

    const HOLD_DURATION_MS = 500;
    const HOLD_MOVE_TOLERANCE_PX = 5;

    const { getItem, startDrag, isDragging, updateDrag, endDrag } = handlers;

    let pendingHold = null;

    const cancelPendingHold = () => {

        if (!pendingHold) return;

        clearTimeout(pendingHold.timer);
        pendingHold = null;
    };

    const cancel = () => {

        cancelPendingHold();

        if (isDragging()) {
            endDrag(false);
        }
    };

    /**
     * Swallows the click that follows dropping an item, so it isn't also a click on the item.
     */
    const suppressNextClick = () => {

        const suppress = (event) => {

            event.stopPropagation();
            event.preventDefault();
            document.removeEventListener("click", suppress, true);
        };

        document.addEventListener("click", suppress, true);

        // Not every drop produces a click, so do not let the listener linger.
        setTimeout(() => document.removeEventListener("click", suppress, true), 0);
    };

    /**
     * Gets a value indicating whether an item is being dragged, or held to be.
     */
    const isHeldOrDragging = () => !!pendingHold || isDragging();

    document.addEventListener("pointerdown", (event) => {

        if (event.button !== 0 || isDragging()) return;

        const item = getItem(event);

        if (!item) return;

        cancelPendingHold();

        pendingHold = {
            startX: event.clientX,
            startY: event.clientY,
            timer: setTimeout(() => {

                pendingHold = null;
                startDrag(item);
            }, HOLD_DURATION_MS)
        };
    });

    document.addEventListener("pointermove", (event) => {

        if (pendingHold) {

            const movedX = Math.abs(event.clientX - pendingHold.startX);
            const movedY = Math.abs(event.clientY - pendingHold.startY);

            if (movedX > HOLD_MOVE_TOLERANCE_PX || movedY > HOLD_MOVE_TOLERANCE_PX) {
                cancelPendingHold();
            }

            return;
        }

        if (!isDragging()) return;

        event.preventDefault();
        updateDrag(event.clientX, event.clientY);
    });

    document.addEventListener("pointerup", () => {

        cancelPendingHold();

        if (!isDragging()) return;

        endDrag(true);
        suppressNextClick();
    });

    document.addEventListener("pointercancel", cancel);

    document.addEventListener("keydown", (event) => {

        if (event.key !== "Escape" || !isDragging()) return;

        // Used here, so it doesn't also close a popup.
        event.preventDefault();
        endDrag(false);
    });

    // A button released outside the window never reaches the document, so give up on the drag.
    window.addEventListener("blur", cancel);

    return {
        isHeldOrDragging
    };
};
