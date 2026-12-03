/**
 * Zooming a chart with Ctrl + mouse wheel and panning it with Shift + wheel, leaving the plain
 * wheel to scroll the page.  The wheel is read in notches, consecutive events are gathered into a
 * run, and what a run has gathered is applied once per frame, as each change applies by drawing
 * the chart again.
 */
Ren.ChartWheel = (() => {

    // The pixels one notch scrolls by, which line and page deltas are converted to.
    const PIXELS_PER_NOTCH = 100;
    const PIXELS_PER_LINE = 40;

    // A trackpad scrolls in small steps, so they are gathered up to half a notch before one is
    // applied, and anything left over from a scroll that has since stopped is dropped.
    const MIN_NOTCHES_APPLIED = 0.5;
    const GATHER_TIMEOUT_MS = 300;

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
     * Gets a value indicating whether a wheel event starts a fresh run rather than carrying on the
     * one before it: a run ends where the wheel stops for a moment, or where it changes from
     * zooming to panning or back.
     */
    const isStartOfRun = (run, event, isPan) =>
        !run || run.isPan !== isPan || event.timeStamp - run.time > GATHER_TIMEOUT_MS;

    /**
     * Starts an element's wheel zooming and panning a chart.  The run is held on the props, as
     * props[runKey], so it outlives the redraw each change brings with it.  A run is
     * { isPan, time, notches, plotX, isFrameRequested }, and a caller may keep more of its own
     * on it.
     *
     * @param {Element} element - The element the wheel is read over.
     * @param {object} props - The chart's props.
     * @param {string} runKey - The property of the props the run is held in.
     * @param {object} options
     * @param {function} [options.getPlotX] - Gets a wheel event's x across the plot, or null where
     *     the event pans from outside it, which is left alone.
     * @param {function} [options.canZoomOut] - Gets a value indicating whether the chart can be
     *     zoomed out any further; a wheel that zooms out where it cannot is left alone.
     * @param {function} options.apply - Applies the notches a run has gathered, given them and
     *     the run.
     */
    const attach = (element, props, runKey, options) => {

        element.onwheel = (event) => {

            const isPan = !event.ctrlKey && event.shiftKey;

            if (!event.ctrlKey && !isPan) return;

            // Ctrl + wheel over the chart zooms it rather than any popup it is in, even where there
            // is no zooming left to do.
            if (event.ctrlKey) {

                event.preventDefault();
                event.stopPropagation();
            }

            const plotX = options.getPlotX ? options.getPlotX(event, isPan) : 0;

            if (plotX === null) return;

            // Browsers turn a Shift + wheel into a horizontal scroll, so either delta is read.
            const delta = isPan ? (event.deltaY || event.deltaX) : event.deltaY;

            if (!delta) return;

            if (!isPan && delta > 0 && options.canZoomOut && !options.canZoomOut()) return;

            event.preventDefault();

            const previous = props[runKey];
            const run = isStartOfRun(previous, event, isPan)
                ? { isPan, notches: 0, isFrameRequested: false }
                : previous;

            run.time = event.timeStamp;
            run.plotX = plotX;
            run.notches += getNotches(event, delta);
            props[runKey] = run;

            if (Math.abs(run.notches) < MIN_NOTCHES_APPLIED || run.isFrameRequested) return;

            run.isFrameRequested = true;

            requestAnimationFrame(() => {

                run.isFrameRequested = false;

                const notches = run.notches;

                run.notches = 0;

                if (notches !== 0) options.apply(notches, run);
            });
        };
    };

    /**
     * Starts a chart's svg zooming its plot with Ctrl + wheel over it and panning it with Shift +
     * wheel over the plot, as attach does, reading the pointer's x across the plot.
     *
     * @param {object} props - The chart's props, holding the svg drawn into, the group its plot is
     *     drawn in, and the plot's size in its own coordinates.
     */
    const attachToPlot = (props, runKey, options) => {

        const chartGroupNode = props.chartGroup;

        const getPlotX = (event, isPan) => {

            const pointer = Ren.Svg.pointer(event, chartGroupNode);
            const plotX = pointer[0] / (props.scaleX || 1);

            if (isPan
                && (plotX < 0
                    || plotX > props.innerWidth
                    || pointer[1] < 0
                    || pointer[1] > props.innerHeight * (props.scaleY || 1))) {

                return null;
            }

            return plotX;
        };

        attach(props.svg, props, runKey, { ...options, getPlotX });
    };

    return {
        attach,
        attachToPlot
    };
})();
