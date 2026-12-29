/**
 * Keeps a visualisation's old content on show while it is recreated, so that it isn't blank in the
 * meantime.  The content is moved, inert, to a copy of the visualisation's element laid over it.
 * The new content is rendered in the visualisation's own element, unseen, and takes the old
 * content's place in one frame once it has been drawn.
 */
Ren.VisualisationKeptContent = (() => {

    // The longest to wait, once the visualisation has rendered, for the rest of what is in it, such
    // as a grid's stat bar.
    const MAX_SETTLE_MS = 1000;

    // The most frames to wait for the new content to be tall enough to scroll to where the old was,
    // as it may be shorter.
    const MAX_SCROLL_FRAMES = 10;

    const VIEWPORT_SELECTOR = ".ren-visualisation__viewport";
    const TAB_SELECTOR = ".ren-grid-set__tab";
    const ACTIVE_TAB_CLASS_NAME = "ren-grid-set__tab--active";

    const keptByVisualisation = new Map();

    /**
     * Calls the callback in the next frame, or soon where the page is hidden and has no frames.
     */
    const onNextFrame = (callback) => {

        if (document.hidden) setTimeout(callback, 16);
        else requestAnimationFrame(callback);
    };

    /**
     * Gets a value indicating whether the visualisation's old content is on show.
     */
    const isKeeping = (visualisation) => keptByVisualisation.has(visualisation);

    /**
     * Gets the scrolled elements in the given one, with how far each is scrolled.
     */
    const getScrollPositions = (element) => {

        const scrollPositions = [];

        const addIfScrolled = (candidate) => {

            const { scrollLeft, scrollTop } = candidate;

            if (scrollLeft || scrollTop) {
                scrollPositions.push({ element: candidate, left: scrollLeft, top: scrollTop });
            }
        };

        addIfScrolled(element);
        element.querySelectorAll("*").forEach(addIfScrolled);

        return scrollPositions;
    };

    /**
     * Scrolls the element.  Returns a value indicating whether it was there already.
     */
    const setScroll = (element, { left, top }) => {

        const isThere =
            Math.abs(element.scrollLeft - left) < 1 && Math.abs(element.scrollTop - top) < 1;

        if (!isThere) {

            element.scrollLeft = left;
            element.scrollTop = top;
        }

        return isThere;
    };

    /**
     * Gives the visualisation's element the margins that, whatever the size of its new content,
     * leave what is around it where it was.
     */
    const holdSpace = (kept) => {

        const { element, width, height, marginRight, marginBottom } = kept;

        const extraWidth = width - element.offsetWidth;
        const extraHeight = height - element.offsetHeight;

        const isWidthHeld = kept.isWidthHeld || extraWidth !== 0;
        const isHeightHeld = kept.isHeightHeld || extraHeight !== 0;

        // Left alone until they differ, as a margin of auto isn't the same as what it comes to.
        if (isWidthHeld) element.style.marginRight = (marginRight + extraWidth) + "px";
        if (isHeightHeld) element.style.marginBottom = (marginBottom + extraHeight) + "px";

        kept.isWidthHeld = isWidthHeld;
        kept.isHeightHeld = isHeightHeld;
    };

    const createCopyOfElement = (visualisation) => {

        const { element, visualisationGuid } = visualisation;

        const copy = element.cloneNode(false);

        // Its own class name, so that nothing finds the copy when looking for the visualisation.
        const copyGuid = visualisationGuid + "-kept";

        copy.removeAttribute("id");
        copy.classList.replace(visualisationGuid, copyGuid);
        copy.classList.add("ren-visualisation--kept");
        copy.inert = true;

        Object.assign(copy.style, {
            position: "absolute",
            boxSizing: "border-box",
            left: element.offsetLeft + "px",
            top: element.offsetTop + "px",
            width: element.offsetWidth + "px",
            height: element.offsetHeight + "px",
            minWidth: "0",
            minHeight: "0",
            maxWidth: "none",
            maxHeight: "none",
            margin: "0"
        });

        return { copy, copyGuid };
    };

    /**
     * Moves the visualisation's content to a copy of its element.  Content already kept, from a
     * recreate that hasn't finished, stays and the unfinished content is dropped.
     *
     * @returns True if the old content is on show, false if there is none to keep.
     */
    const keep = (visualisation) => {

        const { element } = visualisation;
        const existing = keptByVisualisation.get(visualisation);

        if (existing) {

            existing.renderId++;
            Ren.DynamicStylesheets.removeDynamicStylesheets(visualisation.visualisationGuid);
            element.innerHTML = "";

            return true;
        }

        if (!visualisation.isRendered || !element?.isConnected || !element.offsetParent) return false;
        if (!element.offsetWidth || !element.offsetHeight || !element.hasChildNodes()) return false;

        const scrollPositions = getScrollPositions(element);
        const computedStyle = getComputedStyle(element);
        const tabs = Array.from(element.querySelectorAll(TAB_SELECTOR));
        const { copy, copyGuid } = createCopyOfElement(visualisation);

        const kept = {
            element,
            copy,
            renderId: 0,
            width: element.offsetWidth,
            height: element.offsetHeight,
            marginRight: parseFloat(computedStyle.marginRight) || 0,
            marginBottom: parseFloat(computedStyle.marginBottom) || 0,
            activeTabIndex: tabs.findIndex(tab => tab.classList.contains(ACTIVE_TAB_CLASS_NAME)),
            ownScroll: { left: element.scrollLeft, top: element.scrollTop },
            viewportScrolls: Array.from(element.querySelectorAll(VIEWPORT_SELECTOR))
                .map(({ scrollLeft, scrollTop }) => ({ left: scrollLeft, top: scrollTop })),
            originalStyle: {
                marginRight: element.style.marginRight,
                marginBottom: element.style.marginBottom,
                opacity: element.style.opacity
            },
            wasInert: element.inert,
            removeStylesheets: Ren.DynamicStylesheets.reassignDynamicStylesheets(
                visualisation.visualisationGuid,
                copyGuid
            )
        };

        while (element.firstChild) {
            copy.appendChild(element.firstChild);
        }

        element.after(copy);

        // Moving an element puts its scroll position back to the start.
        for (let i = 0; i < scrollPositions.length; i++) {

            const { element: scrolled } = scrollPositions[i];

            setScroll(scrolled === element ? copy : scrolled, scrollPositions[i]);
        }

        // Not visibility, by which the grid's bars tell whether they are shown.
        element.style.setProperty("opacity", "0", "important");
        element.inert = true;

        holdSpace(kept);

        kept.resizeObserver = Ren.ResizeObserverUtils.create(() => holdSpace(kept));
        kept.resizeObserver.observe(element);

        keptByVisualisation.set(visualisation, kept);

        return true;
    };

    /**
     * Takes the visualisation's old content away, and shows what is in its element.
     */
    const release = (visualisation) => {

        const kept = keptByVisualisation.get(visualisation);

        if (!kept) return;

        keptByVisualisation.delete(visualisation);

        const { element, originalStyle } = kept;

        kept.resizeObserver.disconnect();
        kept.copy.remove();
        kept.removeStylesheets();

        element.style.removeProperty("opacity");
        element.style.opacity = originalStyle.opacity;
        element.inert = kept.wasInert;

        if (kept.isWidthHeld) element.style.marginRight = originalStyle.marginRight;
        if (kept.isHeightHeld) element.style.marginBottom = originalStyle.marginBottom;

        Ren.VisualisationCollection.destroyRemovedBars(visualisation);
    };

    /**
     * Gets a value indicating whether everything in the visualisation has been drawn.
     */
    const isSettled = (visualisation) => {

        const { element } = visualisation;

        if (element.querySelector("grid-set:not(.ren-grid-set--shown)")) return false;

        return !Ren.VisualisationCollection.getUnrenderedVisualisations().some(other =>
            other !== visualisation &&
            other.instance !== Ren.NotReady &&
            other.element &&
            element.contains(other.element));
    };

    const restoreActiveTab = (kept) => {

        if (kept.activeTabIndex < 1) return;

        kept.element.querySelectorAll(TAB_SELECTOR)[kept.activeTabIndex]?.click();
    };

    /**
     * Scrolls the new content to where the old was.  Returns a value indicating whether it was
     * there already.
     */
    const restoreScroll = (kept) => {

        const viewports = kept.element.querySelectorAll(VIEWPORT_SELECTOR);

        let isRestored = setScroll(kept.element, kept.ownScroll);

        for (let i = 0; i < viewports.length && i < kept.viewportScrolls.length; i++) {
            isRestored = setScroll(viewports[i], kept.viewportScrolls[i]) && isRestored;
        }

        return isRestored;
    };

    /**
     * Puts the visualisation's new content, which has just been rendered, in place of the old once
     * it has been drawn, and then calls the callback.
     */
    const releaseOnceDrawn = (visualisation, onReleased) => {

        const kept = keptByVisualisation.get(visualisation);
        const renderId = kept.renderId;
        const renderedTime = performance.now();

        // Set again by a further recreate, or gone if the content is no longer kept.
        const isSuperseded = () =>
            keptByVisualisation.get(visualisation) !== kept || kept.renderId !== renderId;

        const finish = () => {

            if (isSuperseded()) return;

            release(visualisation);
            onReleased();
        };

        // A container's children have already been moved to its new content.
        if (Ren.VisualisationContainers.getChildren(visualisation).length) {

            restoreScroll(kept);
            finish();
            return;
        }

        // The content may not be laid out to its full height yet, and the rows scrolled to are
        // drawn a frame later.
        const scrollThenFinish = (framesLeft) => {

            if (isSuperseded()) return;

            if (restoreScroll(kept) || framesLeft === 0) finish();
            else onNextFrame(() => scrollThenFinish(framesLeft - 1));
        };

        const waitUntilSettled = () => {

            if (isSuperseded()) return;

            const isOutOfTime = performance.now() - renderedTime > MAX_SETTLE_MS;

            if (!isOutOfTime && !isSettled(visualisation)) {

                onNextFrame(waitUntilSettled);
                return;
            }

            restoreActiveTab(kept);
            scrollThenFinish(MAX_SCROLL_FRAMES);
        };

        // Charts are drawn in the frame after they are rendered.
        onNextFrame(() => onNextFrame(waitUntilSettled));
    };

    /**
     * Takes away the old content of the visualisations whose data source failed to load.
     */
    const releaseForDataSource = (dataSourceUri) => {

        const visualisations = Array.from(keptByVisualisation.keys());

        for (let i = 0; i < visualisations.length; i++) {

            const uri = visualisations[i].dataSourceUri;

            if (uri && Ren.UrlUtils.sortDataSourceUriParameters(uri) === dataSourceUri) {
                release(visualisations[i]);
            }
        }
    };

    return {
        isKeeping,
        keep,
        release,
        releaseForDataSource,
        releaseOnceDrawn
    };
})();
