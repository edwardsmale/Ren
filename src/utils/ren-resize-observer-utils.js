/**
 * Watches elements' sizes, as a ResizeObserver does, without the browser reporting "ResizeObserver
 * loop completed with undelivered notifications".
 *
 * That error happens when a ResizeObserver's callback changes the size of something it observes,
 * because the browser can't deliver that change in the same frame.  Laying content out often does
 * this, even if only by adding or removing scroll bars.  So, unlike a ResizeObserver's callback,
 * the callback passed to Ren.ResizeObserverUtils.create is called in the next frame, once for
 * however many changes were reported, and only for elements whose size has changed since it was
 * last called for them.  That costs a frame, but a size change the callback makes is then reported
 * in the following frame like any other, rather than as an error.
 *
 * Use this rather than ResizeObserver itself (SourceRulesTests checks that nothing else does).
 */
Ren.ResizeObserverUtils = (() => {

    /**
     * Creates an observer that calls callback with the elements whose size has changed, before
     * the next frame is drawn.  Like a ResizeObserver, it is called once for each element as it
     * starts being observed.
     *
     * options.dimension is "width" or "height" to call back only when that changes, or "both" (the
     * default).
     *
     * Returns an object with observe(element, observeOptions), unobserve(element) and
     * disconnect(), as a ResizeObserver has.  Once disconnected, a call due in the next frame is
     * not made.
     */
    const create = (callback, options = {}) => {

        const dimension = options.dimension ?? "both";

        if (typeof ResizeObserver === "undefined") {

            return {
                observe: () => {},
                unobserve: () => {},
                disconnect: () => {}
            };
        }

        const lastSizes = new WeakMap();
        const changedElements = new Set();

        let frame = null;

        const hasChanged = (element, width, height) => {

            const lastSize = lastSizes.get(element);

            if (!lastSize) return true;

            return (dimension !== "height" && lastSize.width !== width)
                || (dimension !== "width" && lastSize.height !== height);
        };

        const callBack = () => {

            frame = null;

            const elements = [...changedElements];

            changedElements.clear();

            if (elements.length) callback(elements);
        };

        const observer = new ResizeObserver((entries) => {

            entries.forEach(entry => {

                const { width, height } = entry.contentRect;

                if (!hasChanged(entry.target, width, height)) return;

                lastSizes.set(entry.target, { width, height });
                changedElements.add(entry.target);
            });

            if (changedElements.size && frame === null) frame = requestAnimationFrame(callBack);
        });

        const observe = (element, observeOptions) => {

            observer.observe(element, observeOptions);
        };

        const unobserve = (element) => {

            observer.unobserve(element);
            lastSizes.delete(element);
            changedElements.delete(element);
        };

        const disconnect = () => {

            observer.disconnect();
            changedElements.clear();

            if (frame !== null) cancelAnimationFrame(frame);

            frame = null;
        };

        return {
            observe,
            unobserve,
            disconnect
        };
    };

    return {
        create
    };
})();
