/**
 * Reads where a grid set's stat bar has been moved to, and shows it there.  The position is kept
 * on the grid set as statBarPosition, saved with its settings: the bar's left and top, in pixels
 * from the padding edge of the element it is placed in, and its width once it has been resized.
 * The editor page places the stat bar itself, so there the bar is never moved.
 */
Ren.StatBarPosition = (() => {

    const MOVED_CLASS_NAME = "ren-visualisation--stat-bar-moved";
    const WIDTH_PROPERTY_NAME = "--ren-stat-bar-width";

    /**
     * Gets the position the grid set's stat bar has been moved to, or null where it is in its
     * default place.
     */
    const get = (gridSetVisualisation) => {

        if (Ren.UrlContext.onEditorPage()) return null;

        return gridSetVisualisation.statBarPosition ?? null;
    };

    /**
     * Marks the stat bar's element as moved, or not where the position is null, and gives the bar
     * the width it was resized to, if any.  Placing the element is left to its caller.
     */
    const apply = (element, position) => {

        element.classList.toggle(MOVED_CLASS_NAME, !!position);

        if (position?.width) {
            element.style.setProperty(WIDTH_PROPERTY_NAME, position.width + "px");
        }
        else {

            element.style.removeProperty(WIDTH_PROPERTY_NAME);
        }
    };

    return {
        WIDTH_PROPERTY_NAME,
        get,
        apply
    };
})();
