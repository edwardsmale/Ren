/**
 * Function to add 'create visualisation' items to the context menu.
 */
Ren.ContextMenuItems_DataGridCreateVisualisationMenuItems = (
    contextMenu,
    dataGridGuid,
    dataGridCellSelection,
    visualisation,
    tabularData) => {

    // The most rows whose dates are read for their granularity.  More are sampled.
    const MAX_DATE_PERIOD_ROWS = 10000;

    const createAdHocVisualisation = (visualisationTypeName, dataGridGuid, popupReuseId) => {

        Ren.Messages.Requests.createAdHocVisualisation.notify(
            dataGridGuid,
            visualisationTypeName,
            popupReuseId,
            {}
        );
    };

    /**
     * Adds 'create visualisation' items to the context menu for the given cell.  These items allow
     * the user to create a visualisation based on the data in the grid.
     */
    const addCreateVisualisationMenuItems = (cell) => {

        // Detect the granularity of the selected date column once, lazily, the first time a
        // Date/value chart submenu item asks whether it should be visible.  This is memoised for
        // the selection so the per-item checks don't repeat the work.
        let detectedDatePeriod;
        let detectedDatePeriodComputed = false;
        let detectedDateHeading;

        // The selected columns' profiles, the charts they can be drawn as, and those suggested
        // for them.
        let columnProfiles;
        let chartChoices;
        let chartSuggestions;

        // The selection the above were worked out for.  The items are added once, and kept for
        // every time the menu is opened, whatever is selected then.
        let memoisedSelectionKey = null;

        /**
         * Forgets what was worked out for the selection, where another is selected since.
         */
        const forgetIfSelectionChanged = () => {

            const selectionType = dataGridCellSelection.selectionType();

            // Selected cells are charted from their own rows, and whole columns from every row.
            // The rows are told apart by the selection's version rather than listed, as listing a
            // million of them for each item asked takes a while.
            const selectionKey = JSON.stringify([
                selectionType,
                dataGridCellSelection.getSelectedColumnIdsOrHeadings(),
                selectionType === "column" ? null : dataGridCellSelection.getSelectionVersion()
            ]);

            if (selectionKey === memoisedSelectionKey) return;

            memoisedSelectionKey = selectionKey;
            detectedDatePeriod = undefined;
            detectedDatePeriodComputed = false;
            detectedDateHeading = undefined;
            columnProfiles = undefined;
            chartChoices = undefined;
            chartSuggestions = undefined;
        };

        const getDetectedDatePeriod = () => {

            forgetIfSelectionChanged();

            if (detectedDatePeriodComputed) return detectedDatePeriod;

            detectedDatePeriodComputed = true;
            detectedDatePeriod = null;

            // Detection is restricted to the selected columns whatever the selection type: a chart
            // begotten from part of a column, or from arbitrary cells, is built on just those
            // cells, so a date column elsewhere in the grid is not one it could plot.
            let selectedColumns = dataGridCellSelection.getSelectedColumnIdsOrHeadings();

            // Columns of names alone are charted by their row counts, which the detector needs
            // as a value column to find the date column beside them.
            const RowCount = Ren.DateValueChart_RowCount;

            if (RowCount.getCountedColumn(tabularData, selectedColumns) !== null) {
                selectedColumns = selectedColumns.concat(RowCount.COUNT_COLUMN);
            }

            const { inputData } = Ren.VisualisationInputDataHelper.getInputData(
                tabularData,
                visualisation
            );

            if (!inputData || inputData.length === 0) return detectedDatePeriod;

            const { dateHeading, error } =
                Ren.AdHocDataSource_ColumnDetector.detectColumns(inputData, selectedColumns);

            if (error || !dateHeading) return detectedDatePeriod;

            // The detector falls back on a column of text, which a chart is not grouped by.  The
            // column's own rows are looked at, as a grid's group rows hold no dates.
            const dateColumnIndex = tabularData.columnResolver.getColumnIndex(dateHeading);
            const dateColumns = Ren.DateValueChart_InputColumns.getDateColumns(tabularData);

            if (!dateColumns.some(dateColumn => dateColumn.columnIndex === dateColumnIndex)) {
                return detectedDatePeriod;
            }

            detectedDateHeading = dateHeading;

            // The granularity is read from a sample of the rows where there are many, as reading
            // a million dates keeps the menu from opening.
            const dates = Ren.CreateDateValueChart_PrepareData.getDates(
                Ren.ArrayUtils.sampleEvenly(inputData, MAX_DATE_PERIOD_ROWS),
                dateHeading
            );

            if (dates.length > 0) {

                detectedDatePeriod = Ren.DatePeriodDetector.detectDatePeriod(dates).datePeriod;

                return detectedDatePeriod;
            }

            // The rows the grid is showing are grouped, and a date column aggregates to nothing on
            // a group row, so they say nothing about the granularity - which would leave every
            // option showing, including ones finer than the data (By Day over quarterly dates).
            // The column itself still holds the dates those groups were built from, and they are
            // the dates the chart will bin.
            detectedDatePeriod = Ren.DatePeriodDetector.detectDatePeriodForColumn(
                tabularData,
                dateHeading
            );

            return detectedDatePeriod;
        };

        /**
         * If the source grid's second-outermost grouping groups by the detected date column,
         * returns the calc function name it groups by (e.g. "date-month-start"), so that clicking
         * "Date/value chart" directly produces a chart with matching granularity instead of always
         * defaulting to "By Day".
         */
        const getExistingDateGroupCalcFunction = () => {

            getDetectedDatePeriod();

            if (!detectedDateHeading) return null;

            const dateColumnIndex = tabularData.columnResolver.getColumnIndex(detectedDateHeading);

            if (dateColumnIndex == null) return null;

            const dataGroupingSettings =
                Ren.DataGroupingSettingsSource.getActiveDataGroupingSettings(visualisation);

            const secondOutermostGrouping =
                dataGroupingSettings?.groupings?.secondToLastGrouping();

            if (!secondOutermostGrouping) return null;

            const positionInGrouping =
                secondOutermostGrouping.groupByColumnIndexes.indexOf(dateColumnIndex);

            if (positionInGrouping === -1) return null;

            return secondOutermostGrouping.groupByCalcFunctions?.[positionInGrouping]?.name ?? null;
        };

        /**
         * Gets the columns the source grid's second-outermost grouping aggregates other than by
         * adding them up or averaging them, or with respect to another column, as their numbers
         * aren't a quantity of each row: IDs it counts, say, or a month's total on each of its
         * rows.
         */
        const getNonQuantityColumns = () => {

            const dataGroupingSettings =
                Ren.DataGroupingSettingsSource.getActiveDataGroupingSettings(visualisation);

            const columns = dataGroupingSettings?.groupings?.secondToLastGrouping()?.columns;

            if (!columns) return [];

            return Object.keys(columns).filter(columnIdOrHeading => {

                const settings = columns[columnIdOrHeading];
                const aggregationType = settings?.aggregationType;

                if (settings?.aggregateWithRespectToColumn) return true;

                return aggregationType != null
                    && aggregationType !== Ren.AggregationTypeEnum.Sum
                    && aggregationType !== Ren.AggregationTypeEnum.Average;
            });
        };

        /**
         * Gets the date period a chart over the selection's dates is grouped by unless one is
         * picked: the grid's own where it groups by one, or else the dates' granularity, so that
         * quarterly dates aren't drawn as a spike on the first day of each quarter.
         */
        const getDefaultDateGroupCalcFunction = () => {

            const detectedPeriod = getDetectedDatePeriod();

            const detectedPeriodCalcFunction = detectedPeriod > Ren.DatePeriodEnum.Day
                ? Ren.DatePeriodDetector.getCalcFunctionForPeriod(detectedPeriod)
                : null;

            return getExistingDateGroupCalcFunction()
                ?? detectedPeriodCalcFunction
                ?? "date-day-start";
        };

        // A grouping option only makes sense if it is at, or coarser than, the data's own
        // granularity - e.g. monthly data can be grouped by month/quarter/year but not by day.
        // If the period can't be detected, fall open and show every option.
        const isDateGroupCalcFunctionApplicable = (dateGroupCalcFunction) => {

            const detectedPeriod = getDetectedDatePeriod();

            if (detectedPeriod === null) return true;

            const optionPeriod = Ren.DatePeriodDetector.getPeriodForCalcFunction(
                dateGroupCalcFunction
            );

            return optionPeriod >= detectedPeriod;
        };

        const hasDetectedDateColumn = () => {

            getDetectedDatePeriod();

            return !!detectedDateHeading;
        };

        /**
         * Creates a chart from the selected columns, or from the selected cells as an ad hoc
         * chart, with the given options (see Ren.CreateDateValueChartCreator).
         */
        const createChart = (options) => {

            if (dataGridCellSelection.selectionType() === "column") {

                Ren.CreateDateValueChartCreator.createColumnBasedDateValueChart(
                    visualisation,
                    tabularData,
                    dataGridCellSelection,
                    options
                );
            }
            else {

                Ren.Messages.Requests.createAdHocVisualisation.notify(
                    dataGridGuid,
                    "Chart",
                    null,
                    options
                );
            }
        };

        /**
         * Creates a word cloud of the selected columns, or of the selected cells as an ad hoc word
         * cloud, with any further settings for it.
         */
        const createWordCloud = (visualisationOptions) => {

            if (dataGridCellSelection.selectionType() === "column") {

                Ren.CreateWordCloudCreator.createColumnBasedWordCloud(
                    visualisation,
                    tabularData,
                    dataGridCellSelection,
                    visualisationOptions
                );
            }
            else {

                Ren.Messages.Requests.createAdHocVisualisation.notify(
                    dataGridGuid,
                    "WordCloud",
                    null,
                    { visualisationOptions }
                );
            }
        };

        const createDateValueChartWithPeriod = (dateGroupCalcFunction) =>
            createChart({ dateGroupCalcFunction });

        const XAxisType = Ren.DateValueChart_SlotAxis.XAxisType;

        /**
         * Creates one of the charts the selection can be drawn as (see
         * Ren.DateValueChart_ChartChoices), with any further settings for the chart.  One drawn
         * across dates is grouped as clicking "Date/value chart" groups it.
         */
        const createChartAs = (chartChoice, visualisationOptions) => {

            if (chartChoice.xAxisType === XAxisType.Date) {

                createChart({
                    dateGroupCalcFunction: getDefaultDateGroupCalcFunction(),
                    visualisationOptions
                });

                return;
            }

            createChart({
                xAxisType: chartChoice.xAxisType,

                // An ad hoc chart's data name their columns by heading.
                xColumn: dataGridCellSelection.selectionType() === "column"
                    ? chartChoice.columnKey
                    : chartChoice.heading,

                visualisationOptions
            });
        };

        const getAllChartChoices = () => {

            forgetIfSelectionChanged();

            if (!chartChoices) {

                getDetectedDatePeriod();

                // A histogram is offered only of a column with as many values as one is
                // suggested of.
                chartChoices = Ren.DateValueChart_ChartChoices.getChartChoicesForData(
                    tabularData,
                    dataGridCellSelection.getSelectedColumnIdsOrHeadings(),
                    detectedDateHeading ?? null
                ).filter(chartChoice => chartChoice.xAxisType !== XAxisType.Number
                    || hasHistogramRows(chartChoice.columnKey));
            }

            return chartChoices;
        };

        const isColumnSelection = () => dataGridCellSelection.selectionType() === "column";

        const getColumnProfiles = () => {

            forgetIfSelectionChanged();

            if (!columnProfiles) {

                // A chart of selected cells is drawn from the rows the grid shows, and one of
                // whole columns from the data source's own.
                const gridRows = isColumnSelection()
                    ? null
                    : Ren.VisualisationInputDataHelper.getInputData(tabularData, visualisation)
                        .inputData ?? [];

                columnProfiles = Ren.DateValueChart_ChartSuggestions.getColumnProfilesForData(
                    tabularData,
                    dataGridCellSelection.getSelectedColumnIdsOrHeadings(),
                    gridRows,
                    getNonQuantityColumns()
                );
            }

            return columnProfiles;
        };

        // Gets a value indicating whether a selected column has enough values for a histogram.
        const hasHistogramRows = (columnKey) => {

            const profile = getColumnProfiles()
                .find(columnProfile => columnProfile.key === columnKey);

            return !!profile && Ren.DateValueChart_ChartSuggestions.hasHistogramRows(profile);
        };

        const getChartSuggestions = () => {

            forgetIfSelectionChanged();

            if (!chartSuggestions) {

                chartSuggestions = Ren.DateValueChart_ChartSuggestions.getChartSuggestionsForData(
                    tabularData,
                    getColumnProfiles(),
                    !isColumnSelection(),
                    getExistingDateGroupCalcFunction()
                );
            }

            return chartSuggestions;
        };

        /**
         * Creates one of the charts suggested for the selection (see
         * Ren.DateValueChart_ChartSuggestions), with any further settings for the chart.
         */
        const createSuggestedChart = (suggestion, visualisationOptions) => {

            const isOfColumns = isColumnSelection();

            if (suggestion.visualisationTypeName === "WordCloud") {

                createWordCloud(visualisationOptions);
                return;
            }
            const columnResolver = tabularData.columnResolver;

            // An ad hoc chart's data name their columns by heading, and count rows by themselves.
            const options = Ren.DateValueChart_ChartSuggestions.getCreateOptions(
                suggestion,
                columnKey => isOfColumns
                    ? columnKey
                    : columnResolver.getColumnHeading(columnResolver.getColumnIndex(columnKey)),
                isOfColumns ? Ren.DateValueChart_RowCount.COUNT_COLUMN : null
            );

            options.visualisationOptions = {

                ...options.visualisationOptions,
                ...visualisationOptions
            };

            createChart(options);
        };

        const getChartChoices = (xAxisType) =>
            getAllChartChoices().filter(chartChoice => chartChoice.xAxisType === xAxisType);

        // A chart drawn across dates is offered where the selection holds them, or where it can be
        // drawn as nothing else, as an all-time chart.
        const isDateValueChartOffered = () => hasDetectedDateColumn()
            || (getChartChoices(XAxisType.Category).length === 0
                && getChartChoices(XAxisType.Number).length === 0);

        /**
         * Builds the Create menu item for a bar chart or histogram: clicked, it is drawn across the
         * first of the selected columns it can be, and where there are several, its submenu offers
         * each.
         */
        const buildChartAcrossMenuItem = (text, id, xAxisType, title) => ({
            text,
            id,
            title,
            visible: () => dataGridCellSelection.areMultipleCellsSelected()
                && getChartChoices(xAxisType).length > 0,
            action: () => createChartAs(getChartChoices(xAxisType)[0]),
            get submenu() {

                const choices = getChartChoices(xAxisType);

                return choices.length > 1
                    ? choices.map(chartChoice => ({
                        text: chartChoice.heading,
                        action: () => createChartAs(chartChoice)
                    }))
                    : undefined;
            }
        });

        const datePeriodMenuItems = [
            {
                text: "By second",
                id: "create-visualisation-date-value-chart-second",
                visible: () => isDateGroupCalcFunctionApplicable("date-second-start"),
                action: () => createDateValueChartWithPeriod("date-second-start")
            },
            {
                text: "By minute",
                id: "create-visualisation-date-value-chart-minute",
                visible: () => isDateGroupCalcFunctionApplicable("date-minute-start"),
                action: () => createDateValueChartWithPeriod("date-minute-start")
            },
            {
                text: "By 15 minutes",
                id: "create-visualisation-date-value-chart-quarter-hour",
                visible: () => isDateGroupCalcFunctionApplicable("date-quarter-hour-start"),
                action: () => createDateValueChartWithPeriod("date-quarter-hour-start")
            },
            {
                text: "By hour",
                id: "create-visualisation-date-value-chart-hour",
                visible: () => isDateGroupCalcFunctionApplicable("date-hour-start"),
                action: () => createDateValueChartWithPeriod("date-hour-start")
            },
            {
                text: "By day",
                id: "create-visualisation-date-value-chart-day",
                visible: () => isDateGroupCalcFunctionApplicable("date-day-start"),
                action: () => createDateValueChartWithPeriod("date-day-start")
            },
            {
                text: "By week",
                id: "create-visualisation-date-value-chart-week",
                visible: () => isDateGroupCalcFunctionApplicable("date-week-start"),
                action: () => createDateValueChartWithPeriod("date-week-start")
            },
            {
                text: "By month",
                id: "create-visualisation-date-value-chart-month",
                visible: () => isDateGroupCalcFunctionApplicable("date-month-start"),
                action: () => createDateValueChartWithPeriod("date-month-start")
            },
            {
                text: "By quarter",
                id: "create-visualisation-date-value-chart-quarter",
                visible: () => isDateGroupCalcFunctionApplicable("date-quarter-start"),
                action: () => createDateValueChartWithPeriod("date-quarter-start")
            },
            {
                text: "By year",
                id: "create-visualisation-date-value-chart-year",
                visible: () => isDateGroupCalcFunctionApplicable("date-year-start"),
                action: () => createDateValueChartWithPeriod("date-year-start")
            }
        ];

        contextMenu.addMenuItems(cell, [{
            section: "Create",
            text: "Create",
            id: "create-visualisation",
            submenu: [
                {
                    text: "Suggested charts...",
                    id: "create-visualisation-chart-browser",
                    title: "Shows a preview of each chart that suits the selected data, to pick one",
                    visible: () => dataGridCellSelection.areMultipleCellsSelected()
                        && getChartSuggestions().length > 0,
                    action: () => Ren.DateValueChart_ChartBrowser.show(
                        getChartSuggestions(),
                        createSuggestedChart
                    )
                },
                Ren.MENU_SEPARATOR,
                {
                    text: () => hasDetectedDateColumn() ? "Date/value chart" : "Chart",
                    id: "create-visualisation-date-value-chart",
                    title: "Draws the selected values over their dates",
                    visible: () => dataGridCellSelection.areMultipleCellsSelected()
                        && isDateValueChartOffered(),
                    action: () => createDateValueChartWithPeriod(getDefaultDateGroupCalcFunction()),

                    // Selected columns holding no dates make an all-time chart, with no period to
                    // choose.  The renderer drops an item whose submenu is all hidden, so there is
                    // none rather than one of hidden items.
                    get submenu() {

                        return hasDetectedDateColumn() ? datePeriodMenuItems : undefined;
                    }
                },
                buildChartAcrossMenuItem(
                    "Bar chart",
                    "create-visualisation-bar-chart",
                    XAxisType.Category,
                    "Draws a bar for each of a column's values"
                ),
                buildChartAcrossMenuItem(
                    "Histogram",
                    "create-visualisation-histogram",
                    XAxisType.Number,
                    "Counts the rows whose number in a column falls in each bin"
                ),
                {
                    text: "Word cloud",
                    id: "create-visualisation-word-cloud",
                    visible: () => dataGridCellSelection.areMultipleCellsSelected(),
                    action: () => createWordCloud()
                },
                Ren.MENU_SEPARATOR,
                {
                    text: "Key/value grid",
                    id: "create-visualisation-key-value-grid",
                    visible: () => dataGridCellSelection.areMultipleCellsSelected(),
                    action: () => {

                        createAdHocVisualisation("KeyValueGrid", dataGridGuid, null);
                    }
                },
                Ren.MENU_SEPARATOR,
                {
                    text: "Grid",
                    id: "create-visualisation-grid",
                    visible: () => dataGridCellSelection.areMultipleCellsSelected(),
                    action: () => {

                        createAdHocVisualisation("GridSet", dataGridGuid, null);
                    }
                },
                {
                    text: "Filter module",
                    id: "create-visualisation-filter-module",
                    action: () => {

                        Ren.CreateFilterModuleCreator.createFilterModule(visualisation);
                    }
                },
                {
                    text: "Tabbed module",
                    id: "create-visualisation-tabbed-module",
                    action: () => {

                        // Open the module's popup at the point the menu was right-clicked.
                        const clickPosition = Ren.LastRightClickPosition;

                        Ren.VisualisationCreator.createVisualisation({
                            visualisationTypeName: "TabbedModule",
                            title: "Tabbed Module",
                            isPopup: true,
                            fillAvailableSpace: true,
                            clientSide: true,
                            tabbedModuleTabId: visualisation.tabbedModuleTabId ?? null,
                            popupLeft: clickPosition ? clickPosition.x : null,
                            popupTop: clickPosition ? clickPosition.y : null,
                            tabs: [{
                                headerHtml: "<h2>Tab 1</h2>",
                                contentHtml: "",
                                tabContentGuid: Ren.RandomUtils.generateRandomClassName("tab-content")
                            }]
                        });
                    }
                }
            ]
        }]);
    };

    return {
        addCreateVisualisationMenuItems
    };
};
