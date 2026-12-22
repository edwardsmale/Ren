/**
 * Fits a popup window to its content, enlarging or shrinking it as needed, until the user resizes
 * it.  getContentScale gets the window's Ren.PopupWindow_ContentScale, or null while its content
 * isn't scaled to fit it.
 */
Ren.PopupWindow_ContentFit = (_window, popup, contentContainer, options, getContentScale) => {

    const getWindowReport = () => _window.querySelector(".js-ren-report-context");
    const getWindowVisualisation = () => _window.querySelector(".ren-visualisation");
    const getContent = () => getWindowReport() || getWindowVisualisation();

    const makeWindowVisualisationTargetsVisible = () => {

        _window.querySelectorAll(".ren-visualisation-target").forEach(v => {

            v.style.opacity = 1;
        });
    };

    const makeHeightFitContent = (element) => {

        if (element.style.height === undefined) {

            element.dataset.originalHeight = "undefined";
        }
        else {

            element.dataset.originalHeight = element.style.height;
        }

        element.style.height = "fit-content";
    };

    const undoMakeHeightFitContent = (element) => {

        if (element.dataset.originalHeight === "undefined") {

            delete element.style.height;
        }
        else {

            element.style.height = element.dataset.originalHeight;
        }

        delete element.dataset.originalHeight;
    };

    /**
     * Temporarily removes width constraints to measure actual content width.
     */
    const makeWidthFitContent = (element) => {

        if (element.style.width === undefined) {

            element.dataset.originalWidth = "undefined";
        }
        else {

            element.dataset.originalWidth = element.style.width;
        }

        element.style.width = "fit-content";

        const children = element.querySelectorAll("[style*='webkit-fill-available']");
        children.forEach(child => {

            if (child.dataset.originalChildStyle === undefined) {

                child.dataset.originalChildStyle = child.getAttribute("style");
            }

            let style = child.getAttribute("style") || "";
            style = style.replace(/-webkit-fill-available/g, "auto");
            child.setAttribute("style", style);
        });
    };

    const undoMakeWidthFitContent = (element) => {

        if (element.dataset.originalWidth === "undefined") {

            delete element.style.width;
        }
        else {

            element.style.width = element.dataset.originalWidth;
        }

        delete element.dataset.originalWidth;

        const children = element.querySelectorAll("[data-original-child-style]");
        children.forEach(child => {

            const originalStyle = child.dataset.originalChildStyle;

            if (originalStyle === undefined || originalStyle === "undefined") {

                child.removeAttribute("style");
            }
            else {

                child.setAttribute("style", originalStyle);
            }

            delete child.dataset.originalChildStyle;
        });
    };

    /**
     * Gets the height on show between the popup's top edge and the bottom of the viewport, less
     * a small margin.
     */
    const getAvailableHeightBelowWindowTop = () => {

        const available = window.innerHeight - _window.getBoundingClientRect().top - 20;

        return Math.max(available, 150);
    };

    /**
     * Moves the popup up so that a window of the given height fits above the bottom of the
     * viewport, as far as the top of the viewport allows.
     */
    const raiseToFitHeight = (height) => {

        const available = window.innerHeight - _window.getBoundingClientRect().top - 20;
        const shortfall = height - available;

        if (shortfall <= 0 || popup.isPoppedIn) return;

        const position = Ren.PopupPositioning.keepOnScreen(
            parseFloat(_window.style.left) || 0,
            (parseFloat(_window.style.top) || 0) - shortfall,
            _window.getBoundingClientRect().width,
            options
        );

        _window.style.top = position.top + "px";
        options.onMoveTop(position.top);
    };

    let hasFittedWidth = false;
    let userHasManuallyResizedWidth = false;

    // Caps the auto-calculated size only; the user can still drag beyond it manually.
    const AUTO_SIZE_MAX_PX = 1740;

    /**
     * Gets a value indicating whether the popup's width is still being fitted to its content,
     * so may yet grow to fit a grid that is wider than it.
     */
    const isFittingWidthToContent = () => {

        return options.resizeToFitContentOnLoad &&
            options.hasFixedWidth !== true &&
            !userHasManuallyResizedWidth &&
            !getContentScale()?.hasBaseWidth() &&
            parseFloat(_window.style.width) < AUTO_SIZE_MAX_PX;
    };

    /**
     * Gets the horizontal padding and borders of the elements between the content and the
     * window's content container, e.g. an embedded report's response wrapper.
     */
    const getHorizontalSpaceAroundContent = (content) => {

        let space = 0;
        let element = content.parentElement;

        while (element && element !== contentContainer) {

            const style = getComputedStyle(element);

            space += parseFloat(style.paddingLeft) + parseFloat(style.paddingRight) +
                parseFloat(style.borderLeftWidth) + parseFloat(style.borderRightWidth);

            element = element.parentElement;
        }

        return space;
    };

    /**
     * Gets the right edge of the content's furthest-reaching visible stat bar, relative to the
     * content's left edge.  A stat bar is absolutely positioned, so it is left out of the
     * content's fitted width, and is wider than a grid of only a few columns.
     */
    const getStatBarsRightEdge = (content) => {

        const statBars = content.querySelectorAll(".ren-visualisation--stat-bar");

        if (statBars.length === 0) return 0;

        const contentRect = content.getBoundingClientRect();

        // Rects are zoomed along with the popup, while clientWidth is not.
        const scale = content.offsetWidth ? contentRect.width / content.offsetWidth : 1;

        let rightEdge = 0;

        for (let index = 0; index < statBars.length; index++) {

            if (getComputedStyle(statBars[index]).visibility === "hidden") continue;

            const statBarRight = statBars[index].getBoundingClientRect().right;

            rightEdge = Math.max(rightEdge, (statBarRight - contentRect.left) / scale);
        }

        return rightEdge;
    };

    /**
     * Resizes the popup window to match the content size (enlarges or shrinks as needed).
     */
    const resizeToMatchContent = (heightOnlyRequested) => {

        // A width or height the popup was opened with is kept, and only the other is fitted.
        const heightOnly = heightOnlyRequested || options.hasFixedWidth === true;
        const fitHeight = options.hasFixedHeight !== true;

        if (heightOnly && !fitHeight) return;

        // Content scaled to the window is fitted by its scale, not by resizing the window.
        if (getContentScale()?.hasBaseWidth()) return;

        makeWindowVisualisationTargetsVisible();

        const content = getContent();

        if (!content) return;

        makeHeightFitContent(content);

        if (!heightOnly) {

            makeWidthFitContent(content);
        }

        // A data grid is given room beyond its measured content for its scroll bars and stat
        // bar.  A visualisation that sizes itself to its content wants a couple of pixels only.
        const fitExactly = options.fitPopupToContentExactly === true;

        // An exact fit also leaves room for what surrounds the content, which would otherwise
        // leave it scrolling sideways by a few pixels.
        const contentWidth = Math.max(content.clientWidth, getStatBarsRightEdge(content)) +
            (fitExactly ? getHorizontalSpaceAroundContent(content) : 0);

        const contentHeight = content.clientHeight + (fitExactly ? 0 : 48);

        undoMakeHeightFitContent(content);

        if (!heightOnly) {

            undoMakeWidthFitContent(content);
        }

        const heightMargin = fitExactly ? 2 : 16;

        if (fitExactly && options.raiseToFitContent) {

            raiseToFitHeight(contentHeight + heightMargin);
        }

        // Also capped to the space beneath the popup's top edge, so tall content (e.g. a popup
        // report of stacked charts) scrolls within the popup rather than running off the page.
        // That space is on screen, where a zoomed popup's height is scaled.
        const maximumHeight = Math.min(
            getAvailableHeightBelowWindowTop() / options.scale,
            AUTO_SIZE_MAX_PX
        );

        const newHeight =
            Ren.NumberUtils.clamp(contentHeight + heightMargin, 24, maximumHeight);

        // Capping the height leaves the content scrolling inside the popup, so its vertical
        // scroll bar needs room; an uncapped exact fit shows no scroll bar and needs none.
        const heightWasCapped = newHeight < contentHeight + heightMargin;

        const widthMargin = fitExactly
            ? (heightWasCapped ? Ren.DataGridConstants.scrollBarWidth + 2 : 2)
            : Ren.DataGridConstants.scrollBarWidth + 56 + 32;

        // A popup the user has just asked for is measured before its content has a vertical
        // scroll bar, which would take its width out of the content, so it is allowed for up
        // front.  A popup restored from report settings wants no such allowance.
        const scrollBarAllowance =
            options.allowForScrollBarInInitialWidth && fitExactly && !heightWasCapped
                ? Ren.DataGridConstants.scrollBarWidth
                : 0;

        // Floored, since a narrow visualisation's title bar and close button need room.
        const EXACT_FIT_MIN_WIDTH_PX = 160;

        const fittedWidth = fitExactly
            ? Math.max(contentWidth + widthMargin + scrollBarAllowance, EXACT_FIT_MIN_WIDTH_PX)
            : contentWidth + widthMargin + scrollBarAllowance;

        const newWidth = Math.min(fittedWidth, AUTO_SIZE_MAX_PX);

        // A capped popup's scroll bar narrows its content, and content that fills its width
        // (e.g. charts) then measures narrower at each refit, so it is not narrowed once
        // fitted.
        const keepWidth = hasFittedWidth && heightWasCapped &&
            newWidth < parseFloat(_window.style.width);

        const setWidth = !heightOnly && !keepWidth;

        if (setWidth) {

            _window.style.width = newWidth + "px";
            hasFittedWidth = true;
        }

        if (fitHeight) {
            _window.style.height = newHeight + "px";
        }

        if (setWidth) {
            options.onResizeWidth(newWidth);
        }

        if (fitHeight) {
            options.onResizeHeight(newHeight);
        }
        Ren.Messages.Events.popupResized.notify();

        if (!heightOnly) {

            // Fixed at 100% now that it has been measured, to avoid an overhang of content.
            content.style.width = "100%";
        }
    };

    /**
     * Lets the window's width be narrowed at the next fit, where new content has replaced the
     * content it was fitted to.
     */
    const forgetFittedWidth = () => {

        hasFittedWidth = false;
    };

    /**
     * Fits the window again whenever its content changes size, until the user resizes it.  Gets the
     * observer doing so, or null where the window isn't to be fitted.  It must be disconnected as
     * the window closes: left watching the closed window's content, it keeps that content alive.
     */
    const refitAsContentChanges = (windowListenerOwner) => {

        if (!options.resizeToFitContentOnLoad) return null;

        const content = getContent();

        if (!content) return null;

        let lastContentHeight = null;
        let lastContentWidth = null;
        let userHasManuallyResizedHeight = false;

        const observer = new MutationObserver(() => {

            if (userHasManuallyResizedHeight || userHasManuallyResizedWidth) {

                observer.disconnect();
                return;
            }

            const content = getContent(); // Re-query this.
            if (!content) return;

            const currentHeight = content.offsetHeight;
            const currentWidth = content.offsetWidth;

            const heightChanged = currentHeight && lastContentHeight !== currentHeight;
            const widthChanged = currentWidth && lastContentWidth !== currentWidth;

            if (heightChanged || widthChanged) {

                lastContentHeight = currentHeight;
                lastContentWidth = currentWidth;
                resizeToMatchContent(heightChanged && !widthChanged || userHasManuallyResizedWidth);
            }
        });

        observer.observe(content, { childList: true, subtree: true, attributes: true });

        Ren.Messages.withOwner(windowListenerOwner, () => {

            Ren.Messages.Events.popupManuallyResized.handle((windowElement, resizeType) => {

                if (windowElement === _window) {

                    if (resizeType === 'height' || resizeType === 'both') {

                        userHasManuallyResizedHeight = true;
                    }

                    if (resizeType === 'width' || resizeType === 'both') {

                        userHasManuallyResizedWidth = true;
                    }
                }
            });
        });

        return observer;
    };

    return {
        getWindowReport,
        makeWindowVisualisationTargetsVisible,
        isFittingWidthToContent,
        resizeToMatchContent,
        forgetFittedWidth,
        refitAsContentChanges
    };
};
