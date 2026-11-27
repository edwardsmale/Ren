/**
 * A chart's filter on each row's value, keeping only the rows whose value meets conditions typed
 * one per line, such as "value != 0" to leave out the zeros, or "rowVals.Qty > 1" to test another
 * of the row's values (see Ren.ValueExpression).  A histogram's value is the number it bins, and
 * another chart's its first value column's.  They are kept as visualisation.filterValues, and are
 * applied before a histogram's bins are worked out, the x axis spanning only the numbers drawn.
 */
Ren.DateValueChart_ChartFilter = (() => {

    /**
     * Gets the conditions a chart's values are filtered by, each once, from those stored.
     */
    const readValueFilters = (filters) => {

        if (!Array.isArray(filters)) return [];

        const conditions = [];

        for (let i = 0; i < filters.length; i++) {

            const condition = typeof filters[i] === "string" ? filters[i].trim() : "";

            if (condition !== "" && conditions.indexOf(condition) === -1) conditions.push(condition);
        }

        return conditions;
    };

    /**
     * Gets the conditions typed, one per line.
     */
    const parseValueFilters = (text) => readValueFilters(String(text ?? "").split("\n"));

    /**
     * Gets the error in the first of the conditions typed that can't be compiled, or that reads a
     * column columnResolver, where given, doesn't know, or null.
     */
    const getValueFiltersError = (text, columnResolver) => {

        const lines = String(text ?? "").split("\n");
        const isSeveral = parseValueFilters(text).length > 1;

        for (let i = 0; i < lines.length; i++) {

            if (lines[i].trim() === "") continue;

            const compiled = Ren.ValueExpression.compile(lines[i]);
            let error = compiled.error;

            for (let c = 0; !error && columnResolver && c < compiled.columns.length; c++) {

                if (columnResolver.getColumnIndex(compiled.columns[c]) == null) {
                    error = "There's no column " + compiled.columns[c];
                }
            }

            if (error) return isSeveral ? "Line " + (i + 1) + ": " + error : error;
        }

        return null;
    };

    /**
     * Gets the columns the conditions read from rowVals, each once, as typed.
     */
    const getValueFilterColumns = (filters) => {

        const columns = [];

        for (let i = 0; i < (filters ?? []).length; i++) {

            const filterColumns = Ren.ValueExpression.compile(filters[i]).columns;

            for (let c = 0; c < filterColumns.length; c++) {
                if (columns.indexOf(filterColumns[c]) === -1) columns.push(filterColumns[c]);
            }
        }

        return columns;
    };

    /**
     * Gets the key each column the conditions read is held by in a chart's rows, by the column as
     * typed, leaving out those columnResolver doesn't know.
     */
    const getValueFilterRowKeys = (filters, columnResolver) => {

        const rowKeys = {};
        const columns = getValueFilterColumns(filters);

        for (let i = 0; i < columns.length; i++) {

            const columnIndex = columnResolver.getColumnIndex(columns[i]);

            if (columnIndex != null) {
                rowKeys[columns[i]] = columnResolver.getColumnIdOrHeading(columnIndex);
            }
        }

        return rowKeys;
    };

    /**
     * Gets the conditions as the menu and picker name them, separated by semicolons.
     */
    const getValueFiltersLabel = (filters) => filters.join("; ");

    /**
     * Gets the rows whose number in a column meets every condition, those without a number being
     * left out where there are any.  A condition that can't be compiled is passed over.  rowKeys
     * maps each column the conditions read from rowVals to its key in the rows (see
     * getValueFilterRowKeys), a column it leaves out reading as blank.
     */
    const filterRowsByValue = (rows, columnKey, filters, rowKeys) => {

        if (!filters || filters.length === 0) return rows;

        const tests = [];

        for (let i = 0; i < filters.length; i++) {

            const test = Ren.ValueExpression.compile(filters[i]).test;

            if (test) tests.push(test);
        }

        if (tests.length === 0) return rows;

        const readNumber = Ren.DateValueChart_SlotAxis.readNumber;
        const columns = Object.keys(rowKeys ?? {});

        // Refilled for each row rather than built afresh.
        const rowVals = {};

        return rows.filter(row => {

            const number = readNumber(row, columnKey);

            if (number == null || !isFinite(number)) return false;

            for (let c = 0; c < columns.length; c++) rowVals[columns[c]] = row[rowKeys[columns[c]]];

            for (let i = 0; i < tests.length; i++) {
                if (!tests[i](number, rowVals)) return false;
            }

            return true;
        });
    };

    /**
     * Gets what a chart is filtered by, as its grouping entry holds it: { valueFilters,
     * valueFilterRowKeys, valueColumnKey, valueColumnHeading }, the value column being the one the
     * conditions read as value.  slotAxis is what the chart is drawn across, if not dates (see
     * Ren.DateValueChart_SlotAxis.getSlotAxisSettings), and valueHeadings its value columns.
     */
    const getEntrySettings = (visualisation, columnResolver, slotAxis, valueHeadings) => {

        if (!columnResolver) return null;

        const valueFilters = readValueFilters(visualisation?.filterValues);
        const isHistogram = slotAxis?.type === Ren.DateValueChart_SlotAxis.XAxisType.Number;
        const valueColumnKey = isHistogram ? slotAxis.columnKey : valueHeadings?.[0] ?? null;
        const valueColumnIndex = valueColumnKey != null
            ? columnResolver.getColumnIndex(valueColumnKey)
            : null;

        return {
            valueFilters: valueColumnKey != null ? valueFilters : [],
            valueFilterRowKeys: getValueFilterRowKeys(valueFilters, columnResolver),
            valueColumnKey,
            valueColumnHeading: valueColumnIndex != null
                ? columnResolver.getColumnHeading(valueColumnIndex)
                : valueColumnKey
        };
    };

    /**
     * Gets the rows a chart's filter keeps: those whose value meets its conditions.
     */
    const applyEntrySettings = (rows, chartFilter) => {

        if (!chartFilter) return rows;

        return filterRowsByValue(
            rows,
            chartFilter.valueColumnKey,
            chartFilter.valueFilters,
            chartFilter.valueFilterRowKeys
        );
    };

    /**
     * Gets what the chart is drawn from of a compiled entry's filter, as props.chartFilter, or
     * null where the entry has none.
     */
    const getProps = (groupingEntry) => {

        const chartFilter = groupingEntry?.chartFilter;

        if (!chartFilter) return null;

        return {
            valueFilters: chartFilter.valueFilters,
            valueColumnKey: chartFilter.valueColumnKey,
            valueColumnHeading: chartFilter.valueColumnHeading
        };
    };

    /**
     * Gets the row filter predicates keeping the rows a chart's filter keeps, from
     * props.chartFilter (see getProps), valueColumn naming its value column in the data.  Each
     * condition is in a slot of its own, as compare filters on a column in one slot are ORed, clear
     * of those of a histogram's bin on the same column.
     */
    const buildPredicates = (chartFilter, valueColumn) => {

        const predicates = [];

        if (!chartFilter || !valueColumn) return predicates;

        const valueFilters = chartFilter.valueFilters ?? [];

        for (let i = 0; i < valueFilters.length; i++) {

            predicates.push({
                type: "compare",
                column: valueColumn,
                operator: "valueExpression",
                value: valueFilters[i],
                slot: 2 + i
            });
        }

        return predicates;
    };

    return {
        readValueFilters,
        parseValueFilters,
        getValueFiltersError,
        getValueFiltersLabel,
        getValueFilterColumns,
        getValueFilterRowKeys,
        filterRowsByValue,
        getEntrySettings,
        applyEntrySettings,
        getProps,
        buildPredicates
    };
})();
