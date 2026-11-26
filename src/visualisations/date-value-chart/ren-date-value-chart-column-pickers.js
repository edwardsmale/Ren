/**
 * The pickers at a date/value chart's top right, to the left of its focus mode button: one naming
 * the column its data is split by (or, for a histogram, filtered by, then one naming the conditions
 * its values must meet), one naming the column its bars or slices are subdivided by (or, for a
 * histogram, one setting the width of its bins), the limit on the series shown (see
 * DateValueChart_SeriesLimit), and one naming the column its values are aggregated from.  The
 * column pickers open a menu of the columns they can be switched to when clicked.  They belong to the chart as a whole, so a multi-chart has one set rather than a set per
 * chart.  A titled chart shows them in a row kept free beneath its title.  Last comes a cog opening
 * the chart's settings window (see DateValueChart_SettingsWindow).
 */
Ren.DateValueChart_ColumnPickers = (() => {

    const CLASS_NAME = "ren-date-value-chart-column-pickers";

    // The pickers each chart was last drawn with.  A change made from a picker's menu may rebuild
    // the chart, leaving the pickers its menu was opened from acting on the chart as it was.
    const latestPickersByVisualisation = new WeakMap();

    const openMenu = (e, visualisation, builderName) => {

        e.stopPropagation();

        const buildMenuItems = () => latestPickersByVisualisation.get(visualisation)[builderName]();

        Ren.ContextMenuRenderer.open(
            buildMenuItems(),
            { x: e.pageX, y: e.pageY },
            e.shiftKey,
            buildMenuItems
        );
    };

    const appendPicker = (container, visualisation, label, value, title, builderName, onClick) => {

        const button = Ren.HtmlUtils.create("button")
            ._addClass(CLASS_NAME + "__picker")
            ._addClass("js-ren-context-menu-button")
            ._set("type", "button")
            ._set("title", title);

        button.appendChild(
            Ren.HtmlUtils.create("span")._addClass(CLASS_NAME + "__label")._textContent(label)
        );

        button.appendChild(
            Ren.HtmlUtils.create("span")._addClass(CLASS_NAME + "__value")._textContent(value)
        );

        button.appendChild(
            Ren.HtmlUtils.create("span")._addClass(CLASS_NAME + "__pencil")._textContent("✎")
        );

        // Kept from the chart beneath, which may start a drag or selection on it.
        button.addEventListener("mousedown", e => e.stopPropagation());
        button.addEventListener("click", e => {

            if (!onClick) {

                openMenu(e, visualisation, builderName);

                return;
            }

            e.stopPropagation();

            // The click's mousedown, still queued, would otherwise reach the window it opens as
            // a click outside it, closing it.
            Ren.MessageBus.sendQueuedMessages();
            onClick(e);
        });

        container.appendChild(button);
    };

    const appendSettingsButton = (container, visualisation) => {

        const button = Ren.HtmlUtils.create("button")
            ._addClass(CLASS_NAME + "__picker")
            ._addClass(CLASS_NAME + "__settings")
            ._set("type", "button")
            ._set("title", "Chart settings");

        button.appendChild(Ren.CogIcon.create(CLASS_NAME + "__settings-icon"));

        button.addEventListener("mousedown", e => e.stopPropagation());

        button.addEventListener("click", e => {

            e.stopPropagation();
            Ren.DateValueChart_SettingsWindow.open(visualisation);
        });

        container.appendChild(button);
    };

    /**
     * Appends the pickers of the chart's filter by a column and by its value, where it has them,
     * the value of the column shown being chosen from a selector on the plot.
     */
    const appendFilterPickers = (container, visualisation, pickers) => {

        if (pickers.hasChartFilter()) {

            appendPicker(
                container,
                visualisation,
                "Filter by:",
                pickers.getFilterColumn() ?? "None",
                "Change the column the data is filtered by",
                "buildFilterColumnMenuItems"
            );
        }

        if (pickers.hasValueFilters()) {

            const valueFilters = pickers.getValueFilters();

            appendPicker(
                container,
                visualisation,
                "Filter values:",
                valueFilters.length === 0
                    ? "None"
                    : Ren.DateValueChart_ChartFilter.getValueFiltersLabel(valueFilters),
                "Change the conditions a row's value must meet, such as value != 0",
                null,
                () => latestPickersByVisualisation.get(visualisation).openValueFiltersEditor()
            );
        }
    };

    /**
     * Draws the pickers on the chart's element, replacing any drawn before.  pickers is what the
     * chart's menu items know of its columns (see ContextMenuItems_DateValueChart_SeriesColumns).
     */
    const render = (visualisation, props, pickers) => {

        const element = visualisation?.element;

        if (!element || visualisation.isVirtual) return;

        element.querySelector(":scope > ." + CLASS_NAME)?.remove();

        latestPickersByVisualisation.set(visualisation, pickers);
        Ren.DateValueChart_SettingsWindow.update(visualisation, props);

        const valueColumn = pickers.getValueColumn();
        const hasSplitColumn = pickers.hasSplitColumn();
        const container = Ren.HtmlUtils.create("div")._addClass(CLASS_NAME);

        // A histogram has no split, its filters coming first in its place.
        if (pickers.isHistogram()) {
            appendFilterPickers(container, visualisation, pickers);
        }
        else if (hasSplitColumn) {

            appendPicker(
                container,
                visualisation,
                "Split by:",
                pickers.getSplitColumn() ?? "None",
                "Change the column the data is split by",
                "buildSplitColumnMenuItems"
            );
        }

        // A histogram's bars are bins of numbers, more usefully made wider or narrower than banded
        // by another column.
        if (pickers.isHistogram()) {

            appendPicker(
                container,
                visualisation,
                "Histogram of:",
                pickers.getHistogramColumn(),
                "Change the column whose values are counted into bins",
                "buildHistogramColumnMenuItems"
            );

            const binWidth = pickers.getBinWidth();

            appendPicker(
                container,
                visualisation,
                "Bin width:",
                binWidth == null ? "Auto" : Ren.DateValueChart_SlotAxis.formatEdge(binWidth),
                "Change the width of the bins",
                null,
                e => latestPickersByVisualisation.get(visualisation)
                    .openBinWidthEditor({ x: e.pageX, y: e.pageY })
            );
        }
        else if (pickers.hasSubdivideColumn()) {

            appendPicker(
                container,
                visualisation,
                "Subdivide by:",
                pickers.getSubdivideColumn() ?? "None",
                "Change the column the bars or slices are subdivided by",
                "buildSubdivideColumnMenuItems"
            );
        }

        if (!pickers.isHistogram()) appendFilterPickers(container, visualisation, pickers);

        Ren.DateValueChart_SeriesLimit.render(props, container);

        if (valueColumn != null) {

            appendPicker(
                container,
                visualisation,
                "Value:",
                valueColumn,
                "Change the column the values are taken from",
                "buildValueColumnMenuItems"
            );
        }

        appendSettingsButton(container, visualisation);

        element.appendChild(container);

        Ren.DateValueChart_ChartFilter.render(
            visualisation,
            props,
            e => openMenu(e, visualisation, "buildFilterValueMenuItems")
        );
    };

    return {
        render
    };
})();
