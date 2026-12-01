/**
 * Limits a bar chart of categories to those with the greatest values, the rest gathered into one
 * "Other" bar, drawn in grey as the "Other" series of a split is.  The chart saves the limit as
 * categoryLimit, unset for the default, where more than Ren.DateValueChart_SlotAxis.MAX_CATEGORIES
 * are gathered, and leaves "Other" out where showOtherCategory is false.  It says what the limit
 * is among the pickers at its top right, opening an editor for it when clicked.
 */
Ren.DateValueChart_CategoryLimit = (() => {

    const STATUS_CLASS_NAME = "ren-date-value-chart-category-limit";
    const PICKERS_CLASS_NAME = "ren-date-value-chart-column-pickers";
    const OTHER_CLASS_NAME = "ren-other-category";

    // The highest limit the editor can be set to.
    const MAX_EDITOR_LIMIT = 500;

    /**
     * Gets a value indicating whether the chart is drawn across categories.
     */
    const isCategoryChart = (props) =>
        props.slotAxis?.type === Ren.DateValueChart_SlotAxis.XAxisType.Category;

    // Gets how many categories there are in all.
    const getCategoryCount = (props) => props.slotAxis?.categoryCount ?? 0;

    // Gets the chart's limit, or null where it has the default.
    const getLimit = (visualisation) => visualisation?.categoryLimit > 0
        ? Math.floor(visualisation.categoryLimit)
        : null;

    /**
     * Gets how many categories are drawn with bars of their own, the default limit applied where
     * the chart has none.
     */
    const getShownCount = (props) => {

        const categoryCount = getCategoryCount(props);
        const limit = getLimit(props.visualisation);

        if (limit !== null) return Math.min(limit, categoryCount);

        const maxCategories = Ren.DateValueChart_SlotAxis.MAX_CATEGORIES;

        if (categoryCount > maxCategories) return maxCategories - 1;

        return categoryCount;
    };

    /**
     * Gets a value indicating whether some categories are gathered into "Other", drawn or not.
     */
    const isGathered = (props) => getShownCount(props) < getCategoryCount(props);

    /**
     * Gets what the picker says of the limit.
     */
    const describe = (shownCount, categoryCount) => shownCount < categoryCount
        ? `top ${shownCount} of ${categoryCount} categories`
        : `all ${categoryCount} categories`;

    const commitRedraw = (props) => {

        // The axes are re-fitted to the bars drawn, so the extents must not be skipped.
        props.skipExtentRecalculation = false;

        Ren.VisualisationSettingsSynchroniser.commitChange(
            props.visualisation,
            props.redrawVisualisation
        );
    };

    const setLimit = (props, limit) => {

        const visualisation = props.visualisation;

        if ((visualisation.categoryLimit ?? null) === (limit ?? null)) return;

        visualisation.categoryLimit = limit ?? undefined;

        // A zoomed-in range picks bars by position, which the limit moves.
        delete visualisation.xRange;

        commitRedraw(props);
    };

    /**
     * Opens an editor for the limit, with a spin box and a slider running up to the number of
     * categories, the last of which shows them all, or up to MAX_EDITOR_LIMIT where there are more.
     * The chart is redrawn as the limit is changed, a typed one on Enter, and a burst of changes,
     * as when the slider is dragged, is redrawn for the last of them only.  A click outside the
     * editor closes it.
     */
    const openEditor = (props, point) => {

        const categoryCount = Math.max(1, getCategoryCount(props));
        const maxLimit = Math.min(categoryCount, MAX_EDITOR_LIMIT);
        let pendingLimit;
        let isRedrawPending = false;

        const applyPendingLimit = () => {

            isRedrawPending = false;

            // Every category is shown by default only where there are few enough of them.
            const isDefault = pendingLimit >= categoryCount
                && categoryCount <= Ren.DateValueChart_SlotAxis.MAX_CATEGORIES;

            setLimit(props, isDefault ? null : pendingLimit);
        };

        Ren.CreateNumberEditorPopupWindow(
            "Categories Shown",
            Math.min(getShownCount(props), maxLimit),
            value => {

                pendingLimit = Math.min(maxLimit, Math.max(1, Math.round(value)));

                if (isRedrawPending) return;

                isRedrawPending = true;
                setTimeout(applyPendingLimit, 0);
            },
            {
                label: `Top categories (of ${categoryCount})`,
                min: 1,
                max: maxLimit,
                step: 1,
                width: 200,
                height: 90,
                showSlider: true,
                applyTypedValuesOnEnter: true,
                closeWhenFocusLost: true,
                centredOnPoint: point
            }
        );
    };

    // Gets a value indicating whether the limit is offered: on a chart of more than one category.
    const isOffered = (props) => isCategoryChart(props) && getCategoryCount(props) >= 2;

    /**
     * Gets the menu item offering the limit, as the picker does.
     */
    const getMenuItem = (props) => ({
        section: "Chart data",
        text: "Categories shown...",
        id: "category-limit",
        title: "Limit the categories shown to the top ones, gathering the rest into \""
            + Ren.DateValueChart_SlotAxis.OTHER_LABEL + "\"",
        visible: () => isOffered(props),
        action: () => openEditor(props, Ren.LastRightClickPosition)
    });

    /**
     * Gets the menu item showing or hiding the bar the categories past the limit are gathered into.
     */
    const getShowOtherMenuItem = (props) => ({
        section: "Chart data",
        text: "Show \"" + Ren.DateValueChart_SlotAxis.OTHER_LABEL + "\" category",
        id: "show-other-category",
        title: "Shows the categories past the limit gathered into one bar",
        visible: () => isCategoryChart(props) && isGathered(props),
        ticked: () => props.visualisation?.showOtherCategory !== false,
        action: () => {

            if (props.visualisation.showOtherCategory === false) {
                delete props.visualisation.showOtherCategory;
            }
            else {

                props.visualisation.showOtherCategory = false;
            }

            delete props.visualisation.xRange;

            commitRedraw(props);
        }
    });

    /**
     * Draws the limit as a picker in the given container (see DateValueChart_ColumnPickers), on a
     * chart of more than one category.
     */
    const render = (props, container) => {

        if (!isOffered(props)) return;

        const status = Ren.HtmlUtils.create("button")
            ._addClass(PICKERS_CLASS_NAME + "__picker")
            ._addClass(STATUS_CLASS_NAME)
            ._addClass("js-ren-context-menu-button")
            ._set("type", "button")
            ._set("title", "Limit the categories shown");

        status.appendChild(
            Ren.HtmlUtils.create("span")
                ._addClass(PICKERS_CLASS_NAME + "__label")
                ._textContent("Show:")
        );

        status.appendChild(
            Ren.HtmlUtils.create("span")
                ._addClass(PICKERS_CLASS_NAME + "__value")
                ._textContent(describe(getShownCount(props), getCategoryCount(props)))
        );

        status.appendChild(
            Ren.HtmlUtils.create("span")
                ._addClass(PICKERS_CLASS_NAME + "__pencil")
                ._textContent("✎")
        );

        // Kept from the chart beneath, which may start a drag or selection on it.
        status.addEventListener("mousedown", e => e.stopPropagation());
        status.addEventListener("click", e => {

            e.stopPropagation();
            openEditor(props, { x: e.pageX, y: e.pageY });
        });

        container.appendChild(status);
    };

    /**
     * Colours the bars of the "Other" category grey, upright or across.
     */
    const colourOtherBars = (props) => {

        const otherIndex = props.slotAxis?.otherIndex;

        if (!isCategoryChart(props) || otherIndex == null || !props.chartGroup) return;

        const paths = props.chartGroup.querySelectorAll(".ren-data-series__bar");

        for (let index = 0; index < paths.length; index++) {

            const path = paths[index];
            const datum = Ren.Svg.getDatum(path) ?? Ren.Svg.getDatum(path.parentNode);

            if (!datum) continue;

            const slotIndex = Ren.DateValueChart_SlotAxis.getSlotIndex(datum[props.dateHeading]);

            if (slotIndex !== otherIndex) continue;

            path.style.fill = Ren.DateValueChart_OtherSeries.COLOUR;
            path.parentNode.classList.add(OTHER_CLASS_NAME);
        }
    };

    return {
        OTHER_CLASS_NAME,
        describe,
        getLimit,
        getShownCount,
        getMenuItem,
        getShowOtherMenuItem,
        openEditor,
        render,
        colourOtherBars
    };
})();
