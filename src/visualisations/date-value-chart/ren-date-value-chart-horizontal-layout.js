/**
 * Draws a chart across the plot rather than up it: a band down the left for each category, bin or
 * period, named there, its bars, lines and dots running across it, with the values read off an axis
 * along the bottom, and the right axis' values off one along the top.  A chart is drawn this way
 * where its chartOrientation is "Horizontal".
 *
 * The value axes' scales are ranged across the plot's width rather than up its height (see
 * Ren.DateValueChart_YScales), so the axes, gridlines and labels read them as they are.
 */
Ren.DateValueChart_HorizontalLayout = (() => {

    const ChartOrientation = {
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

    // Where a value label goes: beyond the end of its mark, before it, or within it, with the text
    // anchored and offset, in visual pixels, to suit.
    const VALUE_LABEL_PLACEMENTS = {
        after: { anchor: "start", offsetPx: VALUE_LABEL_GAP_PX },
        before: { anchor: "end", offsetPx: -VALUE_LABEL_GAP_PX },
        inside: { anchor: "middle", offsetPx: 0 }
    };

    // How far apart (in visual pixels) the value axis' ticks are wanted, being as wide as their
    // labels rather than as tall, and the fewest and most it ticks at.
    const VALUE_TICK_SPACING_PX = 80;
    const MIN_VALUE_TICK_COUNT = 2;
    const MAX_VALUE_TICK_COUNT = 10;

    const CATEGORY_AXIS_CLASS = "ren-category-axis";

    /**
     * Gets a value indicating whether the chart is drawn across the plot: one turned on its side,
     * and not drawn as pies.
     */
    const isShown = props => props?.chartOrientation === ChartOrientation.Horizontal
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

            widestPx = Math.max(widestPx, measureTextPx(formatValue(props, index, max), 12));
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

    /**
     * Appends the group holding a row's mark for a series, which carries the row and a tooltip
     * naming its band and value.
     */
    const appendMarkGroup = (props, dataGroup, className, seriesIndex, row) => {

        const group = Ren.Svg.append(dataGroup, "g", {
            "class": className,
            "data-index": row.dataIndex,
            "data-series": seriesIndex + 1
        });

        Ren.Svg.setDatum(group, row.d);

        Ren.Svg.append(group, "title").textContent =
            getTooltipText(props, seriesIndex, row.bandLabel, row.value);

        return group;
    };

    const appendCircle = (props, parentNode, seriesIndex, x, y) => {

        Ren.Svg.append(parentNode, "circle", {
            "class": "ren-data-series__point",
            "cx": x,
            "cy": y,
            "r": Ren.DateValueChart_Render.getPointRadius(props, seriesIndex)
        });
    };

    // Drawn from its base to its end, the way its subdivisions run from.
    const appendBar = (props, dataGroup, seriesIndex, row, x0, x1, y, height) => {

        const bar = appendMarkGroup(props, dataGroup, "ren-bar ren-horizontal", seriesIndex, row);

        Ren.Svg.append(bar, "path", {
            "class": "ren-data-series__bar",
            "d": `M${x0},${y}H${x1}V${y + height}H${x0}Z`
        });
    };

    // A stem across from its base to its value, with a circle on the end.
    const appendLine = (props, dataGroup, seriesIndex, row, x0, x1, y) => {

        const line = appendMarkGroup(props, dataGroup, "ren-line ren-horizontal", seriesIndex, row);

        Ren.Svg.append(line, "path", {
            "class": "ren-data-series__line-path",
            "d": `M${x0},${y}H${x1}`,
            "fill": "none",
            "stroke-linecap": "round"
        });

        appendCircle(props, line, seriesIndex, x1, y);
    };

    const appendDot = (props, dataGroup, seriesIndex, row, x, y) => {

        const point = appendMarkGroup(props, dataGroup, "ren-point", seriesIndex, row);

        appendCircle(props, point, seriesIndex, x, y);
    };

    /**
     * Appends a value label: beyond the end of its mark, before it where the mark runs back from
     * its base, or within a stacked bar's segment.  The wrapper is placed in the plot's units and
     * the text offset from it in visual pixels, as a label's text is drawn at its own size whatever
     * the chart's scale.
     */
    const appendValueLabel = (props, labelsGroup, seriesIndex, value, x, y, placement) => {

        const wrapper = Ren.Svg.append(labelsGroup, "g", {
            "class": "ren-text-wrapper",
            "transform": `translate(${x}, ${y})`
        });

        const text = Ren.Svg.append(wrapper, "text", {
            "class": placement === VALUE_LABEL_PLACEMENTS.inside
                ? "ren-bar-value-label ren-bar-value-label--inside"
                : "ren-bar-value-label",
            "x": 0,
            "y": 0,
            "dy": "0.32em",
            "text-anchor": placement.anchor,
            "transform": `translate(${placement.offsetPx}, 0)`
        });

        text.textContent = formatValue(props, seriesIndex, value);
    };

    // Gets where a value label goes beyond the end of a mark running from x0 to x1.
    const getEndPlacement = (x0, x1) => x1 < x0
        ? VALUE_LABEL_PLACEMENTS.before
        : VALUE_LABEL_PLACEMENTS.after;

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

    /**
     * Draws a series into groups of its own, calling drawRow(groups, row) for each row it plots,
     * one with a value in a band: { d, dataIndex, bandIndex, bandLabel, value }.  Returns the
     * groups, { dataGroup, labelsGroup }, its marks being in the first.
     */
    const drawSeries = (props, data, bands, seriesIndex, typeClass, drawRow) => {

        const seriesNumber = seriesIndex + 1;
        const seriesGroup = Ren.Svg.append(props.chartGroup, "g", {
            "class": `ren-series-${seriesNumber}`,
            "data-series": seriesNumber
        });

        const dataGroup = Ren.Svg.append(seriesGroup, "g", {
            "class": `ren-data-series ${typeClass}`
        });

        const seriesLabelsGroup = Ren.DateValueChart_RenderValueLabels
            .getSeriesLabelsGroup(props, `.ren-series-${seriesNumber}`);
        const labelsGroup = Ren.Svg.append(seriesLabelsGroup, "g", {
            "class": "ren-horizontal-bar-value-labels"
        });

        const groups = { dataGroup, labelsGroup };
        const valueFn = getValueFn(props, seriesIndex);

        for (let dataIndex = 0; dataIndex < data.length; dataIndex++) {

            const d = data[dataIndex];
            const bandIndex = getBandIndex(props, bands, d);
            const value = valueFn(d);

            if (bandIndex == null || value == null || isNaN(value)) continue;

            drawRow(groups, { d, dataIndex, bandIndex, bandLabel: bands.labels[bandIndex], value });
        }

        Ren.DateValueChart_OtherSeries.addTooltip(dataGroup, props, seriesIndex);

        return groups;
    };

    /**
     * Gets the room down each band its bars, or lines, are spread across, centred in the band.
     */
    const getMarksHeight = (props, bandHeight) =>
        bandHeight * (1 - BAND_PADDING) * (props.barNarrowingRatio || 1);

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
        const barsHeight = getMarksHeight(props, bandHeight);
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

            const drawRow = (groups, row) => {

                const y = (row.bandIndex + 0.5) * bandHeight - barsHeight / 2 + slot * slotHeight;

                let x0 = basePixel;
                let x1 = scale.getPixel(row.value);

                if (isStacked) {

                    const stackBase = stackTotals[slot][row.dataIndex];

                    stackTotals[slot][row.dataIndex] = stackBase + row.value;
                    x0 = scale.getPixel(stackBase);
                    x1 = scale.getPixel(stackBase + row.value);
                }

                if (!isFinite(x0) || !isFinite(x1)) return;

                appendBar(props, groups.dataGroup, seriesIndex, row, x0, x1, y, slotHeight);

                // A stacked segment's value is labelled within it.
                if (isStacked) {

                    appendValueLabel(
                        props,
                        groups.labelsGroup,
                        seriesIndex,
                        row.value,
                        (x0 + x1) / 2,
                        y + slotHeight / 2,
                        VALUE_LABEL_PLACEMENTS.inside
                    );
                }
                else {

                    appendValueLabel(
                        props,
                        groups.labelsGroup,
                        seriesIndex,
                        row.value,
                        x1,
                        y + slotHeight / 2,
                        getEndPlacement(x0, x1)
                    );
                }
            };

            const { dataGroup } =
                drawSeries(props, data, bands, seriesIndex, "ren-data-series--bar", drawRow);

            Ren.DateValueChart_SeriesSubdivisions.renderBarMarks(props, dataGroup, seriesIndex);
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
        const linesHeight = getMarksHeight(props, bandHeight);
        const lineSpacing = linesHeight / lineSeriesIndexes.length;

        for (let index = 0; index < lineSeriesIndexes.length; index++) {

            const seriesIndex = lineSeriesIndexes[index];
            const scale = getScale(props, seriesIndex);
            const basePixel = getBasePixel(scale);

            const drawRow = (groups, row) => {

                const y = (row.bandIndex + 0.5) * bandHeight - linesHeight / 2
                    + (index + 0.5) * lineSpacing;
                const x1 = scale.getPixel(row.value);

                if (!isFinite(basePixel) || !isFinite(x1)) return;

                appendLine(props, groups.dataGroup, seriesIndex, row, basePixel, x1, y);

                appendValueLabel(
                    props,
                    groups.labelsGroup,
                    seriesIndex,
                    row.value,
                    x1,
                    y,
                    getEndPlacement(basePixel, x1)
                );
            };

            drawSeries(props, data, bands, seriesIndex, "ren-data-series--line", drawRow);
        }
    };

    /** Draws the dot series, each dot at the middle of its band. */
    const renderDots = (props, data, bands, dotSeriesIndexes) => {

        const bandHeight = getBandHeight(props, bands);

        for (let index = 0; index < dotSeriesIndexes.length; index++) {

            const seriesIndex = dotSeriesIndexes[index];
            const scale = getScale(props, seriesIndex);
            const basePixel = getBasePixel(scale);

            const drawRow = (groups, row) => {

                const x = scale.getPixel(row.value);
                const y = (row.bandIndex + 0.5) * bandHeight;

                if (!isFinite(x)) return;

                appendDot(props, groups.dataGroup, seriesIndex, row, x, y);

                appendValueLabel(
                    props,
                    groups.labelsGroup,
                    seriesIndex,
                    row.value,
                    x,
                    y,
                    getEndPlacement(basePixel, x)
                );
            };

            drawSeries(props, data, bands, seriesIndex, "ren-data-series--point", drawRow);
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
        ChartOrientation,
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
