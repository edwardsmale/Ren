/**
 * Generates the context menu item choosing the colour scheme of a visualisation with a colourScheme
 * setting.
 */
Ren.ContextMenuItems_ColourScheme = (() => {

    /**
     * Gets the menu item, which recolours the visualisation as the window's slider moves.
     *
     * @param {object} visualisation - The visualisation whose colourScheme is chosen.
     * @param {object} options - { id, schemes, applyScheme, onChanged }: the menu item's ID, the
     *     schemes to choose from, a function showing the visualisation in the scheme at the index
     *     passed, and a function committing the change, called as the window closes if there was
     *     one.
     */
    const getMenuItem = (visualisation, options) => ({
        section: "Appearance",
        text: "Colours...",
        id: options.id,
        positionAtEndOfSection: true,
        action: () => Ren.CreateColourSchemePopupWindow(
            options.schemes,
            Ren.ColourSchemeColours.getSchemeIndex(visualisation.colourScheme),
            options.applyScheme,
            hasChanged => {

                if (hasChanged) options.onChanged();
            },
            Ren.LastRightClickPosition
        )
    });

    return {
        getMenuItem
    };
})();
