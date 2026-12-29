/**
 * Redraws the visualisations other than grids when the rows of their data source are changed (see
 * Ren.DataSourceRowUpdates).  A grid redraws itself (see Ren.DataGridDataChanges).
 */
Ren.VisualisationDataChanges = (() => {

    const showsData = (visualisation, dataSourceUri, change) =>
        visualisation.isRendered &&
        !visualisation.isDestroyed &&
        visualisation.visualisationTypeName !== "GridSet" &&
        visualisation.dataSourceUri === dataSourceUri &&
        (!visualisation.dataTabIndex ||
            Number(visualisation.dataTabIndex) === change.dataTabIndex);

    /**
     * Redraws in place those that can be, and draws the others again with their old content on show
     * meanwhile.
     */
    const redraw = (dataSourceUri, change) => {

        Ren.VisualisationCollection.getVisualisations()
            .filter(visualisation => showsData(visualisation, dataSourceUri, change))
            .forEach(visualisation => {

                if (visualisation.redrawForDataChange?.()) return;

                visualisation.recreate(null, { keepUntilRendered: true });
            });
    };

    return {
        redraw
    };
})();
