/**
 * Puts a date/value chart's rows into the bins it draws, by date or by the slots of a category or
 * number column, and chooses which of them its date range leaves drawn.
 */
Ren.DateValueChart_GroupingBins = (() => {

    /**
     * Creates a function that gets the date a row is binned by, or null where it has none.
     */
    const createRawDateReader = ({ dateHeading, hasDateColumn }, slots) => {

        if (slots) {

            // Each slot is drawn at a day of its own (see Ren.DateValueChart_SlotAxis).
            return (row) => {

                const slotIndex = slots.getSlotIndex(row);

                if (slotIndex === null) return null;

                return Ren.DateValueChart_SlotAxis.getSlotDate(slotIndex);
            };
        }

        if (hasDateColumn) return (row) => row[dateHeading];

        return () => Ren.DateValueChart_GroupingEntries.NO_DATE_VALUE;
    };

    /**
     * Groups inputData rows by binned date, in the insertion order of the input.  Each group holds
     * its rows, and - where the data is split - those rows keyed by their split value.
     */
    const groupRowsByDate = (inputData, groupingEntry, keptSplitValues, slots) => {

        const { compiledBinFunction, splitColumnKey } = groupingEntry;
        const getRawDate = createRawDateReader(groupingEntry, slots);
        const groups = new Map();
        const groupOrder = [];

        // A bin function is passed only the date, so each distinct date is binned once rather than
        // once per row.  A date whose bin is null maps to null.
        const groupByRawDate = new Map();

        for (let i = 0; i < inputData.length; i++) {

            const row = inputData[i];
            const rawDate = getRawDate(row);

            if (rawDate == null) continue;

            let group = groupByRawDate.get(rawDate);

            if (group === undefined) {

                // Every bin the rows hold is made, whatever the chart's date range; which of them
                // are drawn is settled once they are known (see selectBinKeysInRange).
                const binnedDate = compiledBinFunction
                    ? compiledBinFunction(rawDate, null, null, null, null)
                    : rawDate;

                group = null;

                if (binnedDate != null) {

                    const key = String(binnedDate);

                    group = groups.get(key);

                    if (!group) {

                        group = {
                            binnedDate,
                            rows: [],
                            rowsBySplitValue: splitColumnKey ? new Map() : null
                        };

                        groups.set(key, group);
                        groupOrder.push(key);
                    }
                }

                groupByRawDate.set(rawDate, group);
            }

            if (group === null) continue;

            // A split group's rows are only ever aggregated a split value at a time, so they are
            // held under those values rather than twice over.
            if (!splitColumnKey) {

                group.rows.push(row);
                continue;
            }

            const splitValue = Ren.DateValueChart_SeriesSplit.readSplitValue(
                row,
                splitColumnKey,
                keptSplitValues
            );

            const splitRows = group.rowsBySplitValue.get(splitValue);

            if (splitRows) {
                splitRows.push(row);
            }
            else {

                group.rowsBySplitValue.set(splitValue, [row]);
            }
        }

        // Slots are drawn in their own order, which is not the order the rows come in.
        if (slots) groupOrder.sort();

        return { groups, groupOrder };
    };

    /**
     * Applies the per-row calculation functions to a copy of each input row.  The row itself stands
     * in for rowVals.  The rows are copied because inputData is cached and shared.
     */
    const applyDataRowCalcFunctions = (inputData, dataRowCalcFunctions) => {

        const result = [];

        for (let i = 0; i < inputData.length; i++) {

            const row = inputData[i];
            const newRow = {};

            for (const key in row) {

                if (!Object.prototype.hasOwnProperty.call(row, key)) continue;

                newRow[key] = row[key];
            }

            for (let c = 0; c < dataRowCalcFunctions.length; c++) {

                const calculatedColumn = dataRowCalcFunctions[c];
                const keys = calculatedColumn.keys;

                // The column's value sits under whichever of its keys the row is keyed by; a
                // calculation adding a column of its own has no value under any of them.
                let currentValue = undefined;

                for (let k = 0; k < keys.length; k++) {

                    if (newRow[keys[k]] === undefined) continue;

                    currentValue = newRow[keys[k]];
                    break;
                }

                try {

                    const newValue = calculatedColumn.compiledCalcFunction(
                        currentValue,
                        newRow,
                        null,
                        null,
                        null
                    );

                    for (let k = 0; k < keys.length; k++) {
                        newRow[keys[k]] = newValue;
                    }
                }
                catch (e) {

                    Ren.GlobalErrorHandler.logError(
                        "[DateValueChartGroupingApplyer] Error applying data row calcFunction " +
                        "for '" + keys[0] + "':",
                        e
                    );
                }
            }

            result.push(newRow);
        }

        return result;
    };

    /**
     * Gets what a grouping makes of a data set before it is binned: the rows with their data
     * row calculations made, the dates they cover, and the series the split column asks for.
     *
     * Held apart from the bins, as coarsening the bins to fit the chart does not change any of
     * it, and the calculations are over every row.
     */
    const getCalculatedRows = (inputData, groupingEntry) => {

        const key = groupingEntry.groupingSignature;

        return Ren.DateValueChart_DataCache.readOrBuild(inputData, "calculatedRows", key, () => {

            const { dateHeading, hasDateColumn, valueHeadings } = groupingEntry;
            const { splitColumnKey, splitTopValueCount } = groupingEntry;
            const dataRowCalcFunctions = groupingEntry.dataRowCalcFunctions;

            // Done first, so everything below - the split's values and the aggregation alike -
            // sees the calculated rows rather than the raw ones.
            const calculatedRows = dataRowCalcFunctions
                ? applyDataRowCalcFunctions(inputData, dataRowCalcFunctions)
                : inputData;

            // A histogram's bins are worked out from the rows its value filters keep.
            const slotAxis = groupingEntry.slotAxis;
            const rows = Ren.DateValueChart_ChartFilter.applyEntrySettings(
                calculatedRows,
                groupingEntry.chartFilter
            );

            // Ranked by the first value column over every row, so the date range does not change
            // which values have a series of their own.  A split keeping every value still keeps
            // no more than the legend can show, as a column of thousands of values would
            // otherwise make thousands of series in every bin, only for the legend to drop them.
            const keptSplitValues = splitColumnKey
                ? Ren.DateValueChart_SeriesSplit.getTopValues(
                    rows,
                    splitColumnKey,
                    valueHeadings[0],
                    splitTopValueCount
                        || Ren.DateValueChart_SeriesLimit.getMostShown(hasDateColumn)
                )
                : null;

            const splitValues = splitColumnKey
                ? Ren.DateValueChart_SeriesSplit.collectValues(
                    rows,
                    splitColumnKey,
                    keptSplitValues
                )
                : null;

            return {
                rows,
                keptSplitValues,
                splitValues,
                slots: slotAxis ? buildSlots(rows, groupingEntry) : null,
                seriesColumns: splitColumnKey
                    ? Ren.DateValueChart_SeriesSplit.buildSeriesColumns(
                        valueHeadings,
                        splitValues,
                        dateHeading,
                        groupingEntry.splitColumn
                    )
                    : null,

                // Taken from the calculated rows, so a range relative to the last date in the
                // data counts back from the dates as the chart itself reads them.
                dataExtent: hasDateColumn
                    ? Ren.DateValueChart_DateRange.getDataExtent(rows, dateHeading)
                    : null,

                // Where the data's last date stops covering, for excludePartialPeriods.
                sourcePeriod: hasDateColumn
                    ? Ren.DatePeriodDetector.detectDatePeriodForRows(rows, dateHeading)
                    : null
            };
        });
    };

    /**
     * Creates a function that gets the value a category is ranked by from its rows, which is that
     * of the chart's first value column, or gets null where the chart has none.
     */
    const createCategoryRanker = ({ valueHeadings, columns }) => {

        const heading = valueHeadings[0];

        if (heading === undefined) return null;

        const aggregationType = columns[heading]?.aggregationType ?? null;

        return (rows) => Ren.DateValueChart_GroupingRowAggregation.aggregateColumn(
            rows,
            heading,
            aggregationType,
            null
        );
    };

    /**
     * Gets the slots a chart drawn across a category or number column bins its rows into.  The
     * categories are ranked by their first value column, aggregated as the chart aggregates it.
     */
    const buildSlots = (rows, groupingEntry) => {

        const slotAxis = groupingEntry.slotAxis;
        const SlotAxis = Ren.DateValueChart_SlotAxis;

        if (SlotAxis.isHistogramType(slotAxis.type)) {

            return SlotAxis.buildNumberSlots(
                rows,
                slotAxis.columnKey,
                slotAxis.binWidth,
                slotAxis.range
            );
        }

        return SlotAxis.buildCategorySlots(
            rows,
            slotAxis.columnKey,
            slotAxis.categoryOrder,
            createCategoryRanker(groupingEntry),
            slotAxis.range,
            { limit: slotAxis.categoryLimit, isOtherShown: slotAxis.isOtherCategoryShown }
        );
    };

    /**
     * Gets a grouping's bins over every row it is given, with no date range applied: each bin
     * with the rows that fall in it, beside what getCalculatedRows made of those rows.
     *
     * Held per data set, grouping and bin period, as a date range chooses among these bins
     * rather than changing them, so panning and zooming a chart reads the bins it already has.
     */
    const getBins = (inputData, groupingEntry) => {

        const key = groupingEntry.groupingSignature + "|" + groupingEntry.binFunctionName;

        return Ren.DateValueChart_DataCache.readOrBuild(inputData, "bins", key, () => {

            const calculated = getCalculatedRows(inputData, groupingEntry);
            const grouped = groupRowsByDate(
                calculated.rows,
                groupingEntry,
                calculated.keptSplitValues,
                calculated.slots
            );

            return {
                rows: calculated.rows,
                splitValues: calculated.splitValues,
                seriesColumns: calculated.seriesColumns,
                dataExtent: calculated.dataExtent,
                sourcePeriod: calculated.sourcePeriod,
                groups: grouped.groups,
                groupOrder: grouped.groupOrder,
                slots: calculated.slots,

                // Filled in as each bin is first drawn, so a chart zoomed into a month of ten
                // years of data aggregates that month alone.
                aggregatedByKey: new Map()
            };
        });
    };

    /**
     * Gets the keys of the bins a resolved range leaves drawn, in the order the rows made them.
     */
    const selectBinKeysInRange = (bins, resolvedDateRange) => {

        const groupOrder = bins.groupOrder;

        if (!resolvedDateRange) return groupOrder;

        const groups = bins.groups;
        const selected = [];

        for (let g = 0; g < groupOrder.length; g++) {

            const key = groupOrder[g];

            // The range is snapped to the bin boundaries, so a bin falls wholly inside it or
            // wholly outside, and the rows behind the bin need not be tested one by one.
            const isShown = Ren.DateValueChart_DateRange.includes(
                resolvedDateRange,
                groups.get(key).binnedDate
            );

            if (isShown) selected.push(key);
        }

        return selected;
    };

    /**
     * Records on the entry what its bins say about the data - the series the split found, and the
     * dates a relative range works out to - and gets the keys of the bins left drawn.
     */
    const selectBinKeys = (bins, groupingEntry) => {

        groupingEntry.seriesColumns = bins.seriesColumns;

        // A slot axis has no dates for a range to choose among.
        if (groupingEntry.slotAxis) {

            const slots = bins.slots;

            groupingEntry.slotLabels = slots?.labels ?? [];
            groupingEntry.slotValues = slots?.values ?? null;
            groupingEntry.slotOtherIndex = slots?.otherIndex ?? null;
            groupingEntry.slotCategoryCount = slots?.categoryCount ?? null;
            groupingEntry.slotBinWidth = slots?.binWidth ?? null;
            groupingEntry.slotFirstEdge = slots?.firstEdge ?? null;
            groupingEntry.slotValueExtent = slots?.valueExtent ?? null;
            groupingEntry.slotKeptValues = slots?.keptValues ?? null;
            groupingEntry.slotFullExtent = slots?.fullExtent ?? null;
            groupingEntry.slotShownExtent = slots?.shownExtent ?? null;
            groupingEntry.slotStep = slots?.step ?? null;
            groupingEntry.resolvedDateRange = null;

            return bins.groupOrder;
        }

        const DateRange = Ren.DateValueChart_DateRange;

        groupingEntry.resolvedDateRange = DateRange.excludePartialPeriods(
            DateRange.resolveFromExtent(
                bins.dataExtent,
                groupingEntry.binPeriod,
                groupingEntry.dateRange
            ),
            bins.dataExtent,
            bins.sourcePeriod,
            groupingEntry.binPeriod,
            {
                leading: groupingEntry.excludePartialLeadingPeriod,
                trailing: groupingEntry.excludePartialTrailingPeriod
            }
        );

        return selectBinKeysInRange(bins, groupingEntry.resolvedDateRange);
    };

    return {
        getBins,
        selectBinKeys,
        selectBinKeysInRange
    };
})();
