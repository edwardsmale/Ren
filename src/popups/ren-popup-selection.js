/**
 * Selects popup windows with a lasso: a rectangle dragged out from an empty part of the page, which
 * selects every popup window it touches, popped in or not.  Dragging a selected window then moves
 * the others with it, and resizing one stretches the whole selection as a group, scaling each
 * window's position and size within the box around them all.  A click on the page or on a window
 * not selected, or Escape, clears the selection.  Turned off with the popupLasso feature flag.
 */
Ren.PopupSelection = (() => {

    const WINDOW_SELECTOR = ".ren-report-popup-window";
    const SELECTED_CLASS_NAME = "ren-report-popup-window--selected";
    const LASSOING_CLASS_NAME = "ren-popup-lasso-active";

    // How far the mouse must move before a press on the page becomes a lasso, so a click is still
    // a click.
    const LASSO_THRESHOLD_PX = 4;

    // A press on any of these is left to it, rather than starting a lasso.  Data grids and tables
    // select their cells by dragging, even where they aren't in a visualisation.
    const NOT_EMPTY_PAGE_SELECTOR = [
        WINDOW_SELECTOR,
        ".ren-visualisation",
        "data-grid",
        "grid-set",
        ".ren-data-grid",
        "table",
        ".ren-context-menu",
        ".ren-popup-window-drag-cover",
        "a",
        "button",
        "input",
        "label",
        "option",
        "select",
        "textarea",
        "[contenteditable]",
        "[draggable='true']"
    ].join(",");

    let selectedWindows = [];

    // The selected windows still on the page, outermost only, as a window inside another selected
    // window moves with it already.
    const getSelectedWindows = () => {

        selectedWindows = selectedWindows.filter(_window => _window.isConnected);

        return selectedWindows.filter(_window =>
            !selectedWindows.some(other =>
                other !== _window && other.contains(_window)));
    };

    const setSelectedWindows = (windows) => {

        selectedWindows.forEach(_window => _window.classList.remove(SELECTED_CLASS_NAME));
        selectedWindows = windows;
        selectedWindows.forEach(_window => _window.classList.add(SELECTED_CLASS_NAME));
    };

    const clear = () => {

        setSelectedWindows([]);
    };

    /**
     * Gets a value indicating whether a popup window is one of two or more selected, so moving or
     * resizing it moves or resizes the others too.
     */
    const isInGroup = (_window) => {

        const windows = getSelectedWindows();

        return windows.length > 1 && windows.includes(_window);
    };

    const isSelectable = (_window) => {

        if (!_window.popup) return false;
        if (_window.classList.contains("ren-report-popup-window--full-screen")) return false;

        const rect = _window.getBoundingClientRect();

        return rect.width > 0 && rect.height > 0 &&
            window.getComputedStyle(_window).visibility !== "hidden";
    };

    const touches = (rect, lasso) =>
        rect.left <= lasso.right && rect.right >= lasso.left &&
        rect.top <= lasso.bottom && rect.bottom >= lasso.top;

    const isOnEmptyPage = (e) => {

        if (!(e.target instanceof Element)) return false;

        // Redrawn out of the page as it was pressed, so whatever it was in can't be told.
        if (!e.target.isConnected) return false;

        if (e.target.closest(NOT_EMPTY_PAGE_SELECTOR)) return false;

        // A cursor of its own, such as a sash's resize cursor, or an editor's text cursor, says
        // the element is pressed on for something else.
        const cursor = window.getComputedStyle(e.target).cursor;

        if (cursor !== "auto" && cursor !== "default") return false;

        // The page's own scroll bars.
        const root = document.documentElement;

        if (e.clientX >= root.clientWidth || e.clientY >= root.clientHeight) return false;

        // An element's own scroll bars.
        if (e.target !== root && e.target !== document.body &&
            (e.offsetX >= e.target.clientWidth || e.offsetY >= e.target.clientHeight)) {

            return false;
        }

        return true;
    };

    // The page position of a window's border box, measured on screen.
    const measure = (_window) => {

        const rect = _window.getBoundingClientRect();
        const scroll = Ren.HtmlUtils.getBodyScrollPos();

        return {
            left: rect.left + scroll.left,
            top: rect.top + scroll.top,
            width: rect.width,
            height: rect.height
        };
    };

    // What is needed to move or resize a window from where it was as the drag started.
    const measureForDrag = (_window) => {

        const style = window.getComputedStyle(_window);

        return {
            _window,
            rect: measure(_window),
            styleLeft: parseFloat(style.left) || 0,
            styleTop: parseFloat(style.top) || 0,

            // A zoomed window's border box is bigger on screen than its style says.
            scaleX: _window.offsetWidth ? _window.getBoundingClientRect().width / _window.offsetWidth : 1,
            scaleY: _window.offsetHeight ? _window.getBoundingClientRect().height / _window.offsetHeight : 1
        };
    };

    const moveTo = (start, left, top) => {

        const popup = start._window.popup;

        popup.setLeftPos(start.styleLeft + left - start.rect.left);
        popup.setTopPos(start.styleTop + top - start.rect.top);
    };

    /**
     * Starts moving the other selected windows with one being dragged, or gets null where the
     * window isn't one of two or more selected.  follow moves them by as much as the dragged window
     * has moved, and end keeps where they are.
     */
    const beginGroupMove = (draggedWindow) => {

        if (!isInGroup(draggedWindow)) return null;

        const dragged = measure(draggedWindow);
        const others = getSelectedWindows()
            .filter(_window => _window !== draggedWindow)
            .map(measureForDrag);

        const follow = () => {

            const now = measure(draggedWindow);
            const deltaX = now.left - dragged.left;
            const deltaY = now.top - dragged.top;

            others.forEach(start =>
                moveTo(start, start.rect.left + deltaX, start.rect.top + deltaY));

            // Popups positioned relative to these follow them.
            Ren.PopupRelativePositioning.scheduleUpdate();
        };

        const end = () => {

            others.forEach(start => Ren.PopupRelativePositioning.keepOffset(start._window));
        };

        return {
            follow,
            end
        };
    };

    // How one axis of the group box is stretched for the dragged window's edges to go from where
    // they were to where they are now.  The group's far edge stays put from whichever of the
    // window's edges hasn't moved, so the edge being dragged stays under the mouse.
    const getAxisStretch = (groupStart, groupEnd, wasStart, wasEnd, nowStart, nowEnd) => {

        const MIN_SCALE = 0.05;

        if (Math.abs(nowStart - wasStart) < 0.5) {

            const span = wasEnd - groupStart;

            return {
                anchor: groupStart,
                scale: span > 1 ? Math.max((nowEnd - groupStart) / span, MIN_SCALE) : 1
            };
        }

        if (Math.abs(nowEnd - wasEnd) < 0.5) {

            const span = groupEnd - wasStart;

            return {
                anchor: groupEnd,
                scale: span > 1 ? Math.max((groupEnd - nowStart) / span, MIN_SCALE) : 1
            };
        }

        return { anchor: groupStart, scale: 1 };
    };

    /**
     * Starts resizing the other selected windows with one being resized, or gets null where the
     * window isn't one of two or more selected.  The selection is stretched as one box: follow
     * scales each window's position and size within it by as much as the resized window's edges
     * have moved, and end keeps their new sizes as the user's own.
     */
    const beginGroupResize = (resizedWindow) => {

        if (!isInGroup(resizedWindow)) return null;

        const resized = measure(resizedWindow);
        const windows = getSelectedWindows();
        const rects = windows.map(measure);
        const group = {
            left: Math.min(...rects.map(rect => rect.left)),
            top: Math.min(...rects.map(rect => rect.top)),
            right: Math.max(...rects.map(rect => rect.left + rect.width)),
            bottom: Math.max(...rects.map(rect => rect.top + rect.height))
        };
        const others = windows
            .filter(_window => _window !== resizedWindow)
            .map(measureForDrag);

        const follow = () => {

            const now = measure(resizedWindow);

            const x = getAxisStretch(
                group.left,
                group.right,
                resized.left,
                resized.left + resized.width,
                now.left,
                now.left + now.width
            );

            const y = getAxisStretch(
                group.top,
                group.bottom,
                resized.top,
                resized.top + resized.height,
                now.top,
                now.top + now.height
            );

            others.forEach(start => {

                moveTo(
                    start,
                    x.anchor + (start.rect.left - x.anchor) * x.scale,
                    y.anchor + (start.rect.top - y.anchor) * y.scale
                );

                start._window.popup.setWidth(start.rect.width * x.scale / start.scaleX);
                start._window.popup.setHeight(start.rect.height * y.scale / start.scaleY);
            });
        };

        const end = () => {

            others.forEach(start =>
                Ren.Messages.Events.popupManuallyResized.notify(start._window, "both"));
        };

        return {
            follow,
            end
        };
    };

    // The lasso being dragged out, from a press on the page.
    const startLasso = (downEvent) => {

        const startX = downEvent.clientX;
        const startY = downEvent.clientY;
        let lassoElement = null;

        const getLassoRect = (e) => ({
            left: Math.min(startX, e.clientX),
            top: Math.min(startY, e.clientY),
            right: Math.max(startX, e.clientX),
            bottom: Math.max(startY, e.clientY)
        });

        const preventTextSelection = e => e.preventDefault();

        const mouseMoveHandler = (e) => {

            if (!lassoElement) {

                if (Math.abs(e.clientX - startX) < LASSO_THRESHOLD_PX &&
                    Math.abs(e.clientY - startY) < LASSO_THRESHOLD_PX) {

                    return;
                }

                // Taken by a handler of its own as the press went on to what was pressed, as a
                // drag usually is, which the lasso was told of first.
                if (downEvent.defaultPrevented) {

                    stop();
                    return;
                }

                lassoElement = Ren.HtmlUtils.create("div")._addClass("ren-popup-lasso");
                Ren.HtmlUtils.getBody().appendChild(lassoElement);
                document.documentElement.classList.add(LASSOING_CLASS_NAME);
                document.addEventListener("selectstart", preventTextSelection);
            }

            e.preventDefault();
            window.getSelection()?.removeAllRanges();

            const lasso = getLassoRect(e);

            lassoElement.style.left = lasso.left + "px";
            lassoElement.style.top = lasso.top + "px";
            lassoElement.style.width = (lasso.right - lasso.left) + "px";
            lassoElement.style.height = (lasso.bottom - lasso.top) + "px";

            const windows = Array.from(document.querySelectorAll(WINDOW_SELECTOR))
                .filter(_window =>
                    isSelectable(_window) && touches(_window.getBoundingClientRect(), lasso));

            setSelectedWindows(windows);
        };

        const stop = () => {

            lassoElement?.remove();
            document.documentElement.classList.remove(LASSOING_CLASS_NAME);
            document.removeEventListener("selectstart", preventTextSelection);
            document.removeEventListener("mousemove", mouseMoveHandler);
            document.removeEventListener("mouseup", mouseUpHandler);
        };

        const mouseUpHandler = () => {

            // A click on the page clears the selection.
            if (!lassoElement) clear();

            stop();
        };

        document.addEventListener("mousemove", mouseMoveHandler);
        document.addEventListener("mouseup", mouseUpHandler);
    };

    document.addEventListener("mousedown", e => {

        if (e.button !== 0) return;

        if (Ren.Config.isFeatureDisabled("popupLasso")) return;

        const _window = e.target instanceof Element ? e.target.closest(WINDOW_SELECTOR) : null;

        // Pressing on a selected window keeps the selection, to move or resize it.
        if (_window) {

            if (!getSelectedWindows().some(selected => selected.contains(_window))) clear();

            return;
        }

        // With no window to select, a lasso would do nothing.
        if (!document.querySelector(WINDOW_SELECTOR)) return;

        if (isOnEmptyPage(e)) startLasso(e);

    }, true);

    document.addEventListener("keydown", e => {

        if (e.key === "Escape" && selectedWindows.length) clear();
    });

    return {
        getSelectedWindows,
        isInGroup,
        clear,
        beginGroupMove,
        beginGroupResize
    };
})();
