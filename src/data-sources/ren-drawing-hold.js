/**
 * Says whether the page is to be left as it is for now, as what a change to the data would redraw
 * is in use: a drag or a click would lose what it began on, and a menu that is open the row it was
 * opened for.
 */
Ren.DrawingHold = (() => {

    let isPointerDown = false;

    /**
     * Gets a value indicating whether a press is on an element's scrollbar, whose release the
     * browser doesn't report.
     */
    const isOnScrollbar = (e) => {

        const element = e.target;

        if (!(element instanceof HTMLElement) || e.offsetX === undefined) return false;

        return element.scrollHeight > element.clientHeight && element.clientWidth > 0 &&
                e.offsetX >= element.clientWidth ||
            element.scrollWidth > element.clientWidth && element.clientHeight > 0 &&
                e.offsetY >= element.clientHeight;
    };

    const onPointerReleased = () => { isPointerDown = false; };

    window.addEventListener("pointerdown", (e) => { isPointerDown = !isOnScrollbar(e); }, true);
    window.addEventListener("pointerup", onPointerReleased, true);
    window.addEventListener("pointercancel", onPointerReleased, true);
    window.addEventListener("dragend", onPointerReleased, true);
    window.addEventListener("blur", (e) => { if (e.target === window) onPointerReleased(); });

    // A release outside the window goes unreported.
    window.addEventListener("pointermove", (e) => {

        if (isPointerDown && e.buttons === 0) onPointerReleased();
    }, { capture: true, passive: true });

    const isHeld = () => isPointerDown || !!document.querySelector(".ren-context-menu");

    return {
        isHeld
    };
})();
