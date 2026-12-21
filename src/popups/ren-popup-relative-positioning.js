/**
 * Positions popup visualisations relative to a corner of another visualisation, so that each stays
 * beside it as the other moves, grows or shrinks.  A visualisation with positionedRelativeTo (the
 * other's key, see Ren.VisualisationPropertiesTransformer.getVisualisationKey) and
 * positionedRelativeToCorner has its popupLeft and popupTop measured from that corner to its
 * window's top-left, rather than from the page.  Ren.PopupRelativePositioningDrag sets them as the
 * user drags a popup.
 */
Ren.PopupRelativePositioning = (() => {

    const CORNERS = ["TopLeft", "TopRight", "BottomLeft", "BottomRight"];

    const awaitingAnchorClass = "ren-report-popup-window--awaiting-anchor";

    // Anchors positioned relative to one another are followed this many deep, which also stops a
    // loop of them, saved before the drag refused to make one, from going round forever.
    const MAX_CHAIN_LENGTH = 10;

    // How long, in milliseconds, an anchor's box must stay the same before a window waiting on it
    // is shown, as it may still grow once rendered (when its stat bar renders, say).
    const SETTLE_TIME = 200;

    // Where each window waiting to be shown last saw its anchor's box, and when that changed.
    const anchorBoxesSettling = new WeakMap();

    const poppedInClass = "ren-report-popup-window--popped-in";

    // The room, in pixels, left below the lowest of the popped-in windows positioned relative to a
    // report context's visualisations, so that the window doesn't sit on, or just over, the bottom
    // edge of whatever holds the report.
    const ROOM_BELOW = 16;

    // The report contexts given a minimum height to make room for windows positioned relative to
    // their visualisations, with the minimum height each had before.
    const reservedReportContexts = new Map();

    // The anchor each relatively positioned visualisation was last found beside, so that one
    // whose anchor is removed can be told from one whose anchor is yet to be made.
    const lastAnchors = new WeakMap();

    // The window being dragged, which stays where the mouse puts it rather than its anchor.
    let draggedWindow = null;

    let isUpdateScheduled = false;

    // Watches the anchors' sizes, and the body's, as content that grows above an anchor moves it.
    let resizeObserver = null;

    /**
     * Gets a value indicating whether a visualisation is positioned relative to another.
     */
    const isRelativelyPositioned = (visualisation) =>
        !!(visualisation.positionedRelativeTo && visualisation.positionedRelativeToCorner);

    /**
     * Gets a visualisation's own popup window, or null if it has none.
     */
    const getPopupWindow = (visualisation) => {

        const contentContainer = visualisation.popup?.contentContainer;

        return contentContainer ? contentContainer.closest(".ren-report-popup-window") : null;
    };

    /**
     * Gets the visualisation whose own popup window this is, or null.
     */
    const getPopupWindowVisualisation = (popupWindow) => {

        const visualisations = Ren.VisualisationCollection.getVisualisations();

        for (let index = 0; index < visualisations.length; index++) {

            const visualisation = visualisations[index];

            if (!visualisation.isPopup || visualisation.isDestroyed) continue;

            if (getPopupWindow(visualisation) === popupWindow) return visualisation;
        }

        return null;
    };

    /**
     * Gets a value indicating whether a window is maximised or minimised, which leaves it where
     * that put it rather than by its anchor until it is restored.
     */
    const isSetAside = (popupWindow) =>
        popupWindow.classList.contains("ren-report-popup-window--maximised") ||
        popupWindow.classList.contains("ren-report-popup-window--minimised");

    /**
     * Gets the element a visualisation is seen as on the page: its popup window, or for one that
     * isn't a popup, its own element.  Null when it isn't on the page.
     */
    const getBox = (visualisation) => {

        const element = visualisation.isPopup
            ? getPopupWindow(visualisation)
            : document.querySelector("." + visualisation.visualisationGuid);

        return element?.isConnected ? element : null;
    };

    /**
     * Gets the viewports a visualisation's element shows its content through (a grid set's), not
     * counting those of visualisations inside it.
     */
    const getViewports = (box) => {

        if (!box.classList.contains("ren-visualisation")) return [];

        return Array.from(box.querySelectorAll(".ren-visualisation__viewport"))
            .filter(viewport => viewport.closest(".ren-visualisation") === box);
    };

    /**
     * Gets where a visualisation's box (see getBox) is on screen.  A grid's element is as wide as
     * what holds it, however narrow the grid, so its right edge is taken from its viewport, which
     * is as wide as the grid shows.  Its bottom is still its element's, taking in its stat bar.
     */
    const getBoxRect = (box) => {

        const rect = box.getBoundingClientRect();
        const viewports = getViewports(box);

        let right = -Infinity;

        for (let index = 0; index < viewports.length; index++) {

            const viewportRect = viewports[index].getBoundingClientRect();

            if (viewportRect.width > 0) right = Math.max(right, viewportRect.right);
        }

        if (right === -Infinity || right >= rect.right) return rect;

        return new DOMRect(rect.left, rect.top, right - rect.left, rect.height);
    };

    /**
     * Gets a value indicating whether an element has a box to measure.  One on a tab that isn't
     * shown, say, has none.
     */
    const hasBox = (rect) => rect.width > 0 || rect.height > 0;

    /**
     * Gets the point at the given corner of a rectangle.
     */
    const getCornerPoint = (rect, corner) => {

        return {
            x: corner === "TopRight" || corner === "BottomRight" ? rect.right : rect.left,
            y: corner === "BottomLeft" || corner === "BottomRight" ? rect.bottom : rect.top
        };
    };

    /**
     * Gets the visualisation the given one is positioned relative to, or null if it isn't on the
     * page.
     */
    const findAnchor = (visualisation) => {

        const visualisations = Ren.VisualisationCollection.getVisualisations();

        for (let index = 0; index < visualisations.length; index++) {

            const other = visualisations[index];

            if (other === visualisation || other.isDestroyed) continue;

            const key = Ren.VisualisationPropertiesTransformer.getVisualisationKey(other);

            if (key === visualisation.positionedRelativeTo) return other;
        }

        return null;
    };

    /**
     * Gets a value indicating whether a visualisation is positioned relative to the given one,
     * directly or through others.
     */
    const isPositionedRelativeTo = (visualisation, anchor) => {

        let current = visualisation;

        for (let length = 0; length < MAX_CHAIN_LENGTH; length++) {

            if (!isRelativelyPositioned(current)) return false;

            current = findAnchor(current);

            if (!current) return false;
            if (current === anchor) return true;
        }

        return false;
    };

    /**
     * Gets how much a window's container scales what is in it, as a zoomed popup report does.
     */
    const getScale = (popupWindow) => {

        const container = popupWindow.offsetParent;

        if (!container || !container.offsetWidth) return 1;

        return container.getBoundingClientRect().width / container.offsetWidth || 1;
    };

    const observe = (element) => {

        // Updated straight away, as the observer already calls back before the next frame.
        resizeObserver ??= Ren.ResizeObserverUtils.create(() => update());

        // Observing an element already observed does nothing.
        resizeObserver.observe(element);
    };

    /**
     * Hides a window until its anchor has rendered and it has been put beside it, or shows it.
     * Hidden rather than removed from the layout, so that it can still be measured.
     */
    const setIsAwaitingAnchor = (popupWindow, isAwaitingAnchor) => {

        popupWindow.classList.toggle(awaitingAnchorClass, isAwaitingAnchor);
    };

    /**
     * Gets a value indicating whether any visualisation other than the given one is yet to
     * render, any of which might be the one it is positioned relative to.
     */
    const isAnyOtherUnrendered = (visualisation) => {

        const unrendered = Ren.VisualisationCollection.getUnrenderedVisualisations();

        for (let index = 0; index < unrendered.length; index++) {

            if (unrendered[index] !== visualisation && !unrendered[index].isDestroyed) return true;
        }

        return false;
    };

    /**
     * Gets a value indicating whether an anchor's box has stayed as it is for SETTLE_TIME, as
     * the given window waiting on it last saw it.  If not, checks again once it might have.
     */
    const hasAnchorBoxSettled = (popupWindow, anchorRect) => {

        const box = anchorRect.left + "," + anchorRect.top + "," +
            anchorRect.width + "," + anchorRect.height;

        const now = performance.now();
        const settling = anchorBoxesSettling.get(popupWindow);

        if (!settling || settling.box !== box) {

            anchorBoxesSettling.set(popupWindow, { box, since: now });

            setTimeout(() => {

                scheduleUpdate();
            }, SETTLE_TIME);

            return false;
        }

        // Checked again by the timeout set when it last changed.
        if (now - settling.since < SETTLE_TIME) return false;

        anchorBoxesSettling.delete(popupWindow);

        return true;
    };

    /**
     * Moves a window to its offset from its anchor's corner.  Gets the anchor's box, or null when
     * the window can't be put there: while the anchor is still to render, or can't be seen or
     * measured.
     */
    const moveToAnchor = (visualisation, popupWindow, anchor) => {

        if (!anchor.isRendered) return null;

        const anchorBox = getBox(anchor);

        if (!anchorBox || anchorBox.classList.contains(awaitingAnchorClass)) return null;

        observe(anchorBox);
        getViewports(anchorBox).forEach(observe);

        const anchorRect = getBoxRect(anchorBox);

        if (!hasBox(anchorRect)) return null;

        const corner = getCornerPoint(anchorRect, visualisation.positionedRelativeToCorner);
        const scale = getScale(popupWindow);

        const offsetLeft = Ren.StylesUtils.convertToPixels(visualisation.popupLeft) || 0;
        const offsetTop = Ren.StylesUtils.convertToPixels(visualisation.popupTop) || 0;

        const windowRect = popupWindow.getBoundingClientRect();

        // Moved by the distance between where it is on screen and where it should be, which
        // holds whatever it is positioned within.
        const shiftLeft = (corner.x + offsetLeft * scale - windowRect.left) / scale;
        const shiftTop = (corner.y + offsetTop * scale - windowRect.top) / scale;

        if (Math.abs(shiftLeft) < 0.5 && Math.abs(shiftTop) < 0.5) return anchorRect;

        const left = (parseFloat(popupWindow.style.left) || 0) + shiftLeft;
        const top = (parseFloat(popupWindow.style.top) || 0) + shiftTop;

        // Set directly rather than through the popup's setters, which would store the page
        // position over the offset.
        popupWindow.style.left = Math.round(left) + "px";
        popupWindow.style.top = Math.round(top) + "px";

        Ren.PopupReportPoppedInWindows.updateRoom(popupWindow);

        return anchorRect;
    };

    /**
     * Puts a relatively positioned visualisation's window at its offset from its anchor's corner,
     * having first put its anchor in place, if that is positioned relative to another.  A window
     * waiting on its anchor is shown once that has rendered and its box has settled, and is hidden
     * again while the anchor can't be seen or measured.  Once nothing else is left to render, one
     * whose anchor can't be found is shown where it is.
     */
    const position = (visualisation, chainLength) => {

        if (chainLength >= MAX_CHAIN_LENGTH) return;

        const popupWindow = getPopupWindow(visualisation);

        if (!popupWindow || popupWindow === draggedWindow) return;
        if (isSetAside(popupWindow)) return;

        const anchor = findAnchor(visualisation);

        if (!anchor) {

            setIsAwaitingAnchor(popupWindow, isAnyOtherUnrendered(visualisation));
            return;
        }

        lastAnchors.set(visualisation, anchor);

        if (anchor.isPopup && isRelativelyPositioned(anchor)) position(anchor, chainLength + 1);

        const anchorRect = moveToAnchor(visualisation, popupWindow, anchor);

        if (!anchorRect) {

            anchorBoxesSettling.delete(popupWindow);
            setIsAwaitingAnchor(popupWindow, true);
        }
        else if (popupWindow.classList.contains(awaitingAnchorClass)) {

            setIsAwaitingAnchor(popupWindow, !hasAnchorBoxSettled(popupWindow, anchorRect));
        }
    };

    /**
     * Gets the report context a relatively positioned window should make room in, being part of it,
     * and the height from its top that would take in the window, with ROOM_BELOW beneath it, or
     * null where there's none: the window isn't shown, or isn't popped in (a floating popup sits
     * over the page), or its report context is a popup report, which Ren.PopupReportPoppedInWindows
     * fits to it.
     */
    const getRoomNeeded = (visualisation) => {

        const popupWindow = getPopupWindow(visualisation);

        if (!popupWindow || !popupWindow.classList.contains(poppedInClass)) return null;
        if (popupWindow.classList.contains(awaitingAnchorClass)) return null;
        if (isSetAside(popupWindow)) return null;

        const anchor = findAnchor(visualisation);
        const anchorBox = anchor ? getBox(anchor) : null;
        const reportContext = anchorBox?.closest(".js-ren-report-context");

        if (!reportContext || reportContext.contains(popupWindow)) return null;
        if (Ren.HtmlUtils.isReportContextInsidePopup(reportContext)) return null;

        const windowBottom = popupWindow.getBoundingClientRect().bottom;
        const reportContextTop = reportContext.getBoundingClientRect().top;

        return { reportContext, height: windowBottom - reportContextTop + ROOM_BELOW };
    };

    /**
     * Sets a report context's minimum height so that its border box is at least the given height,
     * or puts back the one it had, with null.
     */
    const setReservedHeight = (reportContext, height) => {

        if (!reservedReportContexts.has(reportContext)) {
            reservedReportContexts.set(reportContext, reportContext.style.minHeight);
        }

        if (height === null) {

            reportContext.style.minHeight = reservedReportContexts.get(reportContext);
            reservedReportContexts.delete(reportContext);
            return;
        }

        const style = getComputedStyle(reportContext);

        let insets = 0;

        // A content-box minimum height leaves out the padding and border.
        if (style.boxSizing !== "border-box") {

            insets += (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);
            insets += parseFloat(style.borderTopWidth) || 0;
            insets += parseFloat(style.borderBottomWidth) || 0;
        }

        const minHeight = Math.ceil(height - insets) + "px";

        if (reportContext.style.minHeight !== minHeight) reportContext.style.minHeight = minHeight;
    };

    /**
     * Makes room in each report context for the popped-in windows positioned relative to its
     * visualisations, which being absolutely positioned take up none of their own, so that what
     * contains it on the page grows to take them in.  Left as it is during a drag.
     */
    const reserveRoom = (visualisations) => {

        if (draggedWindow) return;

        const heights = new Map();

        for (let index = 0; index < visualisations.length; index++) {

            const visualisation = visualisations[index];

            if (!visualisation.isPopup || visualisation.isDestroyed) continue;
            if (!isRelativelyPositioned(visualisation)) continue;

            const room = getRoomNeeded(visualisation);

            if (!room) continue;

            const height = Math.max(heights.get(room.reportContext) || 0, room.height);

            heights.set(room.reportContext, height);
        }

        // Those no longer needing room are given back the minimum height they had.
        const reserved = Array.from(reservedReportContexts.keys());

        for (let index = 0; index < reserved.length; index++) {

            if (!heights.has(reserved[index])) setReservedHeight(reserved[index], null);
        }

        heights.forEach((height, reportContext) => {

            setReservedHeight(reportContext, height);
        });
    };

    /**
     * Puts every relatively positioned popup visualisation by its anchor, then makes room for
     * them.
     */
    const update = () => {

        isUpdateScheduled = false;

        const visualisations = Ren.VisualisationCollection.getVisualisations();

        for (let index = 0; index < visualisations.length; index++) {

            const visualisation = visualisations[index];

            if (!visualisation.isPopup || visualisation.isDestroyed) continue;
            if (!isRelativelyPositioned(visualisation)) continue;

            position(visualisation, 0);
        }

        reserveRoom(visualisations);
    };

    /**
     * Updates the positions before the next frame is drawn, once however often it's asked for.
     */
    const scheduleUpdate = () => {

        if (isUpdateScheduled) return;

        isUpdateScheduled = true;

        requestAnimationFrame(update);
    };

    /**
     * Hides a relatively positioned popup visualisation's window until it has been put beside its
     * anchor, which waits for that to render.
     */
    const hideUntilPositioned = (visualisation) => {

        const popupWindow = getPopupWindow(visualisation);

        if (popupWindow) setIsAwaitingAnchor(popupWindow, true);

        scheduleUpdate();
    };

    /**
     * Gets the offset of a popup window's top-left from the given corner of another
     * visualisation, as it is now on screen, or null if that visualisation can't be measured.
     */
    const measureOffset = (popupWindow, anchor, corner) => {

        const anchorBox = getBox(anchor);

        if (!anchorBox) return null;

        const anchorRect = getBoxRect(anchorBox);

        if (!hasBox(anchorRect)) return null;

        const cornerPoint = getCornerPoint(anchorRect, corner);
        const windowRect = popupWindow.getBoundingClientRect();
        const scale = getScale(popupWindow);

        return {
            left: Math.round((windowRect.left - cornerPoint.x) / scale),
            top: Math.round((windowRect.top - cornerPoint.y) / scale)
        };
    };

    /**
     * Positions a popup visualisation relative to the given corner of another, at the offset it
     * is from that corner now.
     */
    const positionRelativeTo = (visualisation, anchor, corner) => {

        const popupWindow = getPopupWindow(visualisation);

        if (!popupWindow) return;

        const offset = measureOffset(popupWindow, anchor, corner);

        if (!offset) return;

        visualisation.positionedRelativeTo =
            Ren.VisualisationPropertiesTransformer.getVisualisationKey(anchor);
        visualisation.positionedRelativeToCorner = corner;

        visualisation.popupLeft = offset.left;
        visualisation.popupTop = offset.top;
        visualisation.visualisationLeft = offset.left;
        visualisation.visualisationTop = offset.top;

        Ren.Messages.Events.visualisationSettingsChanged.notify(visualisation);
    };

    /**
     * Keeps a relatively positioned window where resizing it has put it, as resizing it by its
     * left or top edge moves it, or where moving it with other selected windows has put it, by
     * storing its offset from its anchor's corner as it is now.
     */
    const keepOffset = (popupWindow) => {

        const visualisation = getPopupWindowVisualisation(popupWindow);

        if (!visualisation || !isRelativelyPositioned(visualisation)) return;
        if (isSetAside(popupWindow)) return;

        const anchor = findAnchor(visualisation);

        if (!anchor) return;

        const offset = measureOffset(popupWindow, anchor, visualisation.positionedRelativeToCorner);

        if (!offset) return;

        visualisation.popupLeft = offset.left;
        visualisation.popupTop = offset.top;
        visualisation.visualisationLeft = offset.left;
        visualisation.visualisationTop = offset.top;
    };

    /**
     * Stops positioning a visualisation relative to another, storing its window's page position,
     * where it is now, in its place.
     */
    const stopPositioningRelatively = (visualisation) => {

        delete visualisation.positionedRelativeTo;
        delete visualisation.positionedRelativeToCorner;

        const popupWindow = getPopupWindow(visualisation);

        if (popupWindow) setIsAwaitingAnchor(popupWindow, false);

        if (popupWindow && visualisation.popup) {

            const rect = popupWindow.getBoundingClientRect();
            const bodyScrollPos = Ren.HtmlUtils.getBodyScrollPos();

            visualisation.popup.setLeftPos(rect.left + bodyScrollPos.left);
            visualisation.popup.setTopPos(rect.top + bodyScrollPos.top);
        }

        Ren.Messages.Events.visualisationSettingsChanged.notify(visualisation);
    };

    /**
     * Stops positioning each visualisation relative to an anchor that has been removed from the
     * page, leaving its window where it is, unless another with the anchor's key has taken its
     * place.  Otherwise its settings would name a visualisation that is gone, or, as the keys made
     * for those without an ID count those of their type, one that later takes its key.
     */
    const forgetRemovedAnchors = () => {

        const visualisations = Ren.VisualisationCollection.getVisualisations();

        for (let index = 0; index < visualisations.length; index++) {

            const visualisation = visualisations[index];

            if (!visualisation.isPopup || visualisation.isDestroyed) continue;
            if (!isRelativelyPositioned(visualisation)) continue;
            if (!lastAnchors.get(visualisation)?.isDestroyed) continue;
            if (findAnchor(visualisation)) continue;

            lastAnchors.delete(visualisation);
            stopPositioningRelatively(visualisation);
        }
    };

    /**
     * Leaves the given window where a drag puts it until the drag ends, with null.
     */
    const setDraggedWindow = (popupWindow) => {

        draggedWindow = popupWindow;
    };

    Ren.Messages.Events.visualisationRendered.handle(() => {

        scheduleUpdate();
    });

    // Once whatever removed it has finished, as more may be removed with it, popups positioned
    // relative to it among them, or another put in its place.
    Ren.Messages.Events.visualisationDestroyed.handle(() => {

        setTimeout(forgetRemovedAnchors, 0);
    });

    Ren.Messages.Events.reportAddedToDom.handle(() => {

        scheduleUpdate();
    });

    Ren.Messages.Events.popupResized.handle(() => {

        scheduleUpdate();
    });

    Ren.Messages.Events.popupManuallyResized.handle((windowElement) => {

        keepOffset(windowElement);
    });

    Ren.Messages.Events.columnResized.handle(() => {

        scheduleUpdate();
    });

    Ren.Messages.Events.tabbedModuleTabChanged.handle(() => {

        scheduleUpdate();
    });

    window.addEventListener("resize", () => {

        scheduleUpdate();
    });

    Ren.whenDocumentReady(() => observe(document.body));

    return {
        CORNERS,
        isRelativelyPositioned,
        isPositionedRelativeTo,
        getPopupWindow,
        getPopupWindowVisualisation,
        getBox,
        getBoxRect,
        getCornerPoint,
        hasBox,
        findAnchor,
        positionRelativeTo,
        stopPositioningRelatively,
        keepOffset,
        hideUntilPositioned,
        setDraggedWindow,
        scheduleUpdate
    };
})();
