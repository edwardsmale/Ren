/**
 * Global next z-index for popup windows, which popup window has focus, and the order they were
 * opened in.
 */
Ren.PopupWindowOrder = (() => {

    // Floating popups ("above the page") occupy an incrementing band starting here.
    const FLOATING_BASE_Z_INDEX = 5555555;

    // Popped-in popups ("on the page") occupy a lower band so they can never obscure a floating
    // popup.  This lets a floating window (e.g. the Load/Save report settings window) stay in front
    // of on-page modules that get recreated beneath it (e.g. filter modules rebuilt when settings
    // load).  Stat bars sit between the two bands (see ren-stat-bar.scss), as do the report's
    // controls, at the floating band's base (see ren-report-header-module.scss).
    const PAGE_LAYER_BASE_Z_INDEX = 5000000;

    let nextZIndex = FLOATING_BASE_Z_INDEX;
    let nextPageLayerZIndex = PAGE_LAYER_BASE_Z_INDEX;

    // Drag-layer offset: large enough to exceed any normally-stacked popup but well within safe
    // integer range.  A dragged popup is raised here for the duration of the drag so it stays in
    // front of every other popup regardless of the order in which they were last clicked.
    const DRAG_LAYER_OFFSET = 999999999;

    const isPoppedIn = (_window) =>
        _window.classList.contains("ren-report-popup-window--popped-in");

    // Places a popped-in ("on the page") window at the front of the lower page-layer band, beneath
    // the report's controls and every floating popup.
    const sendToPageLayer = (_window) => {

        nextPageLayerZIndex++;

        // Never let the page layer climb to the report's controls or into the floating band.
        if (nextPageLayerZIndex >= FLOATING_BASE_Z_INDEX) {

            nextPageLayerZIndex = PAGE_LAYER_BASE_Z_INDEX + 1;
        }

        _window.style.zIndex = nextPageLayerZIndex;
    };

    const bringToFrontOfFloatingLayer = (_window) => {

        const currentZIndex = window.getComputedStyle(_window).zIndex;

        if (currentZIndex < nextZIndex) {

            nextZIndex++;
            _window.style.zIndex = nextZIndex;
        }
    };

    // Brings the window to the front of its own band, followed by any windows that must stay in
    // front of it, which are put in the same band as it even if they are popped in and it isn't.
    const bringToFront = (_window, windowsInFront = []) => {

        const bringToFrontOfLayer = isPoppedIn(_window)
            ? sendToPageLayer
            : bringToFrontOfFloatingLayer;

        [_window, ...windowsInFront].forEach(bringToFrontOfLayer);
    };

    // Raises the window, and any that must stay in front of it, to a temporary drag layer above all
    // normal popup z-indexes.  A popped-in window stays in the page layer, behind the report's
    // controls.  Call endDrag when the drag ends to settle the windows back into the normal
    // stacking order.
    const raiseToDragLayer = (_window, windowsInFront = []) => {

        if (isPoppedIn(_window)) {

            bringToFront(_window, windowsInFront);
            return;
        }

        [_window, ...windowsInFront].forEach(raisedWindow => {

            nextZIndex++;
            raisedWindow.style.zIndex = nextZIndex + DRAG_LAYER_OFFSET;
        });
    };

    // Returns the windows from the drag layer to the top of the normal stacking order.
    const endDrag = (_window, windowsInFront = []) => {

        if (isPoppedIn(_window)) {

            bringToFront(_window, windowsInFront);
            return;
        }

        [_window, ...windowsInFront].forEach(raisedWindow => {

            nextZIndex++;
            raisedWindow.style.zIndex = nextZIndex;
        });
    };

    const FOCUSED_CLASS_NAME = "ren-report-popup-window--focused";

    let focusedWindow = null;

    // Gives the window the focused styling, taking it from the previously focused window.  Passing
    // null leaves no window focused.
    const focus = (_window) => {

        if (_window === focusedWindow) {
            return;
        }

        if (focusedWindow) {
            focusedWindow.classList.remove(FOCUSED_CLASS_NAME);
        }

        focusedWindow = _window;

        if (_window) {
            _window.classList.add(FOCUSED_CLASS_NAME);
        }
    };

    // Called as a window closes, so that the closed window's DOM tree isn't kept alive here.
    const releaseFocus = (_window) => {

        if (_window === focusedWindow) {
            focusedWindow = null;
        }
    };

    // The innermost popup is focused, so a tab-relative popup takes it from its outer popup.
    const focusWindowContainingEventTarget = (e) => {

        const _window = e.target instanceof Element
            ? e.target.closest(".ren-report-popup-window")
            : null;

        focus(_window);
    };

    let openedCount = 0;

    // Kept on the popup rather than in a list here, which would keep closed windows alive.
    const markOpened = (popup) => {

        openedCount++;
        popup.openedOrder = openedCount;
    };

    /**
     * Gets a value indicating whether Escape can close the window.  One popped in is part of the
     * page, and one in a tab not showing can't be seen to close.
     */
    const isClosableByEscape = (_window) => {

        const popup = _window.popup;

        return !!popup && popup.closesOnEscape() && !popup.isPoppedIn &&
            _window.getClientRects().length > 0 &&
            window.getComputedStyle(_window).visibility !== "hidden";
    };

    /**
     * Closes the popup window opened last, of those Escape can close.
     */
    const closeLastOpened = () => {

        let lastOpened = null;

        document.querySelectorAll(".ren-report-popup-window").forEach(_window => {

            if (!isClosableByEscape(_window)) return;

            if (!lastOpened || _window.popup.openedOrder > lastOpened.openedOrder) {
                lastOpened = _window.popup;
            }
        });

        if (lastOpened) lastOpened.closeWindow(false);

        return lastOpened !== null;
    };

    document.addEventListener("mousedown", focusWindowContainingEventTarget, true);
    document.addEventListener("focusin", focusWindowContainingEventTarget, true);

    return {
        bringToFront,
        raiseToDragLayer,
        endDrag,
        focus,
        releaseFocus,
        markOpened,
        closeLastOpened
    };
})();
