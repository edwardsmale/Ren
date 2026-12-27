/**
 * The date/value chart's "Annotations" submenu, which adds, edits and removes the notes and shaded
 * dates drawn on it (see Ren.DateValueChart_Annotations), with items for the period or the note
 * right-clicked, which lead the menu.
 */
Ren.ContextMenuItems_DateValueChart_Annotations = (chart, getClickedPeriod) => {

    const { visualisation, props } = chart;

    const Annotations = Ren.DateValueChart_Annotations;

    const MAX_NAME_LENGTH = 40;

    const hasAnnotations = () => Annotations.getAnnotations(props).length > 0;

    const getShortName = (annotation) => {

        const name = Annotations.getName(annotation);

        return name.length > MAX_NAME_LENGTH ? name.substring(0, MAX_NAME_LENGTH - 1) + "…" : name;
    };

    /**
     * Gets the position in the plot that was right-clicked, for a note to be added at, or the
     * middle of the plot where the click was outside it.
     */
    const getClickedPosition = () => {

        const plot = Annotations.getPlotSize(props);
        const middle = [plot.width / 2, plot.height / 2];
        const clickPosition = Ren.LastRightClickPosition;

        let pointer = clickPosition && props.chartGroup
            ? Ren.Svg.pointer(
                {
                    clientX: clickPosition.x - window.scrollX,
                    clientY: clickPosition.y - window.scrollY
                },
                props.chartGroup
            )
            : middle;

        const isInPlot = pointer[0] >= 0 && pointer[0] <= plot.width
            && pointer[1] >= 0 && pointer[1] <= plot.height;

        if (!isInPlot) pointer = middle;

        return Annotations.getPositionAt(props, pointer[0], pointer[1]);
    };

    /**
     * Gets the period right-clicked, where it can be shaded: a period shorter than a day can't.
     */
    const getAnnotatablePeriod = () => {

        if (!Annotations.isAvailable(props)) return null;
        if (props.datePeriod < Ren.DatePeriodEnum.Day) return null;

        return getClickedPeriod();
    };

    // Unsectioned, so that it follows what was clicked.
    const annotatePeriodMenuItem = {
        text: () => {

            const period = getAnnotatablePeriod();

            return period ? `Annotate ${period.label}...` : "Annotate...";
        },
        id: "chart-annotate-period",
        visible: () => getAnnotatablePeriod() !== null,
        action: () => {

            const period = getAnnotatablePeriod();

            if (!period) return;

            Annotations.edit(visualisation, props, null, {
                from: period.start,
                to: Ren.DateUtils.addDaysToSortableDate(period.end, -1)
            });
        }
    };

    /**
     * Gets the index of the note right-clicked, or null where the right-click was not on one of
     * this chart's.
     */
    const getClickedIndex = () => {

        const target = Ren.LastRightClickTarget;
        const element = target?.closest ? target.closest("[data-annotation-index]") : null;

        if (!element || !props.svg || !props.svg.contains(element)) return null;

        return Number(element.getAttribute("data-annotation-index"));
    };

    const editAnnotationMenuItem = {
        text: "Edit this annotation...",
        id: "chart-edit-annotation",
        visible: () => getClickedIndex() !== null,
        action: () => {

            const index = getClickedIndex();

            if (index !== null) Annotations.edit(visualisation, props, index);
        }
    };

    const removeAnnotationMenuItem = {
        text: "Remove this annotation",
        id: "chart-remove-annotation",
        visible: () => getClickedIndex() !== null,
        action: () => {

            const index = getClickedIndex();

            if (index !== null) Annotations.setAnnotation(visualisation, props, index, null);
        }
    };

    // Lists the chart's annotations, as one that is only shading has no note to right-click.  The
    // submenu is built as the menu opens, so it lists those the chart has then.
    const annotationsMenuItem = {
        section: "Dates",
        text: "Annotations",
        id: "date-value-chart-annotations",
        title: "Notes on the chart, which can shade the dates they are about",
        visible: () => Annotations.isAvailable(props),
        get submenu() {

            const annotations = Annotations.getAnnotations(props);

            const listItems = annotations.map((annotation, index) => ({
                text: annotation ? getShortName(annotation) : "",
                title: "Edit or remove this annotation",
                id: "date-value-chart-annotation-" + index,
                visible: () => !!annotation,
                action: () => Annotations.edit(visualisation, props, index)
            }));

            return [
                {
                    text: "Add annotation...",
                    id: "date-value-chart-annotation-add",
                    title: "Adds a note where the chart was right-clicked, or one shading the "
                        + "dates given",
                    action: () => Annotations.edit(
                        visualisation,
                        props,
                        null,
                        { position: getClickedPosition() }
                    )
                },
                Ren.MENU_SEPARATOR
            ].concat(listItems).concat([
                Ren.MENU_SEPARATOR,
                {
                    text: "Remove all annotations",
                    id: "date-value-chart-annotations-remove-all",
                    visible: () => hasAnnotations(),
                    action: () => Annotations.setAnnotations(
                        visualisation,
                        props,
                        [],
                        props.redrawChart
                    )
                }
            ]);
        }
    };

    return {
        annotatePeriodMenuItem,
        editAnnotationMenuItem,
        removeAnnotationMenuItem,
        annotationsMenuItem
    };
};
