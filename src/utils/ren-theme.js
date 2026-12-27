/**
 * The colours Ren works out in code rather than in its stylesheet.  A host restyles them by setting
 * Ren's --ren-* custom properties, such as --ren-data-grid-background, on the page's body, or for
 * the grids' own, on anything around a grid or the grid itself, then notifying
 * Ren.Messages.Events.themeChanged so that what's drawn is redrawn.
 */
Ren.Theme = (() => {

    /**
     * Gets the value of the specified --ren-* custom property, or the specified default where it
     * isn't set.
     *
     * @param {Element} [element] - Where to read it.  The body, unless it's given and in the page.
     */
    const getValue = (name, defaultValue, element) => {

        const source = element?.isConnected ? element : document.body;

        if (!source) return defaultValue;

        const value = getComputedStyle(source).getPropertyValue("--ren-" + name).trim();

        return value || defaultValue;
    };

    /**
     * Gets a CSS value that's the specified --ren-* custom property, or the specified default
     * where it isn't set.
     */
    const cssValue = (name, defaultValue) => "var(--ren-" + name + ", " + defaultValue + ")";

    return {
        getValue,
        cssValue
    };
})();
