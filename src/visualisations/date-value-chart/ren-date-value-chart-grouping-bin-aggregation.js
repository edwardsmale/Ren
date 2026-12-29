/**
 * Aggregates a date/value chart's bins (see Ren.DateValueChart_GroupingBins) into the rows it
 * draws, one per bin, or one for them all where it is an all-time chart, and adds the values of its
 * "Other" series to them.
 */
Ren.DateValueChart_GroupingBinAggregation = (() => {

    // Each aggregated row's bin, so what was aggregated into a row can be found from it.
    const binsByAggregatedRow = new WeakMap();

    /**
     * Aggregates one bin over the rows of each of the split's values, so that a post-aggregation
     * calc function sees the sibling values of the same series.
     */
    const aggregateSplitBin = (group, groupingEntry, bins) => {

        const seriesColumns = bins.seriesColumns;
        const splitValues = bins.splitValues;
        const aggregatedBySplitValue = new Map();

        for (let s = 0; s < splitValues.length; s++) {

            const splitValue = splitValues[s];
            const splitRows = group.rowsBySplitValue.get(splitValue) || [];

            aggregatedBySplitValue.set(
                splitValue,
                Ren.DateValueChart_GroupingRowAggregation.aggregateRows(
                    splitRows,
                    groupingEntry,
                    group.binnedDate
                )
            );
        }

        const aggregatedRow = {};
        aggregatedRow[groupingEntry.dateHeading] = group.binnedDate;

        for (let c = 0; c < seriesColumns.length; c++) {

            const seriesColumn = seriesColumns[c];
            const aggregated = aggregatedBySplitValue.get(seriesColumn.splitValue);
            aggregatedRow[seriesColumn.heading] = aggregated[seriesColumn.valueHeading];
        }

        return aggregatedRow;
    };

    /**
     * Aggregates one bin into a row, from which the bin can then be found.
     */
    const aggregateBin = (group, groupingEntry, bins) => {

        const isSplit = !!groupingEntry.splitColumnKey;

        const aggregatedRow = isSplit
            ? aggregateSplitBin(group, groupingEntry, bins)
            : Ren.DateValueChart_GroupingRowAggregation.aggregateRows(
                group.rows,
                groupingEntry,
                group.binnedDate
            );

        binsByAggregatedRow.set(aggregatedRow, {
            group,
            seriesColumns: isSplit ? bins.seriesColumns : null
        });

        return aggregatedRow;
    };

    /**
     * Gets the rows aggregated into one of an aggregated row's columns, with the heading their
     * values are under, as { rows, valueHeading }, or null where the row was not aggregated here.
     * A split series' column was aggregated from its split value's rows alone.
     */
    const getAggregatedRows = (aggregatedRow, heading) => {

        const bin = binsByAggregatedRow.get(aggregatedRow);

        if (!bin || Ren.DateValueChart_OtherSeries.isOtherHeading(heading)) return null;

        if (!bin.seriesColumns) return { rows: bin.group.rows, valueHeading: heading };

        for (let i = 0; i < bin.seriesColumns.length; i++) {

            const seriesColumn = bin.seriesColumns[i];

            if (seriesColumn.heading !== heading) continue;

            return {
                rows: bin.group.rowsBySplitValue.get(seriesColumn.splitValue) || [],
                valueHeading: seriesColumn.valueHeading
            };
        }

        return null;
    };

    /**
     * Aggregates the rows of the series an unsplit chart's "Other" series gathers, each column's
     * values pooled as its own aggregation would read them, under the first column's aggregation.
     */
    const aggregateGatheredColumns = (rows, groupingEntry, gatheredHeadings) => {

        const firstConfig = groupingEntry.columns[gatheredHeadings[0]];
        const aggregationType = firstConfig?.aggregationType;
        const isOrdered = Ren.AggregationTypeEnum.IsOrdered(aggregationType);
        const pooledRows = [];

        for (let h = 0; h < gatheredHeadings.length; h++) {

            const heading = gatheredHeadings[h];
            const withRespectToColumn =
                groupingEntry.columns[heading]?.aggregateWithRespectToColumn;
            const columnRows = isOrdered
                ? rows
                : Ren.DateValueChart_GroupingRowAggregation.getRowsForAggregation(
                    rows,
                    withRespectToColumn
                );

            for (let r = 0; r < columnRows.length; r++) {

                pooledRows.push({
                    value: columnRows[r][heading],
                    order: isOrdered && withRespectToColumn
                        ? columnRows[r][withRespectToColumn]
                        : null
                });
            }
        }

        return Ren.DateValueChart_GroupingRowAggregation.aggregateColumn(
            pooledRows,
            "value",
            aggregationType,
            isOrdered && firstConfig?.aggregateWithRespectToColumn ? "order" : null
        );
    };

    /**
     * Aggregates one bin's rows for an "Other" series: those of its gathered split values together
     * where the data is split, or those of its gathered columns where not.
     */
    const aggregateOtherSeries = (bin, groupingEntry, otherSeries) => {

        const group = bin.group;

        if (!bin.seriesColumns) {

            return aggregateGatheredColumns(
                group.rows,
                groupingEntry,
                otherSeries.gatheredHeadings
            );
        }

        const pooledRows = [];

        for (let c = 0; c < bin.seriesColumns.length; c++) {

            const seriesColumn = bin.seriesColumns[c];

            if (otherSeries.gatheredHeadings.indexOf(seriesColumn.heading) === -1) continue;

            const splitRows = group.rowsBySplitValue.get(seriesColumn.splitValue);

            if (splitRows) Ren.ArrayUtils.pushAll(pooledRows, splitRows);
        }

        const aggregated = Ren.DateValueChart_GroupingRowAggregation.aggregateRows(
            pooledRows,
            groupingEntry,
            group.binnedDate
        );

        return aggregated[otherSeries.sourceHeading];
    };

    // Sums the gathered series' values in a row the chart did not aggregate itself.
    const sumGatheredValues = (row, gatheredHeadings) => {

        let total = null;

        for (let h = 0; h < gatheredHeadings.length; h++) {

            const value = Ren.TextUtils.parseFloat(row[gatheredHeadings[h]]);

            if (value !== null && !isNaN(value)) total = (total ?? 0) + value;
        }

        return total;
    };

    // Each bin's "Other" series values, held by what they gather, as the bins are kept.
    const otherValuesByGroup = new WeakMap();

    /**
     * Gets copies of aggregated rows with a column added for each "Other" series, under its
     * heading, of what the series it gathers aggregate to together.  A row with nothing to
     * aggregate holds zero, so that it is not dropped as missing a value.
     *
     * @param {Array} aggregatedRows - The rows from applyGrouping, or the chart's input rows where
     *     it has no grouping of its own, in which case the gathered values are summed.
     * @param {Array} otherSeries - One { heading, sourceHeading, gatheredHeadings } per series.
     */
    const addOtherSeriesColumns = (aggregatedRows, groupingEntry, otherSeries) => {

        const result = new Array(aggregatedRows.length);

        for (let i = 0; i < aggregatedRows.length; i++) {

            const row = aggregatedRows[i];
            const bin = groupingEntry ? binsByAggregatedRow.get(row) : undefined;
            const copy = Object.assign({}, row);

            let cachedValues = null;

            if (bin) {

                cachedValues = otherValuesByGroup.get(bin.group);

                if (!cachedValues) {

                    cachedValues = new Map();
                    otherValuesByGroup.set(bin.group, cachedValues);
                }

                binsByAggregatedRow.set(copy, bin);
            }

            for (let k = 0; k < otherSeries.length; k++) {

                const other = otherSeries[k];
                let value;

                if (bin) {

                    const cacheKey =
                        other.heading + "\u0002" + other.gatheredHeadings.join("\u0002");

                    value = cachedValues.get(cacheKey);

                    if (value === undefined) {

                        value = aggregateOtherSeries(bin, groupingEntry, other);
                        cachedValues.set(cacheKey, value);
                    }
                }
                else {

                    value = sumGatheredValues(row, other.gatheredHeadings);
                }

                copy[other.heading] = value ?? 0;
            }

            result[i] = copy;
        }

        return result;
    };

    /**
     * Gets one aggregated row per bin, taking the bins already aggregated as they stand and
     * keeping the ones it works out for the next draw.
     */
    const aggregateBins = (bins, groupingEntry, binKeys) => {

        const aggregatedByKey = bins.aggregatedByKey;
        const result = new Array(binKeys.length);

        for (let g = 0; g < binKeys.length; g++) {

            const key = binKeys[g];
            let aggregatedRow = aggregatedByKey.get(key);

            if (aggregatedRow === undefined) {

                aggregatedRow = aggregateBin(bins.groups.get(key), groupingEntry, bins);
                aggregatedByKey.set(key, aggregatedRow);
            }

            result[g] = aggregatedRow;
        }

        return result;
    };

    /**
     * Builds what mergeBins gets for a set of bins: the aggregated row and the dates it covers, or
     * null where there are no bins.
     */
    const buildMergedBin = (bins, groupingEntry, binKeys) => {

        if (binKeys.length === 0) return null;

        const splitColumnKey = groupingEntry.splitColumnKey;
        const group = {
            binnedDate: null,
            rows: [],
            rowsBySplitValue: splitColumnKey ? new Map() : null
        };

        const appendSplitRows = (splitRows, splitValue) => {

            const mergedRows = group.rowsBySplitValue.get(splitValue);

            if (mergedRows) {
                Ren.ArrayUtils.pushAll(mergedRows, splitRows);
            }
            else {

                group.rowsBySplitValue.set(splitValue, splitRows.slice());
            }
        };

        let firstDate = null;
        let lastDate = null;

        for (let g = 0; g < binKeys.length; g++) {

            const binGroup = bins.groups.get(binKeys[g]);
            const binnedDate = binGroup.binnedDate;

            if (firstDate === null || binnedDate < firstDate) firstDate = binnedDate;
            if (lastDate === null || binnedDate > lastDate) lastDate = binnedDate;

            if (splitColumnKey) {
                binGroup.rowsBySplitValue.forEach(appendSplitRows);
            }
            else {

                Ren.ArrayUtils.pushAll(group.rows, binGroup.rows);
            }
        }

        group.binnedDate = Ren.DateUtils.toSortableStartOfYear(firstDate);

        return {
            aggregatedRow: aggregateBin(group, groupingEntry, bins),
            extent: {
                from: firstDate,
                toExclusive: Ren.DateValueChart_DateRange.addPeriods(
                    lastDate,
                    Ren.DatePeriodEnum.Day,
                    1
                )
            }
        };
    };

    /**
     * Merges the bins left drawn into the one row an all-time chart draws, dated at the start of
     * the year its first date falls in, and records the dates the row covers on the entry.
     */
    const mergeBins = (bins, groupingEntry, binKeys) => {

        const range = groupingEntry.resolvedDateRange;
        const cacheKey = range ? range.from + "|" + range.toExclusive : "";

        bins.mergedByRange ??= new Map();

        let merged = bins.mergedByRange.get(cacheKey);

        if (merged === undefined) {

            merged = buildMergedBin(bins, groupingEntry, binKeys);
            bins.mergedByRange.set(cacheKey, merged);
        }

        // A chart without a date column covers no dates, only the one its rows are given.
        groupingEntry.allTimeExtent = merged && groupingEntry.hasDateColumn ? merged.extent : null;

        return merged ? [merged.aggregatedRow] : [];
    };

    return {
        addOtherSeriesColumns,
        aggregateBins,
        getAggregatedRows,
        mergeBins
    };
})();
