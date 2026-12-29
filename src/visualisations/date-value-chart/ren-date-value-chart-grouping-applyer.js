/**
 * Applies the date/value chart's own dataGroupingSettings to a flat inputData array.
 * Groups rows by the date column (with an optional bin function such as date-month-start),
 * then aggregates value columns per group, whether or not the source was already grouped by date.
 *
 * Ren.DateValueChart_GroupingCompiler compiles the settings into a grouping entry,
 * Ren.DateValueChart_GroupingBins puts the rows into bins, and
 * Ren.DateValueChart_GroupingBinAggregation makes the rows that are drawn from them.
 */
Ren.DateValueChart_GroupingApplyer = (() => {

    const ALL_TIME_CALC_FUNCTION = "date-all-time";

    /**
     * Gets a value indicating whether a date-grouping calc function puts every date in one group.
     */
    const isAllTimeCalcFunction = (calcFunctionName) => calcFunctionName === ALL_TIME_CALC_FUNCTION;

    /**
     * Gets a value indicating whether a compiled entry draws no dates: an all-time chart's one
     * point, or a chart drawn across a category or number column, for which the features that are
     * only of dates are left off.
     */
    const hasNoDates = (groupingEntry) => !!groupingEntry?.isAllTime || !!groupingEntry?.slotAxis;

    /**
     * Gets the chart grouping's date entry, or null where the chart has no date column.
     */
    const getDateEntry = (chartDataGroupingSettings) =>
        Ren.DateValueChart_GroupingEntries.getDateEntry(chartDataGroupingSettings);

    /**
     * Gets the date period the chart's own grouping bins by (e.g. Month for date-month-start),
     * or undefined if there is no grouping or its bin function is not a date-grouping function.
     */
    const getBinPeriod = (chartDataGroupingSettings) => {

        const binFunctionName = Ren.DerivedDataGroupingSettings.getGroupByCalcFunctionName(
            getDateEntry(chartDataGroupingSettings)
        );

        return binFunctionName
            ? Ren.DatePeriodDetector.getPeriodForCalcFunction(binFunctionName)
            : undefined;
    };

    const initGroupingEntry = (
        chartDataGroupingSettings, dateHeading, valueHeadings, columnResolver, paras, columnFormats,
        slotAxis, chartFilter
    ) => Ren.DateValueChart_GroupingCompiler.initGroupingEntry(
        chartDataGroupingSettings,
        dateHeading,
        valueHeadings,
        columnResolver,
        paras,
        columnFormats,
        slotAxis,
        chartFilter
    );

    /**
     * Gets how many periods the chart would draw for the given bins: the axis ticks every period
     * between the first bin and the last, not only the bins with data in them, so daily data
     * binned by the minute is a tick a minute across its whole range.
     */
    const countPeriodsDrawn = (bins, binKeys, binPeriod) => {

        const periodMs = Ren.DateValueChartCalculator.getSubDayPeriodMilliseconds(binPeriod);

        if (periodMs === null || binKeys.length < 2) return binKeys.length;

        let minTime = Infinity;
        let maxTime = -Infinity;

        for (let i = 0; i < binKeys.length; i++) {

            const time = Ren.DateValueChart_DateRange.toTime(
                bins.groups.get(binKeys[i]).binnedDate
            );

            if (time < minTime) minTime = time;
            if (time > maxTime) maxTime = time;
        }

        if (!isFinite(minTime) || !isFinite(maxTime)) return binKeys.length;

        return Math.max(binKeys.length, Math.floor((maxTime - minTime) / periodMs) + 1);
    };

    /**
     * Gets a chart's bins and the keys of those selectKeys leaves drawn, as { bins, binKeys },
     * coarsening the bins a period at a time until there are no more points than a chart can draw.
     */
    const getBinsWithinPointLimit = (inputData, groupingEntry, selectKeys) => {

        const maxPoints = Ren.CreateDateValueChart_PrepareData.MAX_DATA_POINTS;

        let bins = Ren.DateValueChart_GroupingBins.getBins(inputData, groupingEntry);
        let binKeys = selectKeys(bins, groupingEntry);

        // All time draws a single point however finely its dates are binned, and a slot axis holds
        // itself to the slots it can draw (see Ren.DateValueChart_SlotAxis).
        if (hasNoDates(groupingEntry)) return { bins, binKeys };

        // Counted before any bin is aggregated, so a draw that is about to be coarsened away
        // costs no more than the binning, which is kept anyway.
        while (
            countPeriodsDrawn(bins, binKeys, groupingEntry.binPeriod) > maxPoints &&
            Ren.DateValueChart_GroupingCompiler.coarsenBinPeriod(groupingEntry)
        ) {

            bins = Ren.DateValueChart_GroupingBins.getBins(inputData, groupingEntry);
            binKeys = selectKeys(bins, groupingEntry);
        }

        return { bins, binKeys };
    };

    /**
     * Gets the rows a chart draws from its bins: one for them all where it is an all-time chart, or
     * else one per bin.
     */
    const aggregate = (bins, groupingEntry, binKeys) => groupingEntry.isAllTime
        ? Ren.DateValueChart_GroupingBinAggregation.mergeBins(bins, groupingEntry, binKeys)
        : Ren.DateValueChart_GroupingBinAggregation.aggregateBins(bins, groupingEntry, binKeys);

    /**
     * Groups inputData rows by binned date, aggregating value columns per group.
     * Returns one aggregated row per date group, in the insertion order of the input.
     * Where the chart's grouping settings split the data (a grouping level outside the date one),
     * each date group is aggregated once per value of the split column, written out as a column
     * per series.  The series are recorded on the grouping entry.
     *
     * @param {Array} inputData - Flat array of row objects keyed by column heading.
     * @param {Object} groupingEntry - Compiled grouping entry from initGroupingEntry.
     * @returns {Array} One aggregated row per date group.
     */
    const applyGrouping = (inputData, groupingEntry) => {

        const bins = Ren.DateValueChart_GroupingBins.getBins(inputData, groupingEntry);
        const binKeys = Ren.DateValueChart_GroupingBins.selectBinKeys(bins, groupingEntry);

        return aggregate(bins, groupingEntry, binKeys);
    };

    /**
     * Applies the grouping, coarsening its bins a period at a time until the chart is left with no
     * more points than it can draw.  The coarsening is made on the compiled entry and not on the
     * chart's settings, so narrowing the date range brings the finer bins back.
     */
    const applyGroupingWithinPointLimit = (inputData, groupingEntry) => {

        const { bins, binKeys } = getBinsWithinPointLimit(
            inputData,
            groupingEntry,
            Ren.DateValueChart_GroupingBins.selectBinKeys
        );

        return aggregate(bins, groupingEntry, binKeys);
    };

    /**
     * Gets the chart's rows for the year before each period it draws, each dated to the period it
     * is compared with.  A day or a week is compared with the one 52 weeks before, so that it falls
     * on the same day of the week, and a longer period with the same one a year before.  A period
     * with no data a year before is left out.  Call it after the entry is applied, so that it
     * compares the periods drawn.
     */
    const getPreviousYearRows = (inputData, groupingEntry) => {

        if (hasNoDates(groupingEntry)) return [];

        const bins = Ren.DateValueChart_GroupingBins.getBins(inputData, groupingEntry);
        const toDate = value => value instanceof Date
            ? value
            : Ren.DateUtils.parseDateTimeUniversal(value, true);
        const keysByDay = new Map();

        for (let g = 0; g < bins.groupOrder.length; g++) {

            const key = bins.groupOrder[g];
            const date = toDate(bins.groups.get(key).binnedDate);

            if (date) keysByDay.set(Ren.DateUtils.toSortableDate(date), key);
        }

        const shownKeys = Ren.DateValueChart_GroupingBins.selectBinKeysInRange(
            bins,
            groupingEntry.resolvedDateRange
        );

        const isWeekAligned = groupingEntry.binPeriod <= Ren.DatePeriodEnum.Week;
        const rows = [];

        for (let g = 0; g < shownKeys.length; g++) {

            const binnedDate = bins.groups.get(shownKeys[g]).binnedDate;
            const date = toDate(binnedDate);

            if (!date) continue;

            const earlier = new Date(date.getTime());

            if (isWeekAligned) {
                earlier.setDate(earlier.getDate() - 364);
            }
            else {

                earlier.setFullYear(earlier.getFullYear() - 1);
            }

            const earlierKey = keysByDay.get(Ren.DateUtils.toSortableDate(earlier));

            if (earlierKey === undefined) continue;

            // A copy, as the aggregated row is held for the earlier period's own draw.
            const row = Object.assign({}, aggregate(bins, groupingEntry, [earlierKey])[0]);

            row[groupingEntry.dateHeading] = binnedDate;
            rows.push(row);
        }

        return rows;
    };

    /**
     * Gets the most each split series reaches over every date, by series heading, as the series are
     * ranked by.  Taken at the period the whole date range would be drawn at, rather than the one
     * the current draw uses, so that zooming does not reorder the series.  Call it before the
     * entry is applied, as applying coarsens the entry to the range drawn.
     */
    const getSplitSeriesMaxes = (inputData, groupingEntry) => {

        const key = groupingEntry.groupingSignature + "|" + groupingEntry.binFunctionName;

        return Ren.DateValueChart_DataCache.readOrBuild(inputData, "splitSeriesMaxes", key, () => {

            // Coarsened on a copy, so the entry itself keeps the settings' period.
            const entry = Object.assign({}, groupingEntry);

            const { bins, binKeys } =
                getBinsWithinPointLimit(inputData, entry, ({ groupOrder }) => groupOrder);

            return Ren.DateValueChart_SeriesSplit.getSeriesMaxes(
                aggregate(bins, entry, binKeys),
                bins.seriesColumns
            );
        });
    };

    /**
     * Gets the period a chart's bins are drawn at: the one its settings name, unless the data was
     * too fine to fit in one chart and was coarsened for this draw.
     */
    const getEffectiveBinPeriod = (props) =>
        props?.binPeriod ?? getBinPeriod(props?.visualisation?.chartDataGroupingSettings);

    /**
     * Prepares a compiled grouping entry from a chart's settings, as initGroupingEntry does, drawn
     * across the category or number column it names, if any, and filtered by its value filters.
     * Null where the chart has no grouping settings or its data no column resolver.
     */
    const initChartGroupingEntry = (visualisation, tabularData, dateHeading, valueHeadings) => {

        const columnResolver = tabularData?.columnResolver;

        if (!visualisation.chartDataGroupingSettings || !columnResolver) return null;

        const slotAxis = Ren.DateValueChart_SlotAxis.getSlotAxisSettings(visualisation, columnResolver);

        return initGroupingEntry(
            visualisation.chartDataGroupingSettings,
            dateHeading,
            valueHeadings,
            columnResolver,
            Ren.ReportInputParameters.getInputParameters(visualisation.containingReport),
            tabularData.ColumnModelFormats,
            slotAxis,
            Ren.DateValueChart_ChartFilter.getEntrySettings(
                visualisation,
                columnResolver,
                slotAxis,
                valueHeadings
            )
        );
    };

    /**
     * Copies onto the chart's props what a compiled grouping entry decided of what is drawn: its
     * date range and bins, whether it has dates, its slot axis and its value filters.  A null
     * entry clears them.
     */
    const setEntryProps = (props, groupingEntry) => {

        props.chartDateRange = groupingEntry?.resolvedDateRange ?? null;
        props.binPeriod = groupingEntry?.binPeriod;
        props.isAllTime = hasNoDates(groupingEntry);
        props.slotAxis = Ren.DateValueChart_SlotAxis.getSlotAxisProps(groupingEntry);
        props.chartFilter = Ren.DateValueChart_ChartFilter.getProps(groupingEntry);
        props.allTimeExtent = groupingEntry?.allTimeExtent ?? null;
    };

    // The other modules are called as they are needed, as they can come after this one in the
    // bundle.
    return {
        ALL_TIME_CALC_FUNCTION,
        isAllTimeCalcFunction,
        hasNoDates,
        getBinPeriod,
        getEffectiveBinPeriod,
        initGroupingEntry,
        initChartGroupingEntry,
        setEntryProps,
        applyGrouping,
        applyGroupingWithinPointLimit,
        getPreviousYearRows,
        getSplitSeriesMaxes,
        aggregateRows: (rows, groupingEntry, binnedDate) =>
            Ren.DateValueChart_GroupingRowAggregation.aggregateRows(
                rows,
                groupingEntry,
                binnedDate
            ),
        getAggregatedRows: (aggregatedRow, heading) =>
            Ren.DateValueChart_GroupingBinAggregation.getAggregatedRows(aggregatedRow, heading),
        addOtherSeriesColumns: (aggregatedRows, groupingEntry, otherSeries) =>
            Ren.DateValueChart_GroupingBinAggregation.addOtherSeriesColumns(
                aggregatedRows,
                groupingEntry,
                otherSeries
            )
    };
})();
