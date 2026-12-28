/**
 * Maintains the gridset's dynamic stylesheet.
 */
Ren.GridSetStyleUpdater = (visualisation) => {

    const gridSetStylesheet = Ren.DynamicStylesheets.setupDynamicStylesheet(
        visualisation.visualisationGuid,
        "GridSet"
    );

    const updateStylesheet = () => {

        const styles = [];

        const quickLinksVisibility = visualisation.quickLinks ? "visible" : "hidden";

        styles.push(`.js-ren-dataGrid-quick-links { visibility: ${quickLinksVisibility} }`);

        const quickLinksOffset = Ren.DataGridSimpleHeadings.getQuickLinksOffset(visualisation);

        if (quickLinksOffset) {

            // Above the frozen headings, which they overlap.
            styles.push(
                `.js-ren-dataGrid-quick-links { margin-top: ${quickLinksOffset}px; z-index: 501 }`
            );
        }

        if (!visualisation.quickLinks && !visualisation.variations) {

            styles.push(" { transform: translateY(-18px); margin-bottom: -18px; }");
        }

        const variationsVisibility = visualisation.variations ? "visible" : "hidden";

        styles.push(`.ren-data-grid__variation-links { visibility: ${variationsVisibility} }`);

        const variationLinksLeft = 0;

        styles.push(`.ren-data-grid__variation-links { left: ${variationLinksLeft}rem }`);

        if (Ren.Config.isFeatureDisabled("variationLinks")) {

            styles.push(".ren-data-grid__variation-links { display: none }");
        }

        if (Ren.DataGridSimpleHeadings.isEnabled(visualisation)) {

            // Hidden rather than removed, as popups opened from a button's menu are placed by it.
            styles.push(
                ".ren-data-grid__header-cell-down-arrow-button-container { visibility: hidden }"
            );

            styles.push(".ren-data-grid__cell.ren-h { cursor: pointer }");
        }
        else if (visualisation.showColumnHeaderDownArrows) {

            styles.push(
                ".ren-h { padding-right: calc(1.5rem + var(--ren-cell-added-padding-right, 0px)) }"
            );
        }
        else {

            styles.push(".ren-data-grid__header-cell-down-arrow-button-container { display: none }");
        }

        if (visualisation.style) {

            styles.push(` { ${visualisation.style} }`);
        }

        gridSetStylesheet.updateIfChanged(styles);
    };

    Ren.Messages.Events.visualisationSettingsChanged.handle(changedVisualisation => {

        if (changedVisualisation.visualisationSettingsGroup !== visualisation.visualisationSettingsGroup) return;

        updateStylesheet();
    });

    updateStylesheet();

    return {
        updateStylesheet
    };
};
