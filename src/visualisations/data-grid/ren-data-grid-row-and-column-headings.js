/**
 * The strips of row and column headings around a data grid, which its grid set's
 * showRowAndColumnHeadings setting shows.
 *
 * Report settings used to save the setting with the grid state too, and both had to match.  That
 * value is no longer saved, but is still read where the grid set has none saved of its own.
 */
Ren.DataGridRowAndColumnHeadings = (() => {

    /**
     * The grid sets whose setting has been decided since they were created, by an older grid state
     * or by the user, which drawing them again doesn't undo.
     */
    const decidedVisualisations = new WeakSet();

    const areShown = (visualisation) => !!visualisation.showRowAndColumnHeadings;

    /**
     * Shows the headings, or hides them.
     */
    const toggle = (visualisation) => {

        decidedVisualisations.add(visualisation);
        visualisation.showRowAndColumnHeadings = !areShown(visualisation);

        Ren.VisualisationSettingsSynchroniser.commitChange(visualisation);
    };

    /**
     * Gives a grid set the setting saved with an older grid state, unless it has one saved of its
     * own.  isSettingsLoad is for settings loaded into a grid already on the page.
     */
    const applyFromGridState = (visualisation, savedGridState, isSettingsLoad) => {

        const savedValue = savedGridState.showRowAndColumnHeadings;

        if (savedValue === undefined || savedValue === null) return;
        if (!isSettingsLoad && decidedVisualisations.has(visualisation)) return;

        const savedProperties = Ren.ReportSettings_VisualisationPropertiesCollection.getProperties(
            Ren.VisualisationPropertiesTransformer.getVisualisationKey(visualisation)
        );

        if (savedProperties?.showRowAndColumnHeadings !== undefined) return;

        decidedVisualisations.add(visualisation);

        if (areShown(visualisation) === !!savedValue) return;

        visualisation.showRowAndColumnHeadings = !!savedValue;

        // A grid being created commits its settings once it has been drawn.
        if (isSettingsLoad) Ren.VisualisationSettingsSynchroniser.commitChange(visualisation);
    };

    return {
        areShown,
        toggle,
        applyFromGridState
    };
})();
