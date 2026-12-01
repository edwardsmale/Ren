Ren.CreateWordCloudCreator = (() => {

    /**
     * Gets a value indicating whether a word cloud of the given columns is drawn from the source
     * grid's data rows: where the rows the grid shows, its group rows, hold no words in the word
     * column, as it isn't one of the columns grouped by.
     */
    const isDrawnFromDataRows = (sourceDataGridVisualisation, sourceTabularData, columns) => {

        const { inputData } = Ren.VisualisationInputDataHelper.getInputData(
            sourceTabularData,
            sourceDataGridVisualisation
        );

        const detected = Ren.WordCloud_ColumnDetector.detectColumns(
            inputData,
            { selectedColumns: columns },
            sourceTabularData,
            sourceTabularData.columnResolver
        );

        return typeof detected !== "string"
            && !Ren.CreateWordCloud_PrepareData.hasWords(inputData, detected.wordHeading);
    };

    /**
     * Creates a word cloud based on the selected columns in a data grid.  The selected
     * columns should include one string column (words) and one numeric column (counts).
     *
     * In contrast to an ad hoc word cloud, this chart will update as the grid is filtered.
     * Where the grid's group rows hold no words, it is drawn from the data rows behind them, in a
     * settings group of its own filtered as the grid is, as a chart begotten from the grid is.
     * visualisationOptions are any further settings for it (see Ren.VisualisationCreator).
     */
    const createColumnBasedWordCloud = (
        sourceDataGridVisualisation,
        sourceTabularData,
        dataGridCellSelection,
        visualisationOptions
    ) => {

        const columns = dataGridCellSelection.getSelectedColumnIdsOrHeadings();

        // The grid set creates per-tab settings groups (e.g. "group[0]", "group[1]"), so use the
        // active DataGrid's actual group so the filterChanged event handler matches correctly.
        const source = Ren.DataGroupingSettingsSource.fromVisualisation(sourceDataGridVisualisation);

        const dataRowOptions =
            isDrawnFromDataRows(sourceDataGridVisualisation, sourceTabularData, columns)
                ? {
                    dataGroupingSettingsGroup: Ren.BegottenVisualisationSettingsGroupProvider
                        .getSettingsGroup(sourceDataGridVisualisation, "WordCloud"),
                    filterGroup: source.filterGroup,
                    ignoreSqlGroupByDirectives: true
                }
                : null;

        Ren.VisualisationCreator.createVisualisation({
            dataSourceUri: sourceDataGridVisualisation.dataSourceUri,
            sqlFilename: sourceDataGridVisualisation.sqlFilename,
            dataGroupingSettingsGroup: source.dataGroupingSettingsGroup,
            visualisationTypeName: "WordCloud",
            isPopup: true,
            selectedColumns: columns,
            sourceVisualisation: sourceDataGridVisualisation,
            dataTabIndex: source.dataTabIndex,
            dataTabGroup: source.dataTabGroup,
            ...dataRowOptions,
            ...visualisationOptions
        });
    };

    return {
        createColumnBasedWordCloud
    };
})();
