/**
 * Zooming and panning a bar chart's or histogram's x axis, as Ren.DateValueChart_DateRangeWheel
 * does a date chart's: Ctrl + mouse wheel zooms about the bar under the pointer, Shift + wheel pans
 * left and right, and the X axis menu does both a step at a time.
 *
 * The range shown is kept on the visualisation as xRange, { from, to }: for a histogram, the
 * values at its first bin's left edge and its last bin's right edge, so it holds as the bins are
 * made wider or narrower, and for a bar chart, the positions of its first category and of the one
 * after its last, counting from 0.  Unset, every bin or category is shown.  The range moves in
 * whole bins or categories, and never runs past those the data holds.
 *
 * The positions are worked in steps: a bin's width, or 1 for a category.  props.slotAxis gives the
 * steps the data covers (fullExtent), those shown (shownExtent) and the step itself.
 */
Ren.DateValueChart_SlotRange = (() => {

    // How much one notch of the wheel zooms by, and one Zoom in or out from the menu.
    const ZOOM_FACTOR_PER_NOTCH = 1.25;
    const ZOOM_FACTOR_PER_MENU_STEP = 2;

    // How far one notch of the wheel pans, as a share of the bins shown, and one menu step.
    const PAN_SHARE_PER_NOTCH = 0.05;
    const PAN_SHARE_PER_MENU_STEP = 0.5;

    // The pixels one notch scrolls by, which line and page deltas are converted to.
    const PIXELS_PER_NOTCH = 100;
    const PIXELS_PER_LINE = 40;

    // A trackpad scrolls in small steps, so they are gathered up to half a notch before one is
    // applied.
    const MIN_NOTCHES_APPLIED = 0.5;

    // Allows for floating point error in a value meant to be a whole number of steps.
    const EPSILON = 1e-9;

    /**
     * Gets the chart's x axis as whole steps, as { fullFrom, fullTo, from, to, step }, ends
     * exclusive, or null where it is not drawn across bins or categories.
     */
    const getView = (slotAxis) => {

        const step = slotAxis?.step;

        if (!(step > 0) || !slotAxis.fullExtent || !slotAxis.shownExtent) return null;

        const toSteps = value => Math.round(value / step);

        return {
            fullFrom: toSteps(slotAxis.fullExtent[0]),
            fullTo: toSteps(slotAxis.fullExtent[1]),
            from: toSteps(slotAxis.shownExtent[0]),
            to: toSteps(slotAxis.shownExtent[1]),
            step
        };
    };

    const clampRange = (view, from, to) => ({
        from: Math.max(view.fullFrom, from),
        to: Math.min(view.fullTo, to)
    });

    /**
     * Gets the steps a zoom about a position leaves shown, as { from, to }.  Zooming in rounds the
     * ends inwards and keeps the pointer's own bin, and zooming out rounds them outwards, so that
     * every notch moves at least one end by a step.
     *
     * @param {number} position - Where the pointer is, in steps, which may fall within one.
     * @param {number} factor - Above 1 to zoom out, below to zoom in.
     */
    const zoom = (view, position, factor) => {

        const { from, to } = view;
        const pointer = Math.max(from, Math.min(to - EPSILON, position));
        const newFrom = pointer - (pointer - from) * factor;
        const newTo = pointer + (to - pointer) * factor;

        if (factor > 1) {

            let zoomedFrom = Math.floor(newFrom + EPSILON);
            let zoomedTo = Math.ceil(newTo - EPSILON);

            if (zoomedFrom === from && zoomedTo === to) {

                zoomedFrom--;
                zoomedTo++;
            }

            // No further than the most bins drawn at once, taken off each side of the pointer
            // alike.
            const excess = zoomedTo - zoomedFrom - Ren.DateValueChart_SlotAxis.MAX_BINS;

            if (excess > 0) {

                const leftExcess = Math.round(excess * (pointer - zoomedFrom) / (zoomedTo - zoomedFrom));

                zoomedFrom += leftExcess;
                zoomedTo -= excess - leftExcess;
            }

            return clampRange(view, zoomedFrom, zoomedTo);
        }

        const pointerStep = Math.floor(pointer);

        let zoomedFrom = Math.min(Math.ceil(newFrom - EPSILON), pointerStep);
        let zoomedTo = Math.max(Math.floor(newTo + EPSILON), pointerStep + 1);

        // A notch too small to cross a step takes one off the end further from the pointer, or
        // off the other where that end is the pointer's own.
        if (zoomedFrom === from && zoomedTo === to) {

            const isFromFurther = pointer - from > to - pointer;

            if ((isFromFurther || zoomedTo === pointerStep + 1) && zoomedFrom < pointerStep) {
                zoomedFrom++;
            }
            else if (zoomedTo > pointerStep + 1) {

                zoomedTo--;
            }
        }

        return { from: zoomedFrom, to: zoomedTo };
    };

    /**
     * Gets the steps a pan leaves shown, as { from, to }, as many as before, moved by a share of
     * them but at least one, and stopped at the ends of the data.
     *
     * @param {number} amount - Positive to pan right, negative left, in shares of those shown.
     */
    const pan = (view, amount) => {

        const count = view.to - view.from;
        const stepsToMove = Math.max(1, Math.round(count * Math.abs(amount)));
        const direction = amount > 0 ? 1 : -1;
        const from = Math.max(
            view.fullFrom,
            Math.min(view.fullTo - count, view.from + stepsToMove * direction)
        );

        return { from, to: from + count };
    };

    /**
     * Gets the range kept for the steps shown: null where they are every step the data covers.
     */
    const toStoredRange = (view, range) => {

        if (range.from <= view.fullFrom && range.to >= view.fullTo) return null;

        const toValue = steps => Number((steps * view.step).toPrecision(12));

        return { from: toValue(range.from), to: toValue(range.to) };
    };

    /**
     * Gets a range kept on a visualisation as it is drawn from, or null where it has none or it
     * is not a range.
     */
    const readStoredRange = (xRange) => {

        const from = Number(xRange?.from);
        const to = Number(xRange?.to);

        return isFinite(from) && isFinite(to) && to > from ? { from, to } : null;
    };

    const isZoomed = (slotAxis) => {

        const view = getView(slotAxis);

        return !!view && (view.from > view.fullFrom || view.to < view.fullTo);
    };

    /**
     * Gets a value indicating whether more bins can be shown, which they can't past the most
     * drawn at once.
     */
    const canZoomOut = (slotAxis) => {

        const view = getView(slotAxis);

        return isZoomed(slotAxis) && view.to - view.from < Ren.DateValueChart_SlotAxis.MAX_BINS;
    };

    /**
     * Gets a value indicating whether every bin can be shown at once.
     */
    const canShowAll = (slotAxis) => {

        const view = getView(slotAxis);

        return isZoomed(slotAxis)
            && view.fullTo - view.fullFrom <= Ren.DateValueChart_SlotAxis.MAX_BINS;
    };

    const canZoomIn = (slotAxis) => {

        const view = getView(slotAxis);

        return !!view && view.to - view.from > 1;
    };

    const canPan = (slotAxis, direction) => {

        const view = getView(slotAxis);

        if (!view) return false;

        return direction < 0 ? view.from > view.fullFrom : view.to < view.fullTo;
    };

    /**
     * Holds the value axes where they are across a run of pans, so that the bars slide along under
     * a still scale, rather than every pan rescaling it.  The axes still rise for a bar taller than
     * they reach.  Changing the range any other way (a zoom, say) ends the run (see
     * Ren.DateValueChart_DateRangeWheel.getPanHold).
     */
    const holdForPan = (props, stored) => {

        const hold = Ren.DateValueChart_DateRangeWheel.getPanHold(props) || {
            yMaxes: {
                leftAxis: props.axes.leftAxis.maxY,
                rightAxis: props.axes.rightAxis.maxY,
                hiddenAxis: props.axes.hiddenAxis.maxY
            },
            markerLanes: null,
            growsToFit: true
        };

        hold.slotRange = JSON.stringify(stored);
        props.panHold = hold;
    };

    /**
     * Shows a range of steps, redrawing the chart, unless it is the range shown already.  A pan
     * keeps the value axes still; anything else lets them fit the bars shown.
     */
    const applyRange = (props, view, range, isPan) => {

        if (range.from === view.from && range.to === view.to) return;

        const stored = toStoredRange(view, range);
        const visualisation = props.visualisation;

        if (stored) {
            visualisation.xRange = stored;
        }
        else {

            delete visualisation.xRange;
        }

        if (isPan) {
            holdForPan(props, stored);
        }
        else {

            props.panHold = null;
        }

        props.skipExtentRecalculation = false;
        Ren.VisualisationSettingsSynchroniser.commitChange(visualisation, props.redrawVisualisation);
    };

    /**
     * Zooms in (a factor below 1) or out about the middle of the bins or categories shown, as the
     * menu does.
     */
    const zoomByMenu = (props, isIn) => {

        const view = getView(props.slotAxis);

        if (!view) return;

        const factor = isIn ? 1 / ZOOM_FACTOR_PER_MENU_STEP : ZOOM_FACTOR_PER_MENU_STEP;

        applyRange(props, view, zoom(view, (view.from + view.to) / 2, factor));
    };

    /**
     * Pans left (direction -1) or right (1) by half the bins or categories shown, as the menu
     * does.
     */
    const panByMenu = (props, direction) => {

        const view = getView(props.slotAxis);

        if (!view) return;

        applyRange(props, view, pan(view, direction * PAN_SHARE_PER_MENU_STEP), true);
    };

    const showAll = (props) => {

        const view = getView(props.slotAxis);

        if (!view) return;

        applyRange(props, view, { from: view.fullFrom, to: view.fullTo });
    };

    /**
     * Gets a wheel event's movement in notches, positive for down (or right).
     */
    const getNotches = (event, delta) => {

        const pixels = event.deltaMode === 1
            ? delta * PIXELS_PER_LINE
            : event.deltaMode === 2 ? delta * PIXELS_PER_NOTCH * 3 : delta;

        return pixels / PIXELS_PER_NOTCH;
    };

    /**
     * Starts a bar chart or histogram zooming with Ctrl + wheel over it and panning with Shift +
     * wheel over its plot, leaving the plain wheel to scroll the page.  Consecutive wheel events
     * are gathered up and applied once per frame, as each applies by rebuilding the chart.
     */
    const attach = (props) => {

        if (!props.svg || !props.chartGroup || !props.visualisation || props.multiChartRange) return;

        if (!getView(props.slotAxis)) return;

        const chartGroupNode = props.chartGroup;

        let pendingNotches = 0;
        let pendingIsPan = false;
        let pendingPlotX = 0;
        let isFrameRequested = false;

        const apply = () => {

            isFrameRequested = false;

            const notches = pendingNotches;

            pendingNotches = 0;

            const view = getView(props.slotAxis);

            if (notches === 0 || !view) return;

            if (pendingIsPan) {

                applyRange(props, view, pan(view, notches * PAN_SHARE_PER_NOTCH), true);

                return;
            }

            const share = props.innerWidth > 0 ? pendingPlotX / props.innerWidth : 0.5;
            const position = view.from + share * (view.to - view.from);

            applyRange(props, view, zoom(view, position, Math.pow(ZOOM_FACTOR_PER_NOTCH, notches)));
        };

        props.svg.onwheel = (event) => {

            const isPan = !event.ctrlKey && event.shiftKey;

            if (!event.ctrlKey && !isPan) return;

            const pointer = Ren.Svg.pointer(event, chartGroupNode);
            const plotX = pointer[0] / (props.scaleX || 1);

            // Ctrl + wheel over the chart zooms it rather than any popup it is in, even where there
            // is no zooming left to do.
            if (event.ctrlKey) {

                event.preventDefault();
                event.stopPropagation();
            }
            else {

                if (plotX < 0 || plotX > props.innerWidth) return;

                if (pointer[1] < 0 || pointer[1] > props.innerHeight * (props.scaleY || 1)) return;
            }

            // Browsers turn a Shift + wheel into a horizontal scroll, so either delta is read.
            const delta = isPan ? (event.deltaY || event.deltaX) : event.deltaY;

            if (!delta) return;

            event.preventDefault();

            if (pendingIsPan !== isPan) pendingNotches = 0;

            pendingIsPan = isPan;
            pendingPlotX = Math.max(0, Math.min(props.innerWidth, plotX));
            pendingNotches += getNotches(event, delta);

            if (Math.abs(pendingNotches) < MIN_NOTCHES_APPLIED) return;

            if (!isFrameRequested) {

                isFrameRequested = true;
                requestAnimationFrame(apply);
            }
        };
    };

    return {
        attach,
        getView,
        zoom,
        pan,
        toStoredRange,
        readStoredRange,
        isZoomed,
        canZoomIn,
        canZoomOut,
        canShowAll,
        canPan,
        zoomByMenu,
        panByMenu,
        showAll
    };
})();
