/**
 * The --ren-data-grid-* theme properties a grid has of its own, rather than from the page's body.
 */
Ren.DataGridTheme = (() => {

    const propertyNames = [
        "data-grid-background",
        "data-grid-cell-padding",
        "data-grid-column-border",
        "data-grid-edge-border",
        "data-grid-font-family",
        "data-grid-font-size",
        "data-grid-group-background",
        "data-grid-heading-row-background",
        "data-grid-heading-row-border-colour",
        "data-grid-heading-row-colour",
        "data-grid-heading-row-font-weight",
        "data-grid-null-cell-background",
        "data-grid-null-cell-text",
        "data-grid-number-align",
        "data-grid-row-border",
        "data-grid-row-hover-background",
        "data-grid-row-hover-colour",
        "data-grid-sorted-heading-colour",
        "data-grid-strip-background",
        "data-grid-strip-border-colour",
        "data-grid-strip-colour",
        "data-grid-text-colour",
        "data-grid-top-border",
        "data-grid-totals-row-background",
        "data-grid-totals-row-border"
    ];

    /**
     * Gets a grid's own theme as CSS declarations, to give a popup grid opened from it, which is
     * outside whatever set them.  Undefined where it has none.
     */
    const getOwnThemeStyle = (visualisation) => {

        const declarations = [];

        for (let i = 0; i < propertyNames.length; i++) {

            const name = propertyNames[i];
            const value = Ren.Theme.getValue(name, null, visualisation.element);

            if (value !== null && value !== Ren.Theme.getValue(name, null)) {
                declarations.push(`--ren-${name}: ${value};`);
            }
        }

        return declarations.length ? declarations.join(" ") : undefined;
    };

    return {
        getOwnThemeStyle
    };
})();
