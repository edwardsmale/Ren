/**
 * Generates the context menu items every visualisation offers for its CSS filter effects.
 */
Ren.ContextMenuItems_VisualisationEffects = (() => {

    const getMenuItems = (visualisation) => [{
        section: "View settings",
        text: "Effects...",
        id: "visualisation-effects",
        action: () => Ren.CreateVisualisationEffectsPopupWindow(
            visualisation,
            Ren.LastRightClickPosition
        )
    }];

    /**
     * Gets the menu item for a visualisation offering it with the rest of how it looks, rather than
     * at the top of the menu, where every visualisation's own copy sorts.  Its ID replaces that
     * copy, so it is shown exactly where that copy is: on a visualisation that is not virtual.
     */
    const getAppearanceMenuItem = (visualisation) => ({
        ...getMenuItems(visualisation)[0],
        section: "Appearance",
        positionAtEndOfSection: true,
        visible: () => !!visualisation.element && !visualisation.isVirtual
    });

    return {
        getMenuItems,
        getAppearanceMenuItem
    };
})();
