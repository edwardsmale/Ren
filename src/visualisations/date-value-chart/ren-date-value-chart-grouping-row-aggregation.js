/**
 * Aggregates a group of a date/value chart's rows into one row of values, as its grouping's columns
 * are configured.
 */
Ren.DateValueChart_GroupingRowAggregation = (() => {

    // Chart values are already parsed plain numbers, so no decompression is needed.  Created on
    // first use, as the bundle's file order doesn't put Ren.AggregationFns before this file.
    let _aggFns = null;

    /**
     * Gets the subset of rows to aggregate, deduplicating by wrtColumn when specified.
     * The first row encountered for each distinct wrtColumn value is kept.
     */
    const getRowsForAggregation = (rows, wrtColumn) => {

        if (!wrtColumn) return rows;

        const seen = new Set();
        const result = [];

        for (let i = 0; i < rows.length; i++) {

            const key = rows[i][wrtColumn];

            const sizeBeforeAdd = seen.size;

            seen.add(key);

            if (seen.size !== sizeBeforeAdd) result.push(rows[i]);
        }

        return result;
    };

    /**
     * Aggregates a value column from an array of rows using the specified aggregation type.
     * Defaults to Sum when no aggregationType is specified.
     *
     * orderColumn names the column the First, Last and Median aggregations order the rows by, or
     * null to take the rows as they arrive (Median then orders by the values themselves).
     */
    const aggregateColumn = (rows, heading, aggregationType, orderColumn) => {

        // Count aggregations tally the raw cell values (distinct or non-empty), so they must keep
        // the original values - parsing to a float first would null out non-numeric values (e.g.
        // account references) and yield a count of zero.  All other aggregations are numeric.
        const isCount = aggregationType === Ren.AggregationTypeEnum.Count
            || aggregationType === Ren.AggregationTypeEnum.CountDistinct;

        const values = [];

        // Order keys are the ordering column's values as they stand, which for a date column are
        // yyyy-MM-dd strings and so compare chronologically.
        const orderKeys = orderColumn ? [] : null;

        for (let i = 0; i < rows.length; i++) {

            if (isCount) {

                values.push(rows[i][heading]);
            }
            else {

                const v = Ren.TextUtils.parseFloat(rows[i][heading]);
                values.push(v === null || isNaN(v) ? null : v);
            }

            if (orderKeys !== null) orderKeys.push(rows[i][orderColumn]);
        }

        _aggFns ??= Ren.AggregationFns(null);

        const fn = _aggFns.aggFunc(Ren.SpreadsheetColumnFormatEnum.Number, aggregationType);

        if (!fn) return null;

        const result = fn(values, 0, 0, values.length, 0, false, orderKeys);

        if (result === null || result === Ren.NullSentinel) return null;

        const numeric = parseFloat(result);
        return isNaN(numeric) ? null : numeric;
    };

    /**
     * Gets the rowVals post-aggregation calc functions are passed.  As in the grid, any column can
     * be read from it: one the grouping does not aggregate is summed the first time it is read.
     */
    const createCalcRowVals = (rowVals, rows) =>
        new Proxy(rowVals, {
            get: (target, key) => {

                if (typeof key !== "string" || key in target) return target[key];

                if (rows.length === 0 || !Object.prototype.hasOwnProperty.call(rows[0], key)) {
                    return undefined;
                }

                const value = aggregateColumn(rows, key, null, null);
                target[key] = value;

                return value;
            }
        });

    /**
     * Aggregates one group's rows into a single row of aggregated values, keyed by column heading
     * and carrying the group's date.  This is the whole of the aggregation for a date group, and
     * for one split value's share of a date group.
     */
    const aggregateRows = (rows, groupingEntry, binnedDate) => {

        const { dateHeading, aggregationHeadings, columns } = groupingEntry;

        const aggregatedRow = {};
        aggregatedRow[dateHeading] = binnedDate;

        // rowVals mirrors the @rowVals.X convention used by CalcFunctionsApplyer,
        // allowing post-aggregation calc functions to reference sibling column values.
        const rowVals = {};
        rowVals[dateHeading] = binnedDate;

        for (let v = 0; v < aggregationHeadings.length; v++) {

            const heading = aggregationHeadings[v];
            const colConfig = columns[heading];
            const aggregationType = colConfig?.aggregationType;
            const withRespectToColumn = colConfig?.aggregateWithRespectToColumn;

            // First, Last and Median order the rows by the "with respect to" column rather than
            // collapsing duplicates by it, so they keep every row and pass it as the ordering.
            const ordersByWithRespectTo = Ren.AggregationTypeEnum.IsOrdered(aggregationType);

            const rowsToAggregate = ordersByWithRespectTo
                ? rows
                : getRowsForAggregation(rows, withRespectToColumn);

            const aggregatedValue = aggregateColumn(
                rowsToAggregate,
                heading,
                aggregationType,
                ordersByWithRespectTo ? withRespectToColumn : null
            );

            aggregatedRow[heading] = aggregatedValue;
            rowVals[heading] = aggregatedValue;
        }

        // Apply post-aggregation calc functions across all aggregated columns, so a calc column
        // referenced by another is itself computed first where possible.
        let calcRowVals = null;

        for (let v = 0; v < aggregationHeadings.length; v++) {

            const heading = aggregationHeadings[v];
            const colConfig = columns[heading];

            if (!colConfig?.compiledCalcFunction) continue;

            calcRowVals ??= createCalcRowVals(rowVals, rows);

            try {

                const newValue = colConfig.compiledCalcFunction(
                    aggregatedRow[heading],
                    calcRowVals,
                    null,
                    null,
                    null
                );

                aggregatedRow[heading] = newValue;
                rowVals[heading] = newValue;
            }
            catch (e) {

                Ren.GlobalErrorHandler.logError(
                    "[DateValueChartGroupingApplyer] Error applying calcFunction for '" +
                    heading + "':",
                    e
                );
            }
        }

        return aggregatedRow;
    };

    return {
        aggregateColumn,
        aggregateRows,
        getRowsForAggregation
    };
})();
