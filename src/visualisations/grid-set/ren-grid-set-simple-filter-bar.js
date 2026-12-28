/**
 * Creates a bar to go above a grid set's grids, with its simple search box and a button for each of
 * its simple filters (see Ren.DataGridSimpleFilters), which filter the grid of the tab that is
 * shown.  It is hidden where neither is set.  It goes outside the <report> element, as the grids'
 * frozen sections are placed from the top of that.
 */
Ren.GridSetSimpleFilterBar = (visualisation, gridSetViewport, getActiveDataGrid) => {

    const SEARCH_DELAY_MS = 150;

    // How many of the values shown are named on a filter's button.
    const MAX_NAMED_VALUES = 2;

    // A popup's title bar is above the position it is given.
    const POPUP_TITLE_BAR_HEIGHT = 24;

    const { DataGridSimpleFilters } = Ren;

    const bar = Ren.HtmlUtils.create("div")
        ._addClass("ren-grid-set__simple-filter-bar", "qa-ren-simple-filter-bar");

    const searchBox = Ren.HtmlUtils.create("input")
        ._attr("type", "search")
        ._attr("autocomplete", "off")
        ._addClass("ren-grid-set__simple-search-box", "qa-ren-simple-search-box");

    // Shown while the mouse is over a search box with something in it (see
    // ren-grid-set-simple-filter-bar.scss).
    const clearButton = Ren.HtmlUtils.create("button")
        ._attr("type", "button")
        ._attr("tabindex", "-1")
        ._attr("title", "Clear search")
        ._addClass("ren-grid-set__simple-search-clear", "qa-ren-simple-search-clear")
        ._text("✕");

    const searchBoxContainer = Ren.HtmlUtils.create("div")
        ._addClass("ren-grid-set__simple-search-box-container")
        ._append(searchBox)
        ._append(clearButton);

    const filtersContainer = Ren.HtmlUtils.create("div")
        ._addClass("ren-grid-set__simple-filters", "qa-ren-simple-filters");

    bar.append(searchBoxContainer, filtersContainer);

    let filterButtons = [];
    let filterButtonsKey = null;
    let isSearchPending = false;
    let hadSearchColumns = false;

    const getSearchColumns = (tabularData) => DataGridSimpleFilters.resolveColumns(
        tabularData,
        DataGridSimpleFilters.getSearchColumns(visualisation)
    );

    const applySearch = () => {

        isSearchPending = false;

        if (visualisation.isDestroyed) return;

        const { tabularData, dataGroupingSettings } = getActiveDataGrid();

        DataGridSimpleFilters.setSearch(
            dataGroupingSettings,
            getSearchColumns(tabularData).map(({ column }) => column),
            searchBox.value.trim()
        );
    };

    const applySearchSoon = Ren.FnUtils.debounce(applySearch, SEARCH_DELAY_MS);

    searchBox.addEventListener("input", () => {

        isSearchPending = true;
        applySearchSoon();
    });

    // Keeps the focus where it is.
    clearButton.addEventListener("mousedown", (e) => e.preventDefault());

    clearButton.addEventListener("click", () => {

        searchBox.value = "";
        applySearch();
        searchBox.focus();
    });

    const openPlaceholderPopup = () => {

        const rect = searchBox.getBoundingClientRect();

        Ren.CreateTextBoxesPopupWindow({
            title: "Search Box Placeholder",
            className: "qa-ren-simple-search-placeholder-popup",
            textBoxes: [
                DataGridSimpleFilters.getSearchPlaceholderTextBox(
                    visualisation,
                    getActiveDataGrid().tabularData
                )
            ],
            leftPos: rect.left + window.scrollX,
            topPos: rect.bottom + window.scrollY + POPUP_TITLE_BAR_HEIGHT + 4
        });
    };

    Ren.AddContextMenuItems(searchBoxContainer, () => [
        {
            text: "Placeholder text...",
            id: "simple-search-placeholder",
            action: openPlaceholderPopup
        },
        {
            text: "Hide simple search box",
            id: "hide-simple-search-box",
            action: () => {

                // Its search is taken off as it goes (see updateSearchBox).
                visualisation.simpleSearchColumns = [];

                Ren.VisualisationSettingsSynchroniser.commitChange(visualisation);
            }
        }
    ]);

    const updateSearchBox = () => {

        const { tabularData, dataGroupingSettings } = getActiveDataGrid();
        const columns = getSearchColumns(tabularData);

        searchBoxContainer.hidden = !columns.length;

        // Kept to the columns as they are changed, and taken off along with the box, as there would
        // be nothing to clear it with.  A grid that never had a box may share its filters with one
        // that does.
        if (columns.length || hadSearchColumns) {

            DataGridSimpleFilters.setSearch(
                dataGroupingSettings,
                columns.map(({ column }) => column),
                DataGridSimpleFilters.getSearchText(dataGroupingSettings)
            );
        }

        hadSearchColumns = columns.length > 0;

        if (!columns.length) return;

        const placeholder = DataGridSimpleFilters.getSearchPlaceholder(visualisation, tabularData);

        searchBox.placeholder = placeholder;
        searchBox._attr("aria-label", placeholder);

        // What is being typed is yet to be searched for.
        if (isSearchPending) return;

        const text = DataGridSimpleFilters.getSearchText(dataGroupingSettings);

        if (searchBox.value.trim() !== text) searchBox.value = text;
    };

    const createFilterButton = (filterColumn) => {

        const { column, columnIndex, heading, placeholder } = filterColumn;

        const button = Ren.HtmlUtils.create("button")
            ._attr("type", "button")
            ._attr("aria-haspopup", "true")
            ._attr("aria-expanded", "false")
            ._attr("title", heading)
            ._addClass("ren-grid-set__simple-filter", "qa-ren-simple-filter");

        const label = Ren.HtmlUtils.create("span")._addClass("ren-grid-set__simple-filter-label");

        button.dataset.column = column;

        button.append(
            Ren.FunnelIcon.create("ren-grid-set__simple-filter-icon"),
            label
        );

        // Read afresh, as the grid can be given other settings, such as by undoing.
        const getValueFilter = () => {

            const { tabularData, dataGroupingSettings } = getActiveDataGrid();

            return DataGridSimpleFilters.getValueFilter(
                tabularData,
                dataGroupingSettings,
                filterColumn
            );
        };

        const getLabel = () => {

            const shownValues = getValueFilter().getShownValues();

            if (!shownValues) return placeholder;
            if (!shownValues.length) return `${heading} (none)`;

            if (shownValues.length > MAX_NAMED_VALUES) {
                return `${heading} (${shownValues.length})`;
            }

            return DataGridSimpleFilters.getValues(getActiveDataGrid().tabularData, columnIndex)
                .filter(({ value }) => getValueFilter().isTicked(value))
                .map(value => value.label)
                .join(", ");
        };

        const update = () => {

            label.textContent = getLabel();

            button.classList.toggle(
                "ren-grid-set__simple-filter--active",
                !!getValueFilter().getShownValues()
            );
        };

        let popup = null;
        let pressedTime = 0;
        let closedTime = -1;

        const openPopup = () => {

            const values =
                DataGridSimpleFilters.getValues(getActiveDataGrid().tabularData, columnIndex);

            const rect = button.getBoundingClientRect();

            popup = Ren.CreateCheckboxListPopupWindow({
                title: heading,
                className: "qa-ren-simple-filter-popup",
                items: [
                    {
                        label: "(All)",
                        isChecked: () => !getValueFilter().getShownValues(),
                        onToggle: () => getValueFilter().showAll(),
                        onRightClick: () => getValueFilter().showAll()
                    },
                    ...values.map(({ value, label: valueLabel }) => ({
                        label: valueLabel,
                        isChecked: () => getValueFilter().isTicked(value),
                        onToggle: () => getValueFilter().toggle(value),
                        onRightClick: () => getValueFilter().showOnly(value)
                    }))
                ],
                leftPos: rect.left + window.scrollX,
                topPos: rect.bottom + window.scrollY + POPUP_TITLE_BAR_HEIGHT + 4,
                refreshOn: [
                    Ren.Messages.Events.filterChanged,
                    Ren.Messages.Events.dataGroupingSettingsChanged
                ],
                onClose: () => {

                    popup = null;
                    closedTime = performance.now();
                    button._attr("aria-expanded", "false");
                }
            });

            button._attr("aria-expanded", "true");
        };

        button.addEventListener("mousedown", (e) => { pressedTime = e.timeStamp; });

        button.addEventListener("click", () => {

            // Pressing the button is a click outside its open window, so has already closed it.
            if (closedTime >= pressedTime && pressedTime) {

                pressedTime = 0;
                return;
            }

            pressedTime = 0;

            if (popup) popup.closeWindow();
            else openPopup();
        });

        const openTextPopup = () => {

            const { tabularData } = getActiveDataGrid();
            const rect = button.getBoundingClientRect();

            const [unlabelled] = DataGridSimpleFilters.resolveColumns(tabularData, [{ column }]);

            const getText = () =>
                DataGridSimpleFilters.getFilterText(visualisation, tabularData, column);

            const setText = (text) =>
                DataGridSimpleFilters.setFilterText(visualisation, tabularData, column, text);

            Ren.CreateTextBoxesPopupWindow({
                title: "Simple Filter Text",
                className: "qa-ren-simple-filter-text-popup",
                textBoxes: [
                    {
                        label: "Column name",
                        qaClassName: "qa-ren-simple-filter-label",
                        getValue: () => getText().label,
                        getPlaceholder: () => unlabelled.heading,
                        onChange: (text) => setText({ label: text })
                    },
                    {
                        label: "Text when off",
                        qaClassName: "qa-ren-simple-filter-placeholder",
                        getValue: () => getText().placeholder,
                        getPlaceholder: () => getText().label || unlabelled.heading,
                        onChange: (text) => setText({ placeholder: text })
                    }
                ],
                leftPos: rect.left + window.scrollX,
                topPos: rect.bottom + window.scrollY + POPUP_TITLE_BAR_HEIGHT + 4
            });
        };

        Ren.AddContextMenuItems(button, () => [
            {
                text: "Simple filter text...",
                id: "simple-filter-text",
                action: openTextPopup
            },
            Ren.ContextMenuItem_DataGridSimpleFilterAlignment(
                visualisation,
                "simple-filter-alignment"
            ),
            {
                text: "Hide simple filter",
                id: "hide-simple-filter",
                action: () => {

                    const { tabularData, dataGroupingSettings } = getActiveDataGrid();

                    DataGridSimpleFilters.removeFilter(
                        visualisation,
                        tabularData,
                        dataGroupingSettings,
                        column
                    );
                }
            }
        ]);

        return {
            element: button,
            update,
            close: () => popup?.closeWindow()
        };
    };

    const updateFilterButtons = () => {

        const { tabularData } = getActiveDataGrid();

        const columns = DataGridSimpleFilters.resolveColumns(
            tabularData,
            DataGridSimpleFilters.getFilterColumns(visualisation)
        );

        const key = JSON.stringify([tabularData.dataTabIndex, columns]);

        if (key !== filterButtonsKey) {

            filterButtonsKey = key;

            filterButtons.forEach(button => {

                button.close();
                button.element.remove();
            });

            filterButtons = columns.map(createFilterButton);
            filtersContainer.append(...filterButtons.map(button => button.element));
            filtersContainer.hidden = !filterButtons.length;
        }

        filterButtons.forEach(button => button.update());

        // The filters are moved rather than the search box, which would lose the focus.
        const areOnLeft = DataGridSimpleFilters.areFiltersOnLeft(visualisation);

        if (areOnLeft !== (bar.firstChild === filtersContainer)) {

            if (areOnLeft) bar.prepend(filtersContainer);
            else bar.append(filtersContainer);
        }

        filtersContainer.classList.toggle("ren-grid-set__simple-filters--left", areOnLeft);
    };

    /**
     * Makes the bar as wide as the grids beneath it.
     */
    const updateWidth = () => {

        const width = Math.min(
            getActiveDataGrid().dimensions?.dataGridWidth ?? 0,
            gridSetViewport.clientWidth
        );

        if (!bar.hidden && width) bar.style.width = width + "px";
    };

    const update = () => {

        updateSearchBox();
        updateFilterButtons();

        const isHidden = searchBoxContainer.hidden && !filterButtons.length;

        if (bar.hidden === isHidden) return;

        bar.hidden = isHidden;
        updateWidth();

        // The bars beneath the grid are placed from the top of the grid set.
        Ren.Messages.Events.dataGridDimensionsUpdated.notify(getActiveDataGrid().dataGridGuid);
    };

    const updateOn = (event) => event.handle(() => {

        if (visualisation.isDestroyed) return false;

        update();
    });

    bar.hidden = true;
    update();

    updateOn(Ren.Messages.Events.filterChanged);
    updateOn(Ren.Messages.Events.dataGroupingSettingsChanged);
    updateOn(Ren.Messages.Events.visualisationSettingsChanged);
    updateOn(Ren.Messages.Events.dataGridTabChanged);

    return {
        element: bar,
        updateWidth
    };
};
