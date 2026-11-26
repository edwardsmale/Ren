/**
 * A histogram's filter: a column whose values it can be narrowed to some of, in place of the split
 * a chart drawn over dates or categories has, which would stack a histogram's counts into a tangle
 * of series.  It is chosen from the "Filter by:" picker (see Ren.DateValueChart_ColumnPickers) and
 * kept as visualisation.histogramFilter, { column, values }, values unset to show every row.
 *
 * The values are chosen from a selector drawn at the plot's top right, which reads as a chip naming
 * the values shown, for those looking at the chart, and opens a menu of the column's values when
 * clicked, for those working with it.  Showing every row, it names nothing worth reading, so shows
 * only while the chart is hovered.
 *
 * The bins are worked out from every row, so that the x axis keeps still as the values change,
 * and only the rows holding one of the values are counted into them.
 *
 * A histogram can also be filtered by the number each row is binned by, keeping only the rows
 * whose number meets conditions typed one per line, such as "value != 0" to leave out the zeros
 * that would otherwise dwarf the rest, or "rowVals.Qty > 1" to test another of the row's values
 * (see Ren.ValueExpression).  They are kept as
 * visualisation.xValueFilters.  Unlike the filter's values, they are applied before the bins are
 * worked out, the x axis spanning only the numbers drawn.
 */
Ren.DateValueChart_HistogramFilter = (() => {

    const CLASS_NAME = "ren-date-value-chart-histogram-filter";
    const SHOW_ALL_TEXT = "Show all";

    // Clear of the plot's edges, and of the pickers above it.
    const INSET_PX = 4;

    const nameCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

    /**
     * Gets the values a stored filter shows, each once, or an empty array where it shows every row.
     */
    const readStoredValues = (values) => Array.isArray(values)
        ? Array.from(new Set(values.filter(value => typeof value === "string")))
        : [];

    /**
     * Gets a histogram's filter as it is drawn from, as { columnKey, columnHeading, values },
     * values in order of name as the menu lists them, or empty to show every row, or null where it
     * has none, its column is gone, or the column is the one the histogram bins.
     */
    const getSettings = (visualisation, columnResolver, binnedColumnKey) => {

        const column = visualisation?.histogramFilter?.column;

        if (column == null || !columnResolver) return null;

        const columnIndex = columnResolver.getColumnIndex(column);

        if (columnIndex == null) return null;

        const columnKey = columnResolver.getColumnIdOrHeading(columnIndex);

        if (columnKey === binnedColumnKey) return null;

        return {
            columnKey,
            columnHeading: columnResolver.getColumnHeading(columnIndex),
            values: readStoredValues(visualisation.histogramFilter.values).sort(nameCollator.compare)
        };
    };

    /**
     * Gets the values a column holds across rows, each once, in order of name.
     */
    const getValues = (rows, columnKey) => Ren.RowObjectFilter.getDistinctValues(rows, columnKey)
        .sort(nameCollator.compare);

    /**
     * Gets the rows holding one of a filter's values, or every row where it shows them all.
     */
    const filterRows = (rows, filter) => {

        if (!filter || filter.values.length === 0) return rows;

        const values = new Set(filter.values);

        return rows.filter(row => values.has(Ren.RowObjectFilter.toValueString(row[filter.columnKey])));
    };

    /**
     * Gets the conditions a histogram's values are filtered by, each once, from those stored.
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
     * Gets a value as the selector and its menu name it.
     */
    const getValueLabel = (value) => Ren.ValueDisplayLabel(value);

    /**
     * Gets the values a filter shows as the selector names them, separated by commas, or
     * "Show all" where it shows every row.
     */
    const getValuesLabel = (values) => values.length === 0
        ? SHOW_ALL_TEXT
        : values.map(getValueLabel).join(", ");

    /**
     * Puts a chart's selector, if it has one, at its plot's top right, measured from where the
     * plot is laid out.  Done again each time the chart is restyled, as resizing it moves the plot.
     */
    const place = (props) => {

        const element = props?.visualisation?.element;
        const selector = element?.querySelector(":scope > ." + CLASS_NAME);
        const svg = props.svg;

        if (!selector || !svg?.isConnected || !props.margin) return;

        const elementRect = element.getBoundingClientRect();
        const svgRect = svg.getBoundingClientRect();

        // Inside a zoomed popup the rects are scaled, unlike the styles set from them.
        const layoutScale = element.offsetWidth ? elementRect.width / element.offsetWidth : 1;

        if (!layoutScale) return;

        // Beneath the pickers, where the plot starts higher than they end.
        const pickers = element.querySelector(":scope > .ren-date-value-chart-column-pickers");
        const pickersBottom = pickers
            ? (pickers.getBoundingClientRect().bottom - elementRect.top) / layoutScale
            : 0;

        const plotTop = (svgRect.top - elementRect.top) / layoutScale + props.margin.top;
        const top = Math.max(plotTop, pickersBottom) + INSET_PX;
        const right = (elementRect.right - svgRect.right) / layoutScale + props.margin.right + INSET_PX;

        selector.style.top = Math.round(top) + "px";
        selector.style.right = Math.round(right) + "px";
    };

    /**
     * Draws the selector on the chart's element, replacing any drawn before, where the chart is a
     * histogram with a filter.
     *
     * @param {Function} openMenu - Opens the menu of values, given the click.
     */
    const render = (visualisation, props, openMenu) => {

        const element = visualisation?.element;

        if (!element || visualisation.isVirtual) return;

        element.querySelector(":scope > ." + CLASS_NAME)?.remove();

        const filter = Ren.DateValueChart_SlotAxis.isHistogram(props) ? props.slotAxis.filter : null;

        if (!filter) return;

        const valuesLabel = getValuesLabel(filter.values);

        const selector = Ren.HtmlUtils.create("button")
            ._addClass(CLASS_NAME)
            ._addClass("js-ren-context-menu-button")
            ._set("type", "button")
            ._set("title", filter.columnHeading + ": " + valuesLabel);

        if (filter.values.length === 0) selector.classList.add(CLASS_NAME + "--showing-all");

        selector.appendChild(
            Ren.VisualisationCrossFilterIndicators.createFilterIcon(CLASS_NAME + "__icon")
        );

        selector.appendChild(
            Ren.HtmlUtils.create("span")._addClass(CLASS_NAME + "__value")._textContent(valuesLabel)
        );

        selector.appendChild(
            Ren.HtmlUtils.create("span")._addClass(CLASS_NAME + "__pencil")._textContent("✎")
        );

        // Kept from the chart beneath, which may start a drag or selection on it.
        selector.addEventListener("mousedown", e => e.stopPropagation());
        selector.addEventListener("click", e => {

            e.stopPropagation();
            openMenu(e);
        });

        element.appendChild(selector);
        place(props);
    };

    return {
        SHOW_ALL_TEXT,
        readStoredValues,
        getSettings,
        getValues,
        filterRows,
        readValueFilters,
        parseValueFilters,
        getValueFiltersError,
        getValueFiltersLabel,
        getValueFilterColumns,
        getValueFilterRowKeys,
        filterRowsByValue,
        getValueLabel,
        getValuesLabel,
        place,
        render
    };
})();
