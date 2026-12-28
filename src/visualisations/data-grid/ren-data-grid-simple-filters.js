/**
 * A grid set's simple search box and simple filters, from its simpleSearchColumns and
 * simpleFilterColumns settings, each a list of columns (see Ren.GridSetSimpleFilterBar).  The box's
 * simpleSearchPlaceholder can be left out.
 * The search is a "containsText" row filter and the filters are ordinary column filters, so
 * anything else that follows the grid's filters follows these too.
 */
Ren.DataGridSimpleFilters = (() => {

    const SEARCH_PREDICATE_TYPE = "containsText";

    const parseList = (columns) => {

        if (typeof columns !== "string") return columns;
        if (!columns.trim().startsWith("[")) return columns.split(",");

        try {

            return JSON.parse(columns);
        }
        catch (e) {

            Ren.GlobalErrorHandler.logError("[DataGridSimpleFilters] Could not read columns:", e);

            return [];
        }
    };

    /**
     * Gets a list of columns as an array, each { column, label, placeholder }, of which only column
     * is always there.  In the setting, one with neither of the others can be just its column.  An
     * attribute arrives as a string, such as "Title, Artist", or the array as JSON.
     */
    const parseColumns = (columns) => {

        const list = parseList(columns);

        if (!Array.isArray(list)) return [];

        const toText = (value) => value == null ? "" : String(value).trim();

        return list
            .map(entry => entry && typeof entry === "object" ? entry : { column: entry })
            .map(({ column, label, placeholder }) => ({
                column: toText(column),
                label: toText(label),
                placeholder: toText(placeholder)
            }))
            .filter(({ column }) => column);
    };

    /**
     * Gets a list of columns as it is kept in the setting.
     */
    const toSetting = (columns) => columns.map(({ column, label, placeholder }) => {

        if (!label && !placeholder) return column;

        return {
            column,
            ...(label && { label }),
            ...(placeholder && { placeholder })
        };
    });

    const getSearchColumns = (visualisation) => parseColumns(visualisation.simpleSearchColumns);

    const getFilterColumns = (visualisation) => parseColumns(visualisation.simpleFilterColumns);

    /**
     * Gets those of the columns that a data tab has, each as { column, columnIndex, heading,
     * placeholder }, where column is what its filters are kept by, heading is its own unless a
     * label is given, and placeholder is what its simple filter shows when it is off.
     */
    const resolveColumns = (tabularData, columns) => {

        const resolved = [];

        columns.forEach(({ column: name, label, placeholder }) => {

            const columnIndex = tabularData.columnResolver.getColumnIndex(name);

            if (columnIndex === null || resolved.some(c => c.columnIndex === columnIndex)) return;

            const columnModel = tabularData.ColumnModels[columnIndex];
            const column = columnModel.ColumnIdOrHeading;

            const heading = label || columnModel.Heading || column;

            resolved.push({
                column,
                columnIndex,
                heading,
                placeholder: placeholder || heading
            });
        });

        return resolved;
    };

    /**
     * Gets a heading as it reads within a sentence, leaving abbreviations such as "BPM" as they
     * are.
     */
    const toSentenceCase = (heading) => heading
        .split(" ")
        .map(word => /^.[^A-Z]*$/.test(word) ? word.toLowerCase() : word)
        .join(" ");

    /**
     * Gets the placeholder the search box has unless one is set, which names the columns searched.
     */
    const getDefaultSearchPlaceholder = (visualisation, tabularData) => {

        const headings = resolveColumns(tabularData, getSearchColumns(visualisation))
            .map(({ heading }) => toSentenceCase(heading));

        if (!headings.length) return "Search";

        const last = headings.pop();

        return "Search: " + (headings.length ? `${headings.join(", ")} or ${last}` : last);
    };

    /**
     * Gets the search box's placeholder.
     */
    const getSearchPlaceholder = (visualisation, tabularData) =>
        visualisation.simpleSearchPlaceholder ||
        getDefaultSearchPlaceholder(visualisation, tabularData);

    /**
     * Gets the options of a text box that sets the search box's placeholder (see
     * Ren.CreateTextBoxRow).
     */
    const getSearchPlaceholderTextBox = (visualisation, tabularData) => ({
        label: "Placeholder",
        qaClassName: "qa-ren-simple-search-placeholder",
        getValue: () => visualisation.simpleSearchPlaceholder ?? "",
        getPlaceholder: () => getDefaultSearchPlaceholder(visualisation, tabularData),
        onChange: (text) => {

            visualisation.simpleSearchPlaceholder = text.trim() || null;

            Ren.VisualisationSettingsSynchroniser.commitChange(visualisation);
        }
    });

    /**
     * Gets a list setting with a column added, or taken out if it is there.
     */
    const toggleColumn = (tabularData, columns, column) => {

        const { getColumnIndex } = tabularData.columnResolver;
        const columnIndex = getColumnIndex(column);
        const others = columns.filter(entry => getColumnIndex(entry.column) !== columnIndex);

        return toSetting(others.length < columns.length ? others : [...columns, { column }]);
    };

    /**
     * Takes a simple filter away, along with its column's filter, as there would be nothing to show
     * that the grid is filtered.
     */
    const removeFilter = (visualisation, tabularData, dataGroupingSettings, column) => {

        if (dataGroupingSettings.hasColumnFilter(column)) {
            dataGroupingSettings.sortFilterGroup.removeColumnFilter(column);
        }

        visualisation.simpleFilterColumns =
            toggleColumn(tabularData, getFilterColumns(visualisation), column);

        Ren.VisualisationSettingsSynchroniser.commitChange(visualisation);
    };

    /**
     * Gets a value indicating whether the simple filters are at the left of the grid, before the
     * search box, rather than at the right, after it.
     */
    const areFiltersOnLeft = (visualisation) =>
        String(visualisation.simpleFilterAlignment).toLowerCase() === "left";

    /**
     * Gets the text set for a simple filter, { label, placeholder }, each empty where it isn't set.
     */
    const getFilterText = (visualisation, tabularData, column) => {

        const { getColumnIndex } = tabularData.columnResolver;

        const { label = "", placeholder = "" } = getFilterColumns(visualisation)
            .find(entry => getColumnIndex(entry.column) === getColumnIndex(column)) ?? {};

        return { label, placeholder };
    };

    /**
     * Sets a simple filter's label or placeholder or both, of which an empty one goes back to the
     * default.
     */
    const setFilterText = (visualisation, tabularData, column, text) => {

        const { getColumnIndex } = tabularData.columnResolver;

        visualisation.simpleFilterColumns = toSetting(getFilterColumns(visualisation).map(entry =>
            getColumnIndex(entry.column) === getColumnIndex(column) ? {

                ...entry,
                ...text
            } : entry));

        Ren.VisualisationSettingsSynchroniser.commitChange(visualisation);
    };

    const getSearchPredicate = (dataGroupingSettings) => dataGroupingSettings
        .getRowFilterPredicates()
        .find(predicate => predicate?.type === SEARCH_PREDICATE_TYPE) ?? null;

    /**
     * Gets the text a grid is searched for, or an empty string.
     */
    const getSearchText = (dataGroupingSettings) =>
        getSearchPredicate(dataGroupingSettings)?.text ?? "";

    /**
     * Filters a grid to the rows with the text in any of the columns, in place of any previous
     * search, leaving its other filters.  Empty text, or no columns, takes the search off.
     */
    const setSearch = (dataGroupingSettings, columns, text) => {

        const current = getSearchPredicate(dataGroupingSettings);
        const isSearch = !!text && columns.length > 0;

        const isUnchanged = isSearch
            ? current?.text === text && current.columns.join("\n") === columns.join("\n")
            : !current;

        if (isUnchanged) return;

        const predicates = dataGroupingSettings.getRowFilterPredicates()
            .filter(predicate => predicate?.type !== SEARCH_PREDICATE_TYPE);

        if (isSearch) predicates.push({ type: SEARCH_PREDICATE_TYPE, columns, text });

        dataGroupingSettings.sortFilterGroup.setRowFilterPredicates(predicates);
    };

    /**
     * Gets a column's distinct values in alphabetical order, each as { value, label }.
     */
    const getValues = (tabularData, columnIndex) => {

        const format = tabularData.ColumnModels[columnIndex].ColumnFormat;

        const distinctValues = Ren.DataGroupingSettings_Services_HasFilter
            .getDistinctFilterValueSet(tabularData, columnIndex);

        const values = Array.from(distinctValues, value => {

            const label = Ren.IsNullOrEmpty(value)
                ? Ren.ValueDisplayLabel(value)
                : String(Ren.ValueFormatter.formatValueSimple(value, format));

            return { value, label };
        });

        const { compare } = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

        // By the value for dates, whose text isn't in date order.
        const isDate = tabularData.ColumnModels[columnIndex].ColumnType === "Date";

        return values.sort((a, b) => isDate ? compare(a.value, b.value) : compare(a.label, b.label));
    };

    /**
     * Gets a column's filter as a tick list (see Ren.ColumnValueSelection) of which nothing is
     * ticked where there is no filter, so that the first value ticked is the only one shown.
     */
    const getValueFilter = (tabularData, dataGroupingSettings, { column, columnIndex }) => {

        const selection = Ren.ColumnValueSelection.create({
            tabularData,
            columnIdOrHeading: column,
            isNegated: () => dataGroupingSettings.isColumnFilterNegated(column),
            readStoredValues: () => Ren.DataGroupingSettings_Services_FilterAccessors
                .getColumnFilterForColumn(dataGroupingSettings.dataRows, tabularData, column),
            writeStoredValues: (values) =>
                dataGroupingSettings.sortFilterGroup.setAllFilter(column, values),
            removeFilter: () => dataGroupingSettings.sortFilterGroup.removeColumnFilter(column)
        });

        const getValueCount = () => Ren.DataGroupingSettings_Services_HasFilter
            .getDistinctFilterValueSet(tabularData, columnIndex).size;

        // Null where every value is shown, whether or not they are listed.
        const getShownValues = () => {

            const shownValues = selection.getShownValues();

            return shownValues && shownValues.length < getValueCount() ? shownValues : null;
        };

        const isTicked = (value) => {

            const shownValues = getShownValues();

            return !!shownValues && Ren.ColumnValueSelection.isValueShown(shownValues, value);
        };

        // Showing none of the values, or all of them, shows every value.
        const setShownValues = (values) => {

            const isFilter = values.length > 0 && values.length < getValueCount();

            selection.setShownValues(isFilter ? values : null);
        };

        const toggle = (value) =>
            setShownValues(Ren.ColumnValueSelection.toggleValue(getShownValues() ?? [], value));

        const showOnly = (value) => setShownValues(Ren.ColumnValueSelection.toggleValue([], value));

        return {
            getShownValues,
            isTicked,
            toggle,
            showOnly,
            showAll: () => selection.setShownValues(null)
        };
    };

    return {
        SEARCH_PREDICATE_TYPE,
        getSearchColumns,
        getFilterColumns,
        resolveColumns,
        getDefaultSearchPlaceholder,
        getSearchPlaceholder,
        getSearchPlaceholderTextBox,
        toggleColumn,
        removeFilter,
        areFiltersOnLeft,
        getFilterText,
        setFilterText,
        getSearchText,
        setSearch,
        getValues,
        getValueFilter
    };
})();
