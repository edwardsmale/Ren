/**
 * Compiles the date/value chart's own dataGroupingSettings into the grouping entry that
 * Ren.DateValueChart_GroupingApplyer applies to its data.
 */
Ren.DateValueChart_GroupingCompiler = (() => {

    const ALL_TIME_BIN_FUNCTION = "date-day-start";

    // What the bins of a chart drawn across a category or number column are held under, in place
    // of a bin function's name.
    const SLOT_BIN_FUNCTION = "x-slot";

    /**
     * A chart's date range is the one setting its bins do not depend on - it chooses among
     * them - and it lives on the date grouping entry, so it is left out of the signature the
     * bins are held under (see Ren.DateValueChart_DataCache).
     */
    const withoutDateRange = (key, value) => key === "dateRange" ? undefined : value;

    /**
     * Gets what a data set's bins depend on, as a string to hold them under: the grouping
     * settings bar the date range, and the columns the chart reads them through.
     */
    const getGroupingSignature = (chartDataGroupingSettings, dateHeading, valueHeadings) =>
        JSON.stringify(chartDataGroupingSettings, withoutDateRange) +
        "|" + dateHeading +
        "|" + (valueHeadings ? valueHeadings.join("\u0001") : "");

    /**
     * Compiles a function's spec, or gets null, logging the error, where it doesn't compile.  The
     * description names the function in the error.
     */
    const compileFunction = (spec, paras, description) => {

        try {

            return Ren.FormatFunctions.createFunction(spec, paras);
        }
        catch (e) {

            Ren.GlobalErrorHandler.logError(
                `[DateValueChartGroupingApplyer] Error compiling ${description}:`,
                e
            );

            return null;
        }
    };

    /**
     * Compiles a column's calcFunction specs into a single function applying them in order, or null
     * where none of them compiles.  The label names the column in any compilation error.
     */
    const compileCalcFunctionChain = (calcFunction, label, paras) => {

        if (!calcFunction) return null;

        const specs = Ren.ArrayUtils.ensureArray(calcFunction);
        const fns = [];

        for (let k = 0; k < specs.length; k++) {

            const fn = compileFunction(specs[k], paras, `calcFunction for '${label}'`);

            if (fn) fns.push(fn);
        }

        if (fns.length === 0) return null;

        if (fns.length === 1) return fns[0];

        return ((capturedFns) => (value, rowVals) => {

            let v = value;

            for (let k = 0; k < capturedFns.length; k++) {
                v = capturedFns[k](v, rowVals, null, null, null);
            }

            return v;
        })(fns);
    };

    /**
     * Compiles the calculation functions the chart applies to each data row before aggregating,
     * from the dataRows section of its settings.  As in the grid, each row is calculated and then
     * aggregated.  Each column's calculated value is written back under every key that names it.
     *
     * @returns {Array|null} One entry of { keys, compiledCalcFunction } per calculated column, or
     *     null where no column has one.
     */
    const initDataRowCalcFunctions = (chartDataGroupingSettings, columnResolver, paras) => {

        const columns = chartDataGroupingSettings?.dataRows?.columns;

        if (!columns) return null;

        const dataRowCalcFunctions = [];

        for (const columnIdOrHeading in columns) {

            if (!Object.prototype.hasOwnProperty.call(columns, columnIdOrHeading)) continue;

            const compiledCalcFunction = compileCalcFunctionChain(
                columns[columnIdOrHeading]?.calcFunction,
                columnIdOrHeading,
                paras
            );

            if (!compiledCalcFunction) continue;

            const keys = [columnIdOrHeading];
            const columnIndex = columnResolver
                ? columnResolver.getColumnIndex(columnIdOrHeading)
                : null;

            if (columnIndex !== null && columnIndex !== undefined && columnIndex !== -1) {

                const alternativeKeys = [
                    columnResolver.getColumnIdOrHeading(columnIndex),
                    columnResolver.getColumnHeading(columnIndex)
                ];

                for (let k = 0; k < alternativeKeys.length; k++) {

                    if (alternativeKeys[k] && keys.indexOf(alternativeKeys[k]) === -1) {
                        keys.push(alternativeKeys[k]);
                    }
                }
            }

            dataRowCalcFunctions.push({ keys, compiledCalcFunction });
        }

        return dataRowCalcFunctions.length > 0 ? dataRowCalcFunctions : null;
    };

    /**
     * Re-keys an entry's column settings by column ID or heading, as the rows are keyed, along
     * with the columns they are aggregated with respect to.  Charts once keyed them by heading,
     * which left a column whose ID differs from its heading, such as the hidden __Count column,
     * unconfigured: summed, with no calc or format function.  A key that names no column, or
     * whose column already has settings under its own key, is left as it is.
     */
    const keyColumnsAsRows = (entry, columnResolver) => {

        const columns = entry?.columns;

        if (!columns || !columnResolver) return;

        const toRowKey = (columnIdOrHeading) => {

            const columnIndex = columnResolver.getColumnIndex(columnIdOrHeading);

            return columnIndex == null
                ? columnIdOrHeading
                : columnResolver.getColumnIdOrHeading(columnIndex) ?? columnIdOrHeading;
        };

        let isRekeyed = false;
        const rekeyed = {};

        for (const key in columns) {

            if (!Object.prototype.hasOwnProperty.call(columns, key)) continue;

            const settings = columns[key];
            const withRespectTo = settings?.aggregateWithRespectToColumn;

            if (withRespectTo != null && toRowKey(withRespectTo) !== withRespectTo) {
                settings.aggregateWithRespectToColumn = toRowKey(withRespectTo);
            }

            const rowKey = toRowKey(key);

            if (rowKey !== key && !Object.prototype.hasOwnProperty.call(columns, rowKey)) {

                rekeyed[rowKey] = settings;
                isRekeyed = true;
            }
            else {

                rekeyed[key] = settings;
            }
        }

        if (isRekeyed) entry.columns = rekeyed;
    };

    /**
     * Gets the column the data is split by, as { heading, format }, or null where it isn't split.
     */
    const getSplitColumn = (chartDataGroupingSettings, columnResolver, columnFormats) => {

        const columnIndex = Ren.DateValueChart_SeriesSplit.getSplitColumnIndex(
            chartDataGroupingSettings,
            columnResolver
        );

        if (columnIndex == null || !columnResolver) return null;

        return {
            heading: columnResolver.getColumnHeading(columnIndex),
            format: columnFormats?.[columnIndex] ?? null
        };
    };

    /**
     * Gets the headings of the columns to aggregate: every column configured in the grouping, not
     * just the selected value columns, so a post-aggregation calc function can reference sibling
     * columns via rowVals, as in the grid.  Unconfigured value columns are appended (defaulting to
     * Sum).  A column configured only with a format function is not aggregated unless it is one of
     * the value columns.
     */
    const getAggregationHeadings = (columns, valueHeadings, dateHeading, slotAxis) => {

        const configuredHeadings = Object.keys(columns);
        const aggregationHeadings = [];

        for (let i = 0; i < configuredHeadings.length; i++) {

            // The date column carries the group's binned date, so it is never aggregated, even
            // where the source grid's settings configure it; that would overwrite the date with
            // null.
            if (configuredHeadings[i] === dateHeading) continue;
            if (slotAxis && configuredHeadings[i] === slotAxis.columnKey) continue;

            const colSettings = columns[configuredHeadings[i]] || {};

            if (colSettings.aggregationType == null
                && colSettings.aggregateWithRespectToColumn == null
                && !colSettings.calcFunction) continue;

            aggregationHeadings.push(configuredHeadings[i]);
        }

        for (let i = 0; i < valueHeadings.length; i++) {

            if (aggregationHeadings.indexOf(valueHeadings[i]) === -1) {
                aggregationHeadings.push(valueHeadings[i]);
            }
        }

        return aggregationHeadings;
    };

    /**
     * Compiles each aggregated column's settings: its aggregationType and post-aggregation
     * calcFunction.
     */
    const compileColumns = (columns, aggregationHeadings, paras) => {

        const compiledColumns = {};

        for (let i = 0; i < aggregationHeadings.length; i++) {

            const heading = aggregationHeadings[i];
            const colSettings = columns[heading] || {};

            compiledColumns[heading] = {
                aggregationType: colSettings.aggregationType ?? null,
                aggregateWithRespectToColumn: colSettings.aggregateWithRespectToColumn ?? null,
                compiledCalcFunction:
                    compileCalcFunctionChain(colSettings.calcFunction, heading, paras)
            };
        }

        return compiledColumns;
    };

    /**
     * Gets the function a chart's rows are binned by, as { name, spec }, spec being null where they
     * are binned without one.
     */
    const getBinFunction = (dateEntry, slotAxis, isAllTime) => {

        if (slotAxis) return { name: SLOT_BIN_FUNCTION, spec: null };

        if (isAllTime) {
            return { name: ALL_TIME_BIN_FUNCTION, spec: { name: ALL_TIME_BIN_FUNCTION } };
        }

        return {
            name: Ren.DerivedDataGroupingSettings.getGroupByCalcFunctionName(dateEntry) || "",
            spec: dateEntry.groupByCalcFunctions?.[0] ?? null
        };
    };

    /**
     * Prepares a compiled grouping entry from the chart's own grouping settings.
     *
     * @param {Object} chartDataGroupingSettings - The chart's own dataGroupingSettings (plain
     *   settings object).
     * @param {string} dateHeading - Heading of the date column (as detected by the chart), or
     *   what the rows are grouped under in its place where the chart has none.
     * @param {string[]} valueHeadings - Headings of value columns to aggregate.
     * @param {Object} columnResolver - Resolves column IDs and headings to column indexes.
     * @param {Object} paras - The containing report's parameters, for the functions to use.
     * @param {Array} columnFormats - The data's column formats by column index, which name a split
     *   series of a Boolean or numeric column by its column too.
     * @param {Object} slotAxis - Where the chart is drawn across a category or number column
     *   rather than dates, its settings (see Ren.DateValueChart_SlotAxis.getSlotAxisSettings),
     *   whose slots the rows are binned into in place of dates.
     * @param {Object} chartFilter - What the chart is filtered by (see
     *   Ren.DateValueChart_ChartFilter.getEntrySettings), applied to the rows before any grouping.
     * @returns {Object|null} A compiled grouping entry ready for applyGrouping, or null if no valid
     *   settings.
     */
    const initGroupingEntry = (
        chartDataGroupingSettings, dateHeading, valueHeadings, columnResolver, paras, columnFormats,
        slotAxis, chartFilter
    ) => {

        // The saved settings name their columns alone, so the indexes are rebuilt from the names.
        Ren.DateValueChart_GroupingEntries.resolveColumnIndexes(
            chartDataGroupingSettings,
            columnResolver,
            dateHeading
        );

        const aggregationEntry =
            Ren.DateValueChart_GroupingEntries.getAggregationEntry(chartDataGroupingSettings);

        if (!aggregationEntry) return null;

        keyColumnsAsRows(aggregationEntry, columnResolver);

        // A chart without a date column is drawn as an all-time chart, its rows all given one date.
        const dateEntry = slotAxis
            ? null
            : Ren.DateValueChart_GroupingEntries.getDateEntry(chartDataGroupingSettings);

        const hasDateColumn = !!dateEntry;

        // A further grouping level splits the data into a series per value of its column (see
        // Ren.DateValueChart_SeriesSplit).  Rows are keyed by column ID or heading, which is the
        // form the split entry names its column in, so the rows can be read by it directly.
        const splitColumnKey = Ren.DateValueChart_SeriesSplit.getDrawnSplitColumnKey(
            chartDataGroupingSettings,
            columnResolver,
            slotAxis?.type
        );

        const splitColumn = splitColumnKey
            ? getSplitColumn(chartDataGroupingSettings, columnResolver, columnFormats)
            : null;

        // Compile the bin function (e.g. date-month-start) for the date column.  An all-time chart
        // bins by day, so a date range can still choose among its dates, and its drawn bins are
        // then merged into one (see GroupingBinAggregation.mergeBins).
        // A slot axis bins each row into its slot's day itself (see GroupingBins).
        const isAllTime = !slotAxis && (
            !hasDateColumn ||
            Ren.DateValueChart_GroupingApplyer.isAllTimeCalcFunction(
                Ren.DerivedDataGroupingSettings.getGroupByCalcFunctionName(dateEntry)
            )
        );

        const binFunction = getBinFunction(dateEntry, slotAxis, isAllTime);

        const columns = aggregationEntry.columns || {};

        const aggregationHeadings = getAggregationHeadings(
            columns,
            valueHeadings,
            dateHeading,
            slotAxis
        );

        return {
            dateHeading,
            hasDateColumn,
            compiledBinFunction: binFunction.spec
                ? compileFunction(binFunction.spec, paras, "bin function")
                : null,
            valueHeadings,
            aggregationHeadings,
            columns: compileColumns(columns, aggregationHeadings, paras),
            splitColumnKey,
            splitColumn,
            splitTopValueCount:
                Ren.DateValueChart_SeriesSplit.getTopValueCount(chartDataGroupingSettings),

            // The chart's own client-side date filter, and the period its bins are aligned to,
            // which is what the filter snaps to so no bin is drawn from part of a period.
            binPeriod: isAllTime || slotAxis
                ? Ren.DatePeriodEnum.Day
                : Ren.DateValueChart_GroupingApplyer.getBinPeriod(chartDataGroupingSettings),
            isAllTime,
            slotAxis: slotAxis ?? null,
            chartFilter: chartFilter ?? null,
            dateRange: dateEntry?.dateRange ?? null,
            excludePartialLeadingPeriod: !!dateEntry?.excludePartialLeadingPeriod,
            excludePartialTrailingPeriod: !!dateEntry?.excludePartialTrailingPeriod,

            // What the bins this entry makes are held under, the bin function named separately
            // as coarsening changes it without the settings changing (see GroupingBins.getBins).
            groupingSignature: getGroupingSignature(
                chartDataGroupingSettings,
                dateHeading,
                valueHeadings
            ) + "|" + (splitColumn?.format ?? "") + (slotAxis ? "|" + JSON.stringify(slotAxis) : "")
                + (chartFilter ? "|" + JSON.stringify(chartFilter) : ""),
            binFunctionName: binFunction.name,

            // Applied to each row before any grouping, as the grid applies its own data row
            // calculations before aggregating.
            dataRowCalcFunctions: initDataRowCalcFunctions(
                chartDataGroupingSettings,
                columnResolver,
                paras
            ),

            // Filled in by applyGrouping, which is where the data itself says which values the
            // split column actually holds: the series the aggregated rows carry a column for.
            seriesColumns: null,

            // Filled in by applyGrouping too: a relative range ("the last 12 months") only names
            // dates once the rows it filters are in hand.
            resolvedDateRange: null,

            // Filled in by applyGrouping for an all-time entry: the dates its one row covers.
            allTimeExtent: null,

            // Filled in by applyGrouping for a slot axis: what each slot is labelled with, and
            // the width of a histogram's bins and the least and greatest values binned.
            slotLabels: null,
            slotValues: null,
            slotOtherIndex: null,
            slotCategoryCount: null,
            slotBinWidth: null,
            slotFirstEdge: null,
            slotValueExtent: null,
            slotKeptValues: null,
            slotFullExtent: null,
            slotShownExtent: null,
            slotStep: null
        };
    };

    /**
     * Coarsens a compiled entry's bins by one period, hours to days and so on.  Returns false where
     * the entry bins by no date period at all, or by the coarsest there is.
     */
    const coarsenBinPeriod = (groupingEntry) => {

        const period = groupingEntry.binPeriod;

        // A slot axis's slots are not dates, so there is no coarser period to bin them by.
        if (groupingEntry.slotAxis) return false;

        if (period == null || period >= Ren.DatePeriodEnum.Year) return false;

        const calcFunctionName = Ren.DatePeriodDetector.getCalcFunctionForPeriod(period + 1);

        if (!calcFunctionName) return false;

        const compiledBinFunction = compileFunction(
            { name: calcFunctionName },
            undefined,
            `coarsened bin function '${calcFunctionName}'`
        );

        if (!compiledBinFunction) return false;

        groupingEntry.binPeriod = period + 1;
        groupingEntry.compiledBinFunction = compiledBinFunction;
        groupingEntry.binFunctionName = calcFunctionName;

        return true;
    };

    return {
        coarsenBinPeriod,
        initGroupingEntry
    };
})();
