/**
 * Draws a bar chart's bars across the plot rather than up it: a band down the left for each
 * category, bin or period, named there, with the values read off an axis along the bottom, and the
 * right axis' values off one along the top.  A chart is drawn this way where its barOrientation is
 * "Horizontal".
 *
 * The value axes' scales are ranged across the plot's width rather than up its height (see
 * Ren.DateValueChart_YScales), so the axes, gridlines and labels read them as they are.
 */
Ren.DateValueChart_HorizontalBars = (() => {

    const BarOrientation = {
        Vertical: "Vertical",
        Horizontal: "Horizontal"
    };

    // The widest a category's name is drawn, before it is cut short with an ellipsis.
    const MAX_CATEGORY_LABEL_WIDTH_PX = 150;
    const ELLIPSIS = "…";

    // An axis' tick length and the padding between it and its labels, as Ren.ChartSvgAxis draws.
    const TICK_LABEL_OFFSET_PX = 9;

    // The height of a band's name, in lines of its font size, with room between it and the next.
    const LABEL_LINE_HEIGHT = 1.2;
    const EDGE_GAP_PX = 10;
    const DEFAULT_TOP_MARGIN_PX = 20;

    // A tick label's height as a multiple of its font size, and a heading's reach above and below
    // its baseline, and between its lines, in multiples of the heading's font size.
    const TICK_LABEL_HEIGHT_EM = 1.2;
    const HEADING_ASCENT_EM = 0.8;
    const HEADING_DESCENT_EM = 0.25;
    const HEADING_LINE_HEIGHT_EM = 1.05;
    const HEADING_GAP_PX = 10;

    // The share of a category's band left empty between its bars and the next category's.
    const BAND_PADDING = 0.2;

    // The gap between a bar's end and its value label.
    const VALUE_LABEL_GAP_PX = 4;

    // How far apart (in visual pixels) the value axis' ticks are wanted, being as wide as their
    // labels rather than as tall, and the fewest and most it ticks at.
    const VALUE_TICK_SPACING_PX = 80;
    const MIN_VALUE_TICK_COUNT = 2;
    const MAX_VALUE_TICK_COUNT = 10;

    const CATEGORY_AXIS_CLASS = "ren-category-axis";

    /**
     * Gets a value indicating whether the chart draws its bars across the plot: one whose bars are
     * turned on their side, and not drawn as pies.
     */
    const isShown = props => props?.barOrientation === BarOrientation.Horizontal
        && !Ren.DateValueChart_Pies.isShown(props);

    const toSingleLine = label => String(label ?? "").replace(/\n/g, " ");

    /**
     * Gets the bands down a slot axis' plot: one per category or bin, in the axis' order.
     */
    const getSlotBands = props => {

        const labels = [];

        for (let index = 0; index < props.slotAxis.labels.length; index++) {
            labels.push(toSingleLine(props.slotAxis.labels[index]));
        }

        return {
            labels,
            getIndex: date => Ren.DateValueChart_SlotAxis.getSlotIndex(date)
        };
    };

    /**
     * Gets the starts of the periods across a date chart's domain: the axis' own start first,
     * standing in for a part-filled first period, as the date axis ticks them.
     */
    const getPeriodStarts = props => {

        const domain = props.xScale.getDomain();
        const timeInterval = props.isAllTime
            ? null
            : Ren.DateValueChartCalculator.getTimeInterval(props.datePeriod);

        if (!timeInterval) return [domain[0]];

        const periodStarts = timeInterval.getPeriodStarts(domain[0], domain[1]);
        const starts = [];

        for (let index = 0; index < periodStarts.length; index++) {

            const date = periodStarts[index];
            const start = Ren.DateValueChartCalculator.startOfAxisPeriod(date, props.datePeriod);

            if (!start || start.getTime() === date.getTime()) starts.push(date);
        }

        if (starts.length === 0 || starts[0] > domain[0]) starts.unshift(domain[0]);

        return starts;
    };

    /**
     * Gets the bands down a date chart's plot: one per period, earliest first, each holding the
     * rows whose period's middle falls in it.
     */
    const getDateBands = props => {

        const starts = getPeriodStarts(props);
        const tickFormat = Ren.DateValueChart_DateTickFormat.getChartTickFormat(props);
        const startTimes = [];
        const labels = [];

        for (let index = 0; index < starts.length; index++) {

            const periodStart = Ren.DateValueChartCalculator
                .startOfAxisPeriod(starts[index], props.datePeriod) || starts[index];

            startTimes.push(starts[index].getTime());
            labels.push(toSingleLine(tickFormat(periodStart)));
        }

        const getIndex = date => {

            if (date == null) return null;

            const time = Ren.DateValueChartCalculator.periodCentre(props, date).getTime();

            if (isNaN(time) || time < startTimes[0]) return null;

            let low = 0;
            let high = startTimes.length - 1;

            while (low < high) {

                const middle = Math.ceil((low + high) / 2);

                if (startTimes[middle] <= time) {
                    low = middle;
                }
                else {

                    high = middle - 1;
                }
            }

            return low;
        };

        return { labels, getIndex };
    };

    /**
     * Gets the bands the plot is cut into from top to bottom, one per category, bin or period:
     * { labels, getIndex(date) }, the band a row's date falls in being null where it is in none.
     */
    const getBands = props => {

        if (props.slotAxis) return getSlotBands(props);

        if (props.xScale) return getDateBands(props);

        return { labels: [], getIndex: () => null };
    };

    const getTickLabelFontSizePx = (props, selector) => {

        const tickLabelClass = Ren.DateValueChart_StyleBuilders.axisTickLabelClasses
            .find(labelClass => labelClass.selector === selector);

        return props.axisLabelFontSize ?? tickLabelClass.defaultFontSizePx;
    };

    const getCategoryFontSizePx = props =>
        getTickLabelFontSizePx(props, ".ren-x-axis text, .ren-category-axis text");

    const getValueFontSizePx = props => getTickLabelFontSizePx(props, ".ren-y-axis text");

    // measureText measures at 12px.
    const measureTextPx = (text, fontSizePx) =>
        Ren.TextUtils.measureText(text) * fontSizePx / 12;

    /**
     * Gets a category's name as it is drawn: whole where it fits in the given width, or cut short
     * with an ellipsis where it doesn't.
     */
    const truncateLabel = (label, fontSizePx, maxWidthPx = MAX_CATEGORY_LABEL_WIDTH_PX) => {

        const text = String(label ?? "");

        if (measureTextPx(text, fontSizePx) <= maxWidthPx) return text;

        let length = text.length;

        while (length > 0
            && measureTextPx(text.substring(0, length).trimEnd() + ELLIPSIS, fontSizePx)
                > maxWidthPx) {

            length--;
        }

        return text.substring(0, length).trimEnd() + ELLIPSIS;
    };

    /**
     * Gets the width of the widest category name as it is drawn, no wider than the most a name is
     * drawn at.
     */
    const getCategoryLabelWidthPx = props => {

        const labels = getBands(props).labels;
        const fontSizePx = getCategoryFontSizePx(props);
        let widestPx = 0;

        for (let index = 0; index < labels.length; index++) {

            widestPx = Math.max(widestPx, measureTextPx(String(labels[index] ?? ""), fontSizePx));
        }

        return Math.ceil(Math.min(widestPx, MAX_CATEGORY_LABEL_WIDTH_PX));
    };

    const getValueAxisReachPx = (props, isAxisShown) => isAxisShown
        ? TICK_LABEL_OFFSET_PX + Math.ceil(getValueFontSizePx(props) * TICK_LABEL_HEIGHT_EM)
        : 0;

    const getHeadingReachPx = (props, axisName, headingScale) => {

        const AxisLabel = Ren.DateValueChart_Render_AxisLabel;
        const lineCount = AxisLabel.getHeadingLines(props, axisName).length;

        return HEADING_GAP_PX * headingScale + AxisLabel.getHeadingFontSizePx(headingScale)
            * (HEADING_ASCENT_EM + HEADING_DESCENT_EM + (lineCount - 1) * HEADING_LINE_HEIGHT_EM);
    };

    /**
     * Gets the room a value axis takes beyond the plot, with its heading: the bottom for the left
     * axis, and the top for the right.
     */
    const getValueAxisMarginPx = (props, axisName, isAxisShown, isHeadingShown, headingScale) => {

        const reachPx = getValueAxisReachPx(props, isAxisShown)
            + (isHeadingShown ? getHeadingReachPx(props, axisName, headingScale) : 0);

        return Math.ceil(Math.max(reachPx + EDGE_GAP_PX / 2, EDGE_GAP_PX));
    };

    /**
     * Gets the room the widest value label takes beyond the end of the longest bar, or none where
     * no series shows its values.
     */
    const getValueLabelReachPx = props => {

        let widestPx = 0;

        for (let index = 0; index < props.seriesCount; index++) {

            const series = props.series?.[index];

            if (!series || series.isEnabled === false || series.showValueLabels === false) continue;

            const axis = props.axes?.[series.valueAxis || "leftAxis"];
            const max = axis?.yExtent?.[1];

            if (!isFinite(max)) continue;

            const text = Ren.ValueFormatter.formatValue(
                max,
                null,
                props.valueColumnFormats?.[index],
                props.valueColumnFormatFunctions?.[index],
                null,
                null,
                null,
                null
            );

            widestPx = Math.max(widestPx, measureTextPx(String(text ?? ""), 12));
        }

        return widestPx > 0 ? Math.ceil(widestPx + VALUE_LABEL_GAP_PX) : 0;
    };

    /**
     * Gets the room each side of the plot keeps: the category names on the left, the left axis'
     * values beneath and the right axis' above, and room on the right for the value labels.
     */
    const getMarginsPx = (props, headingScale) => {

        const hasRightAxis = Ren.DateValueChart_YScales.hasRightAxis(props);
        const isCategoryAxisShown = props.showDateAxis !== false;

        return {
            left: isCategoryAxisShown
                ? getCategoryLabelWidthPx(props) + TICK_LABEL_OFFSET_PX + EDGE_GAP_PX
                : EDGE_GAP_PX,
            right: EDGE_GAP_PX + getValueLabelReachPx(props),
            bottom: getValueAxisMarginPx(
                props,
                "leftAxis",
                props.showLeftAxis !== false,
                props.showLeftAxisHeading !== false,
                headingScale
            ),
            top: hasRightAxis
                ? getValueAxisMarginPx(
                    props,
                    "rightAxis",
                    props.showRightAxis !== false,
                    props.showRightAxisHeading !== false,
                    headingScale
                )
                : DEFAULT_TOP_MARGIN_PX
        };
    };

    /**
     * Gets about how many ticks the value axes are drawn with: as many as the plot's width on
     * screen leaves room for.
     */
    const getValueTickCount = props => {

        if (!(props.scaleX > 0)) return MAX_VALUE_TICK_COUNT;

        const widthPx = props.innerWidth * props.scaleX;

        return Math.min(
            Math.max(Math.floor(widthPx / VALUE_TICK_SPACING_PX), MIN_VALUE_TICK_COUNT),
            MAX_VALUE_TICK_COUNT
        );
    };

    /**
     * Gets where the value axes' headings stand, in visual pixels: the left axis' centred beneath
     * its tick labels, and the right axis' centred above its own.  Each is where the last line
     * of the heading's baseline goes, its earlier lines standing above.
     */
    const getHeadingPositions = (props, scaleX, scaleY, headingScale) => {

        const AxisLabel = Ren.DateValueChart_Render_AxisLabel;
        const fontSizePx = AxisLabel.getHeadingFontSizePx(headingScale);
        const x = props.margin.left + (props.innerWidth * scaleX) / 2;
        const plotBottom = props.margin.top + props.innerHeight * scaleY;
        const leftLineCount = AxisLabel.getHeadingLines(props, "leftAxis").length;

        const leftY = plotBottom
            + getValueAxisReachPx(props, props.showLeftAxis !== false)
            + HEADING_GAP_PX * headingScale
            + fontSizePx * (HEADING_ASCENT_EM + (leftLineCount - 1) * HEADING_LINE_HEIGHT_EM);

        const rightY = props.margin.top
            - getValueAxisReachPx(props, props.showRightAxis !== false)
            - HEADING_GAP_PX * headingScale
            - fontSizePx * HEADING_DESCENT_EM;

        return {
            left: { x, y: leftY },
            right: { x, y: rightY }
        };
    };

    /** Gets the height of each band down the plot. */
    const getBandHeight = (props, bands) => bands.labels.length > 0
        ? props.innerHeight / bands.labels.length
        : props.innerHeight;

    const getBandIndex = (props, bands, d) => {

        const index = bands.getIndex(d[props.dateHeading]);

        return index == null || index < 0 || index >= bands.labels.length ? null : index;
    };

    const getValueFn = (props, seriesIndex) => {

        const heading = props.valueHeadings[seriesIndex];

        return d => d[heading];
    };

    const getSeriesLabel = (props, seriesIndex) =>
        props.series?.[seriesIndex]?.label || props.valueHeadings[seriesIndex];

    const formatValue = (props, seriesIndex, value) => Ren.ValueFormatter.formatValue(
        value,
        null,
        props.valueColumnFormats?.[seriesIndex],
        props.valueColumnFormatFunctions?.[seriesIndex],
        null,
        null,
        null,
        null
    ) ?? "";

    const getTooltipText = (props, seriesIndex, bandLabel, value) => {

        const valueLabel = Ren.ValueFormatter.formatValueSimple(
            value,
            props.valueColumnFormats?.[seriesIndex]
        );

        return `${bandLabel}\n${getSeriesLabel(props, seriesIndex)}: ${valueLabel}`;
    };

    const getScale = (props, seriesIndex) =>
        props.axes[props.series[seriesIndex].valueAxis || "leftAxis"].yScale;

    /**
     * Gets the pixel a scale puts the base of its bars at: zero, or the nearer end of its domain
     * where zero is off it.
     */
    const getBasePixel = scale => {

        const domain = scale.getDomain();
        const low = Math.min(domain[0], domain[1]);
        const high = Math.max(domain[0], domain[1]);

        return scale.getPixel(Math.min(Math.max(0, low), high));
    };

    const appendBar = (props, seriesGroup, seriesIndex, dataIndex, d, value, bandLabel, bounds) => {

        const { x0, x1, y, height } = bounds;

        const bar = Ren.Svg.append(seriesGroup, "g", {
            "class": "ren-bar ren-horizontal",
            "data-index": dataIndex,
            "data-series": seriesIndex + 1
        });

        Ren.Svg.setDatum(bar, d);

        // Drawn from its base to its end, the way its subdivisions run from.
        Ren.Svg.append(bar, "path", {
            "class": "ren-data-series__bar",
            "d": `M${x0},${y}H${x1}V${y + height}H${x0}Z`
        });

        Ren.Svg.append(bar, "title").textContent =
            getTooltipText(props, seriesIndex, bandLabel, value);
    };

    const appendDot = (props, seriesGroup, seriesIndex, dataIndex, d, value, bandLabel, centre) => {

        const { x, y } = centre;

        const point = Ren.Svg.append(seriesGroup, "g", {
            "class": "ren-point",
            "data-index": dataIndex,
            "data-series": seriesIndex + 1
        });

        Ren.Svg.setDatum(point, d);

        Ren.Svg.append(point, "circle", {
            "class": "ren-data-series__point",
            "cx": x,
            "cy": y,
            "r": Ren.DateValueChart_Render.getPointRadius(props, seriesIndex)
        });

        Ren.Svg.append(point, "title").textContent =
            getTooltipText(props, seriesIndex, bandLabel, value);
    };

    /**
     * Appends a line series' line for a row: a stem across from its base to its value, with a
     * circle on the end.
     */
    const appendLine = (props, seriesGroup, seriesIndex, dataIndex, d, value, bandLabel, ends) => {

        const { x0, x1, y } = ends;

        const line = Ren.Svg.append(seriesGroup, "g", {
            "class": "ren-line ren-horizontal",
            "data-index": dataIndex,
            "data-series": seriesIndex + 1
        });

        Ren.Svg.setDatum(line, d);

        Ren.Svg.append(line, "path", {
            "class": "ren-data-series__line-path",
            "d": `M${x0},${y}H${x1}`,
            "fill": "none",
            "stroke-linecap": "round"
        });

        Ren.Svg.append(line, "circle", {
            "class": "ren-data-series__point",
            "cx": x1,
            "cy": y,
            "r": Ren.DateValueChart_Render.getPointRadius(props, seriesIndex)
        });

        Ren.Svg.append(line, "title").textContent =
            getTooltipText(props, seriesIndex, bandLabel, value);
    };

    /**
     * Appends a value label: just beyond the end of its bar, or within a stacked bar's segment.
     * The wrapper is placed in the plot's units and the text offset from it in visual pixels, as
     * a label's text is drawn at its own size whatever the chart's scale.
     */
    const appendValueLabel = (props, labelsGroup, seriesIndex, value, x, y, placement) => {

        const isInside = placement === "inside";
        const isBeforeEnd = placement === "before";

        const wrapper = Ren.Svg.append(labelsGroup, "g", {
            "class": "ren-text-wrapper",
            "transform": `translate(${x}, ${y})`
        });

        const offsetPx = isInside ? 0 : (isBeforeEnd ? -VALUE_LABEL_GAP_PX : VALUE_LABEL_GAP_PX);

        let anchor = "start";

        if (isInside) anchor = "middle";
        else if (isBeforeEnd) anchor = "end";

        const text = Ren.Svg.append(wrapper, "text", {
            "class": isInside
                ? "ren-bar-value-label ren-bar-value-label--inside"
                : "ren-bar-value-label",
            "x": 0,
            "y": 0,
            "dy": "0.32em",
            "text-anchor": anchor,
            "transform": `translate(${offsetPx}, 0)`
        });

        text.textContent = formatValue(props, seriesIndex, value);
    };

    /**
     * Gets the series drawn, in the order they are drawn: in a slot whose series are overlayed,
     * the one reaching furthest on average first, so that the shorter bars are drawn over it.
     */
    const getDrawOrder = (props, data, seriesIndexes) => {

        const averages = new Map();

        for (let index = 0; index < seriesIndexes.length; index++) {

            const valueFn = getValueFn(props, seriesIndexes[index]);
            let total = 0;

            for (let dataIndex = 0; dataIndex < data.length; dataIndex++) {
                total += Math.abs(valueFn(data[dataIndex]) || 0);
            }

            averages.set(seriesIndexes[index], data.length ? total / data.length : 0);
        }

        return seriesIndexes.slice().sort((a, b) => averages.get(b) - averages.get(a));
    };

    const createSeriesGroups = (props, seriesIndex, typeClass) => {

        const seriesNum = seriesIndex + 1;
        const seriesGroup = Ren.Svg.append(props.chartGroup, "g", {
            "class": `ren-series-${seriesNum}`,
            "data-series": seriesNum
        });

        const dataGroup = Ren.Svg.append(seriesGroup, "g", {
            "class": `ren-data-series ${typeClass}`
        });

        const seriesLabelsGroup = Ren.DateValueChart_RenderValueLabels
            .getSeriesLabelsGroup(props, `.ren-series-${seriesNum}`);
        const labelsGroup = Ren.Svg.append(seriesLabelsGroup, "g", {
            "class": "ren-horizontal-bar-value-labels"
        });

        return { dataGroup, labelsGroup };
    };

    /**
     * Draws the bar series across the plot, each band's bars in it: side by side, overlayed or
     * stacked, as the chart's bar layout has them.
     */
    const renderBars = (props, data, bands, barSeriesIndexes) => {

        if (barSeriesIndexes.length === 0) return;

        const Calculator = Ren.DateValueChartCalculator;
        const barLayout = Calculator.getBarLayout(props);
        const isStacked = Calculator.isStackedBarLayout(barLayout);
        const barSlots = Calculator.getBarSlots(props, barSeriesIndexes, barLayout);
        const slotCount = Math.max(barSlots.slotCount, 1);

        const bandHeight = getBandHeight(props, bands);
        const barsHeight = bandHeight * (1 - BAND_PADDING) * (props.barNarrowingRatio || 1);
        const slotHeight = barsHeight / slotCount;

        // Where each stack in each slot has reached, by data index, for a stacked layout.
        const stackTotals = [];

        for (let slot = 0; slot < slotCount; slot++) {
            stackTotals.push(new Array(data.length).fill(0));
        }

        const order = isStacked ? barSeriesIndexes : getDrawOrder(props, data, barSeriesIndexes);

        for (let orderIndex = 0; orderIndex < order.length; orderIndex++) {

            const seriesIndex = order[orderIndex];
            const slot = barSlots.slotBySeriesIndex[seriesIndex] ?? 0;
            const scale = getScale(props, seriesIndex);
            const basePixel = getBasePixel(scale);
            const valueFn = getValueFn(props, seriesIndex);
            const groups = createSeriesGroups(props, seriesIndex, "ren-data-series--bar");

            for (let dataIndex = 0; dataIndex < data.length; dataIndex++) {

                const d = data[dataIndex];
                const bandIndex = getBandIndex(props, bands, d);
                const value = valueFn(d);

                if (bandIndex == null || value == null || isNaN(value)) continue;

                const bandCentre = (bandIndex + 0.5) * bandHeight;
                const y = bandCentre - barsHeight / 2 + slot * slotHeight;

                let x0 = basePixel;
                let x1 = scale.getPixel(value);

                if (isStacked) {

                    const stackBase = stackTotals[slot][dataIndex];

                    stackTotals[slot][dataIndex] = stackBase + value;
                    x0 = scale.getPixel(stackBase);
                    x1 = scale.getPixel(stackBase + value);
                }

                if (!isFinite(x0) || !isFinite(x1)) continue;

                appendBar(
                    props,
                    groups.dataGroup,
                    seriesIndex,
                    dataIndex,
                    d,
                    value,
                    bands.labels[bandIndex],
                    { x0, x1, y, height: slotHeight }
                );

                // A stacked segment's value is labelled within it, and any other bar's beyond its
                // end, which is before its base where the value is negative.
                let labelX = x1;
                let placement = x1 < x0 ? "before" : "after";

                if (isStacked) {

                    labelX = (x0 + x1) / 2;
                    placement = "inside";
                }

                appendValueLabel(
                    props,
                    groups.labelsGroup,
                    seriesIndex,
                    value,
                    labelX,
                    y + slotHeight / 2,
                    placement
                );
            }

            Ren.DateValueChart_SeriesSubdivisions.renderBarMarks(
                props,
                groups.dataGroup,
                seriesIndex
            );

            Ren.DateValueChart_OtherSeries.addTooltip(groups.dataGroup, props, seriesIndex);
        }

        Ren.ChartElementSelection.setupSelectionHandlers(
            props.chartGroup,
            ".ren-bar.ren-horizontal",
            "ren-bar-alt-selected"
        );
    };

    /**
     * Draws the line series across the plot, each band's lines spread evenly down the room its
     * bars take.
     */
    const renderLines = (props, data, bands, lineSeriesIndexes) => {

        if (lineSeriesIndexes.length === 0) return;

        const bandHeight = getBandHeight(props, bands);
        const linesHeight = bandHeight * (1 - BAND_PADDING) * (props.barNarrowingRatio || 1);
        const lineSpacing = linesHeight / lineSeriesIndexes.length;

        for (let index = 0; index < lineSeriesIndexes.length; index++) {

            const seriesIndex = lineSeriesIndexes[index];
            const scale = getScale(props, seriesIndex);
            const basePixel = getBasePixel(scale);
            const valueFn = getValueFn(props, seriesIndex);
            const groups = createSeriesGroups(props, seriesIndex, "ren-data-series--line");

            for (let dataIndex = 0; dataIndex < data.length; dataIndex++) {

                const d = data[dataIndex];
                const bandIndex = getBandIndex(props, bands, d);
                const value = valueFn(d);

                if (bandIndex == null || value == null || isNaN(value)) continue;

                const bandCentre = (bandIndex + 0.5) * bandHeight;
                const y = bandCentre - linesHeight / 2 + (index + 0.5) * lineSpacing;
                const x1 = scale.getPixel(value);

                if (!isFinite(basePixel) || !isFinite(x1)) continue;

                appendLine(
                    props,
                    groups.dataGroup,
                    seriesIndex,
                    dataIndex,
                    d,
                    value,
                    bands.labels[bandIndex],
                    { x0: basePixel, x1, y }
                );

                appendValueLabel(
                    props,
                    groups.labelsGroup,
                    seriesIndex,
                    value,
                    x1,
                    y,
                    x1 < basePixel ? "before" : "after"
                );
            }

            Ren.DateValueChart_OtherSeries.addTooltip(groups.dataGroup, props, seriesIndex);
        }
    };

    /** Draws the dot series, each dot at the middle of its band. */
    const renderDots = (props, data, bands, dotSeriesIndexes) => {

        const bandHeight = getBandHeight(props, bands);

        for (let index = 0; index < dotSeriesIndexes.length; index++) {

            const seriesIndex = dotSeriesIndexes[index];
            const scale = getScale(props, seriesIndex);
            const valueFn = getValueFn(props, seriesIndex);
            const groups = createSeriesGroups(props, seriesIndex, "ren-data-series--point");

            for (let dataIndex = 0; dataIndex < data.length; dataIndex++) {

                const d = data[dataIndex];
                const bandIndex = getBandIndex(props, bands, d);
                const value = valueFn(d);

                if (bandIndex == null || value == null || isNaN(value)) continue;

                const x = scale.getPixel(value);
                const y = (bandIndex + 0.5) * bandHeight;

                if (!isFinite(x)) continue;

                appendDot(
                    props,
                    groups.dataGroup,
                    seriesIndex,
                    dataIndex,
                    d,
                    value,
                    bands.labels[bandIndex],
                    { x, y }
                );

                appendValueLabel(props, groups.labelsGroup, seriesIndex, value, x, y, "after");
            }

            Ren.DateValueChart_OtherSeries.addTooltip(groups.dataGroup, props, seriesIndex);
        }
    };

    /**
     * Draws the chart's series across the plot: those drawn as lines as lines, those drawn as dots
     * as dots, and the rest as bars.
     */
    const renderSeries = (props, data) => {

        const barSeriesIndexes = [];
        const lineSeriesIndexes = [];
        const dotSeriesIndexes = [];

        for (let index = 0; index < props.seriesCount; index++) {

            if (props.series[index].isEnabled === false) continue;

            const typeString = props.seriesTypeStrings[index];

            if (typeString === "point") {
                dotSeriesIndexes.push(index);
            }
            else if (typeString === "line") {

                lineSeriesIndexes.push(index);
            }
            else {

                barSeriesIndexes.push(index);
            }
        }

        const bands = getBands(props);

        renderBars(props, data, bands, barSeriesIndexes);
        renderLines(props, data, bands, lineSeriesIndexes);
        renderDots(props, data, bands, dotSeriesIndexes);
    };

    /**
     * Draws the bands' names down the left of the plot, each beside its band, cut short where it
     * is too long and then carrying its whole name as a tooltip.
     */
    const renderCategoryAxis = props => {

        const bands = getBands(props);
        const labels = bands.labels;
        const bandHeight = getBandHeight(props, bands);
        const fontSizePx = getCategoryFontSizePx(props);

        const axisGroup = Ren.Svg.append(props.chartGroup, "g", {
            "class": `ren-axis ${CATEGORY_AXIS_CLASS}`,
            "fill": "none",
            "font-size": 10,
            "font-family": "sans-serif",
            "text-anchor": "end"
        });

        Ren.Svg.append(axisGroup, "path", {
            "class": "domain",
            "stroke": "#000",
            "d": `M0,0V${props.innerHeight}`
        });

        for (let index = 0; index < labels.length; index++) {

            const label = String(labels[index] ?? "");
            const drawnLabel = truncateLabel(label, fontSizePx);

            const tickGroup = Ren.Svg.append(axisGroup, "g", {
                "class": "tick",
                "transform": `translate(0, ${(index + 0.5) * bandHeight})`
            });

            const wrapper = Ren.Svg.append(tickGroup, "g", { "class": "ren-text-wrapper" });

            const text = Ren.Svg.append(wrapper, "text", {
                "fill": "#000",
                "dy": "0.32em",
                "transform": `translate(${-TICK_LABEL_OFFSET_PX}, 0)`
            });

            text.textContent = drawnLabel;

            if (drawnLabel !== label) Ren.Svg.append(text, "title").textContent = label;
        }

        Ren.DateValueChart_Visibility.setShown(
            props,
            "." + CATEGORY_AXIS_CLASS,
            props.showDateAxis !== false
        );
    };

    /**
     * Shows as many of the bands' names as fit down the plot at the size it is drawn: every one
     * where the bands are as tall as a line of text, and otherwise an evenly spaced few, the full
     * names still being in the bars' tooltips.
     */
    const thinCategoryAxisLabels = (props, scaleY) => {

        if (!isShown(props) || !props.chartGroup || !(scaleY > 0)) return;

        const ticks = props.chartGroup.querySelectorAll(`.${CATEGORY_AXIS_CLASS} g.tick`);

        if (ticks.length === 0) return;

        const bandHeightPx = props.innerHeight / ticks.length * scaleY;
        const lineHeightPx = getCategoryFontSizePx(props) * LABEL_LINE_HEIGHT;
        const step = Math.max(1, Math.ceil(lineHeightPx / bandHeightPx));

        for (let index = 0; index < ticks.length; index++) {
            ticks[index].style.display = index % step === 0 ? "" : "none";
        }
    };

    /**
     * Draws a value axis into its group, emptied first: the left axis along the bottom of the
     * plot, and the right axis along its top.
     */
    const drawValueAxis = (props, axisGroup, axis, isRight, tickFormat) => {

        axisGroup.replaceChildren();

        const options = {
            tickValues: axis.yScale.getTicks(props.valueAxisTickCount),
            tickFormat
        };

        if (isRight) {

            Ren.ChartSvgAxis.renderTopAxis(axisGroup, axis.yScale, options);
        }
        else {

            Ren.ChartSvgAxis.renderBottomAxis(axisGroup, axis.yScale, options);
        }
    };

    return {
        BarOrientation,
        MAX_CATEGORY_LABEL_WIDTH_PX,
        CATEGORY_AXIS_CLASS,
        isShown,
        truncateLabel,
        getCategoryLabelWidthPx,
        getMarginsPx,
        getValueTickCount,
        getHeadingPositions,
        renderSeries,
        renderCategoryAxis,
        thinCategoryAxisLabels,
        drawValueAxis
    };
})();
