Ren.DateValueChart_Render_AxisLabel = (() => {

    // A heading's font size, the space between the lines of one naming several series, and how
    // far a line reaches out from its baseline, the last two in multiples of the font size.
    const HEADING_FONT_SIZE_PX = 16;
    const LINE_HEIGHT_EM = 1.05;
    const HEADING_ASCENT_EM = 0.8;

    // The distance from a value axis to its tick labels (its ticks' length and padding), the gap
    // between them and the heading, and the heading's distance from a hidden axis.
    const TICK_LABEL_OFFSET_PX = 9;
    const HEADING_GAP_PX = 10;
    const HIDDEN_AXIS_HEADING_OFFSET_PX = 10;

    // A chart narrower than the full size width has its headings, and the gaps around them, drawn
    // smaller, down to the small chart scale at the small chart width, so that they take less of
    // the little room it has.
    const FULL_SIZE_CHART_WIDTH_PX = 800;
    const SMALL_CHART_WIDTH_PX = 400;
    const SMALL_CHART_HEADING_SCALE = 0.75;

    // The scale is kept to steps of this, so that a chart being resized is redrawn for it only
    // now and then, and only once its resizing has paused for the given time.
    const HEADING_SCALE_STEP = 0.05;
    const REFIT_DELAY_MS = 150;

    /**
     * Appends an axis' heading, a line for each of the given lines.  Lines after the first stand
     * nearer the axis, so the first stands furthest out, and the margin is widened to make room
     * (see getHeadingReachPx).
     */
    const appendAxisLabel = (svg, cssClass, lines, rotation = -90) => {

        const axisLabel = Ren.Svg.append(svg, "g", { "class": cssClass });

        axisLabel.style.textAnchor = "middle";

        const label = Ren.Svg.append(Ren.Svg.append(axisLabel, "g"), "text", {
            "class": "ren-axis-label",
            "transform": `rotate(${rotation})`
        });

        // The font size is set with the chart's styles, as it follows the chart's width (see
        // getHeadingFontSizePx), and the lines are spaced in ems to follow it.
        lines.forEach((line, index) => {

            const lineElement = Ren.Svg.append(label, "tspan", {
                "class": "ren-axis-label__line",
                "x": 0,
                "dy": (index === 0 ? -(lines.length - 1) * LINE_HEIGHT_EM : LINE_HEIGHT_EM) + "em"
            });

            lineElement.textContent = line ?? "";
        });
    };

    /**
     * The heading a series' values come from, which is what an axis is named after.  Where the data
     * is split, a series is headed by the split value it covers, so the axis is named after the
     * value column behind it instead - the values on it are that column's, whichever split value's
     * series is nearest to hand.
     */
    const getSeriesSourceHeading = (props, seriesIndex) => getAggregatedColumnLabel(
        props,
        props.seriesSourceHeadings?.[seriesIndex] ?? props.valueHeadings[seriesIndex]
    );

    /**
     * Gets a value column's label as an axis heading: "Average Revenue" where the chart averages
     * its values, and otherwise its label alone.  A column calculated from the averaged values
     * keeps its label, as does one whose label already says it is an average.
     */
    const getAggregatedColumnLabel = (props, columnKey) => {

        const label = getColumnLabel(props, columnKey);

        const columnSettings = props.visualisation?.chartDataGroupingSettings?.groupings
            ?.entries?.[0]?.columns?.[columnKey];

        if (columnSettings?.calcFunction?.length > 0) return label;

        const isAveraged = Ren.ObjectUtils.getEnumValue(
            Ren.AggregationTypeEnum,
            columnSettings?.aggregationType,
            null
        ) === Ren.AggregationTypeEnum.Average;

        if (!isAveraged || label.toLowerCase().startsWith("average ")) return label;

        return "Average " + label;
    };

    /**
     * Gets the lines an axis is headed with where it has no label of its own: the headings of the
     * series shown on it, or failing that of the first series drawn on it, or failing that of the
     * series given.  A chart without a right axis draws all its series on the left.
     */
    const getAxisHeadings = (props, axisName, fallbackIndex) => {

        const hasRightAxis = Ren.DateValueChart_YScales.hasRightAxis(props);
        const indexes = [];

        for (let i = 0; i < props.seriesCount; i++) {

            const seriesAxisName = hasRightAxis
                ? props.series?.[i]?.valueAxis || "leftAxis"
                : "leftAxis";

            if (seriesAxisName === axisName) indexes.push(i);
        }

        const shownIndexes = indexes.filter(i => props.series?.[i]?.isEnabled !== false);
        const namedIndexes = shownIndexes.length > 0
            ? shownIndexes
            : [indexes[0] ?? fallbackIndex];

        // Split series made from one value column share its heading.
        return [...new Set(namedIndexes.map(i => getSeriesSourceHeading(props, i)))];
    };

    /**
     * Gets the lines a value axis is headed with: those of its own label, which may hold line
     * breaks, or the headings of the series drawn on it (see getAxisHeadings).
     */
    const getHeadingLines = (props, axisName) => {

        const label = props.axes?.[axisName]?.label;
        const labelLines = label?.split(/\r?\n/).filter(line => line.trim() !== "") ?? [];

        if (labelLines.length > 0) return labelLines;

        if (!props.isMultiColumn) return [getAggregatedColumnLabel(props, props.valueHeading)];

        return getAxisHeadings(props, axisName, axisName === "rightAxis" ? 1 : 0);
    };

    /**
     * Gets the scale the headings of a chart of the given width are drawn at: 1 at the full size
     * width and wider, falling to the small chart scale at the small chart width.
     */
    const getHeadingScaleForWidth = containerWidth => {

        if (!(containerWidth > 0)) return 1;

        const fraction = (containerWidth - SMALL_CHART_WIDTH_PX)
            / (FULL_SIZE_CHART_WIDTH_PX - SMALL_CHART_WIDTH_PX);
        const scale = SMALL_CHART_HEADING_SCALE
            + (1 - SMALL_CHART_HEADING_SCALE) * Math.min(Math.max(fraction, 0), 1);

        return Math.round(scale / HEADING_SCALE_STEP) * HEADING_SCALE_STEP;
    };

    const getContainerWidth = props => {

        const container = props.guid ? document.querySelector("." + props.guid) : null;

        return container ? container.clientWidth : 0;
    };

    /**
     * Sets the scale the chart's headings are drawn at from its width, as its margins are set,
     * and gets it.
     */
    const fitHeadingScale = props => {

        props.axisHeadingScale = getHeadingScaleForWidth(getContainerWidth(props));

        return props.axisHeadingScale;
    };

    /**
     * Gets the scale the chart's headings are drawn at: the one its margins were made for.
     */
    const getHeadingScale = props => props.axisHeadingScale ?? 1;

    /**
     * Redraws the chart once its resizing pauses, where its width now calls for headings of
     * another size than its margins were made for, as on going full screen.  Resizing alone only
     * restyles a chart, and its margins are set only as it is drawn.
     */
    const refitHeadingScale = (props, containerWidth) => {

        const isStale = width =>
            width > 0 && getHeadingScaleForWidth(width) !== getHeadingScale(props);

        if (!props.redrawChart || !isStale(containerWidth)) return;

        clearTimeout(props.headingRefitTimer);

        props.headingRefitTimer = setTimeout(() => {

            if (props.svg?.isConnected && isStale(getContainerWidth(props))) props.redrawChart();
        }, REFIT_DELAY_MS);
    };

    /** Gets the font size of the headings drawn at the given scale. */
    const getHeadingFontSizePx = headingScale => HEADING_FONT_SIZE_PX * headingScale;

    /**
     * Gets the distance from a value axis to the baseline of its heading's line nearest it, at
     * the given scale: just beyond its tick labels, or nearer where the axis is hidden.
     */
    const getHeadingOffsetPx = (props, axisName, isAxisShown, headingScale) => isAxisShown
        ? TICK_LABEL_OFFSET_PX
            + Ren.DateValueChart_Axes.getTickLabelWidthPx(props, axisName)
            + HEADING_GAP_PX * headingScale
        : HIDDEN_AXIS_HEADING_OFFSET_PX * headingScale;

    /**
     * Gets how far a value axis' heading reaches out from the axis at the given scale, all its
     * lines included.
     */
    const getHeadingReachPx = (props, axisName, isAxisShown, headingScale) =>
        getHeadingOffsetPx(props, axisName, isAxisShown, headingScale)
        + getHeadingFontSizePx(headingScale) * (HEADING_ASCENT_EM
            + (getHeadingLines(props, axisName).length - 1) * LINE_HEIGHT_EM);

    // What a value column is called on the chart (see props.valueColumnLabels).
    const getColumnLabel = (props, column) => props.valueColumnLabels?.[column] ?? column;

    const renderDateValueChartAxisLabel = (props) => {

        // Remove old axis labels before appending new ones (in case of redraw).
        const oldLabels = props.svg.querySelectorAll(
            ".ren-value-axis-label, .ren-value-axis-label-2"
        );

        for (let index = 0; index < oldLabels.length; index++) {
            oldLabels[index].remove();
        }

        // An axis' heading is shown or hidden on its own, apart from the axis itself: a chart
        // can be drawn with its values named but not scaled, or scaled but not named.
        const isPies = Ren.DateValueChart_Pies.isShown(props);
        const showLeftHeading = props.showLeftAxisHeading !== false && !isPies;
        const showRightHeading = props.showRightAxisHeading !== false && !isPies;

        // Headings beneath and above bars drawn across the plot read across as their axes do.
        const isHorizontal = Ren.DateValueChart_HorizontalLayout.isShown(props);
        const leftRotation = isHorizontal ? 0 : -90;
        const rightRotation = isHorizontal ? 0 : 90;

        if (props.isMultiColumn) {

            if (showLeftHeading) {

                appendAxisLabel(
                    props.svg,
                    "ren-value-axis-label",
                    getHeadingLines(props, "leftAxis"),
                    leftRotation
                );
            }

            if (Ren.DateValueChart_YScales.hasRightAxis(props) && showRightHeading) {

                appendAxisLabel(
                    props.svg,
                    "ren-value-axis-label-2",
                    getHeadingLines(props, "rightAxis"),
                    rightRotation
                );
            }
        }
        else if (showLeftHeading) {

            appendAxisLabel(
                props.svg,
                "ren-value-axis-label",
                getHeadingLines(props, "leftAxis"),
                leftRotation
            );
        }
    };

    return {
        fitHeadingScale,
        getHeadingFontSizePx,
        getHeadingLines,
        getHeadingOffsetPx,
        getHeadingReachPx,
        getHeadingScale,
        refitHeadingScale,
        renderDateValueChartAxisLabel
    };
})();
