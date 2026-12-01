describe("Ren.DateValueChart_HorizontalLayout", () => {

    const HorizontalLayout = Ren.DateValueChart_HorizontalLayout;
    const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

    // A scale from 0 to 100 across a plot 200 wide.
    const makeScale = () => ({
        getTicks: () => [0, 50, 100],
        getPixel: value => value * 2,
        getDomain: () => [0, 100]
    });

    const makeProps = (overrides) => {

        const svg = document.createElementNS(SVG_NAMESPACE, "svg");
        const chartGroup = Ren.Svg.append(svg, "g", {});
        const scale = makeScale();

        return Object.assign({
            svg,
            chartGroup,
            guid: "horizontal-bars-test",
            chartOrientation: "Horizontal",
            slotAxis: { type: Ren.DateValueChart_SlotAxis.XAxisType.Category, labels: ["A", "B"] },
            dateHeading: "Date",
            valueHeadings: ["Revenue"],
            series: [{ chartType: Ren.SeriesChartTypeEnum.Bar }],
            seriesCount: 1,
            seriesTypeStrings: ["bar"],
            axes: { leftAxis: { yScale: scale }, rightAxis: { yScale: scale }, hiddenAxis: {} },
            innerWidth: 200,
            innerHeight: 100
        }, overrides);
    };

    const row = (slotIndex, revenue) => ({
        Date: Ren.DateValueChart_SlotAxis.getSlotDate(slotIndex),
        Revenue: revenue
    });

    test("isShown_Horizontal_True", () => {

        expect(HorizontalLayout.isShown(makeProps())).toBe(true);
    });

    test("isShown_Vertical_False", () => {

        expect(HorizontalLayout.isShown(makeProps({ chartOrientation: "Vertical" }))).toBe(false);
    });

    test("isShown_NoOrientation_False", () => {

        expect(HorizontalLayout.isShown(makeProps({ chartOrientation: undefined }))).toBe(false);
    });

    test("truncateLabel_FitsWithin150px_Unchanged", () => {

        expect(HorizontalLayout.truncateLabel("Stationery", 12)).toBe("Stationery");
    });

    test("truncateLabel_WiderThan150px_CutShortWithEllipsisWithin150px", () => {

        const label = "Office furniture, chairs, desks and filing cabinets";
        const truncated = HorizontalLayout.truncateLabel(label, 12);

        expect(truncated.endsWith("…")).toBe(true);
        expect(label.startsWith(truncated.slice(0, -1))).toBe(true);
        expect(Ren.TextUtils.measureText(truncated)).toBeLessThanOrEqual(150);
    });

    test("getCategoryLabelWidthPx_LongName_CappedAt150", () => {

        const props = makeProps({
            slotAxis: {
                type: Ren.DateValueChart_SlotAxis.XAxisType.Category,
                labels: ["A", "Office furniture, chairs, desks and filing cabinets"]
            }
        });

        expect(HorizontalLayout.getCategoryLabelWidthPx(props)).toBe(150);
    });

    test("getCategoryLabelWidthPx_ShortNames_WidestName", () => {

        const props = makeProps();
        const fontSizePx = Ren.DateValueChart_StyleBuilders.axisTickLabelClasses[0]
            .defaultFontSizePx;

        expect(HorizontalLayout.getCategoryLabelWidthPx(props))
            .toBe(Math.ceil(Ren.TextUtils.measureText("A") * fontSizePx / 12));
    });

    test("getMarginsPx_SingleAxis_NamesOnLeftAndDefaultTop", () => {

        const props = makeProps({ showLeftAxisHeading: false });
        const margins = HorizontalLayout.getMarginsPx(props, 1);

        expect(margins.left).toBe(HorizontalLayout.getCategoryLabelWidthPx(props) + 19);
        expect(margins.top).toBe(20);
        expect(margins.bottom).toBeGreaterThan(9);
    });

    test("renderSeries_OneBarPerRow_DrawnAcrossItsBandFromZero", () => {

        const props = makeProps();

        HorizontalLayout.renderSeries(props, [row(0, 50), row(1, 25)]);

        const bars = props.chartGroup.querySelectorAll(".ren-bar.ren-horizontal path");

        expect(bars.length).toBe(2);

        // Each band is 50 high, its bars 80% of it, the first band's from 5 to 45.
        expect(bars[0].getAttribute("d")).toBe("M0,5H100V45H0Z");
        expect(bars[1].getAttribute("d")).toBe("M0,55H50V95H0Z");
    });

    test("renderSeries_Bar_TooltipNamesBandAndSeries", () => {

        const props = makeProps();

        HorizontalLayout.renderSeries(props, [row(1, 25)]);

        const title = props.chartGroup.querySelector(".ren-bar.ren-horizontal title");

        expect(title.textContent).toBe("B\nRevenue: 25");
    });

    test("renderSeries_RowInNoBand_Skipped", () => {

        const props = makeProps();

        HorizontalLayout.renderSeries(props, [row(5, 25)]);

        expect(props.chartGroup.querySelectorAll(".ren-bar").length).toBe(0);
    });

    test("renderSeries_Stacked_SecondSeriesStartsWhereFirstEnds", () => {

        const props = makeProps({
            valueHeadings: ["Revenue", "Cost"],
            series: [{}, {}],
            seriesCount: 2,
            seriesTypeStrings: ["bar", "bar"],
            barLayout: Ren.BarLayoutEnum.Stacked
        });

        HorizontalLayout.renderSeries(props, [{ Date: row(0).Date, Revenue: 30, Cost: 20 }]);

        const costBar = props.chartGroup.querySelector(".ren-series-2 .ren-bar path");

        expect(costBar.getAttribute("d")).toBe("M60,5H100V45H60Z");
    });

    test("renderSeries_LineSeries_StemAcrossFromZeroEndingInCircle", () => {

        const props = makeProps({
            series: [{ chartType: Ren.SeriesChartTypeEnum.Line }],
            seriesTypeStrings: ["line"]
        });

        HorizontalLayout.renderSeries(props, [row(0, 50), row(1, 25)]);

        const lines = props.chartGroup.querySelectorAll(".ren-line.ren-horizontal");

        expect(props.chartGroup.querySelectorAll(".ren-bar").length).toBe(0);
        expect(lines.length).toBe(2);
        expect(lines[0].querySelector(".ren-data-series__line-path").getAttribute("d"))
            .toBe("M0,25H100");

        const circle = lines[1].querySelector("circle.ren-data-series__point");

        expect(circle.getAttribute("cx")).toBe("50");
        expect(circle.getAttribute("cy")).toBe("75");
    });

    test("renderSeries_TwoLineSeries_SpreadDownTheBand", () => {

        const props = makeProps({
            valueHeadings: ["Revenue", "Cost"],
            series: [{}, {}],
            seriesCount: 2,
            seriesTypeStrings: ["line", "line"]
        });

        HorizontalLayout.renderSeries(props, [{ Date: row(0).Date, Revenue: 30, Cost: 20 }]);

        const costLine = props.chartGroup
            .querySelector(".ren-series-2 .ren-data-series__line-path");

        // The band's room, from 5 to 45, is shared, the second line in the middle of its half.
        expect(costLine.getAttribute("d")).toBe("M0,35H40");
    });

    test("renderCategoryAxis_LongName_TruncatedWithFullNameAsTooltip", () => {

        const longName = "Office furniture, chairs, desks and filing cabinets";
        const props = makeProps({
            slotAxis: {
                type: Ren.DateValueChart_SlotAxis.XAxisType.Category,
                labels: ["A", longName]
            }
        });

        HorizontalLayout.renderCategoryAxis(props);

        const texts = props.chartGroup.querySelectorAll(".ren-category-axis text");

        expect(texts.length).toBe(2);
        expect(texts[0].textContent).toBe("A");
        expect(texts[0].querySelector("title")).toBeNull();
        expect(texts[1].querySelector("title").textContent).toBe(longName);
    });

    test("thinCategoryAxisLabels_BandsTallerThanALine_AllShown", () => {

        const props = makeProps();

        HorizontalLayout.renderCategoryAxis(props);
        HorizontalLayout.thinCategoryAxisLabels(props, 1);

        const ticks = props.chartGroup.querySelectorAll(".ren-category-axis .tick");

        expect(ticks[0].style.display).toBe("");
        expect(ticks[1].style.display).toBe("");
    });

    test("thinCategoryAxisLabels_BandsShorterThanALine_EvenlySpacedFewShown", () => {

        const props = makeProps({
            slotAxis: {
                type: Ren.DateValueChart_SlotAxis.XAxisType.Category,
                labels: ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"]
            }
        });

        HorizontalLayout.renderCategoryAxis(props);

        // Drawn 50 high, each band is 5 high, so two lines of text cover five bands.
        HorizontalLayout.thinCategoryAxisLabels(props, 0.5);

        const ticks = props.chartGroup.querySelectorAll(".ren-category-axis .tick");
        const shown = [];

        for (let index = 0; index < ticks.length; index++) {

            if (ticks[index].style.display !== "none") shown.push(index);
        }

        expect(shown[0]).toBe(0);
        expect(shown.length).toBeGreaterThan(1);
        expect(shown.length).toBeLessThan(ticks.length);
    });

    test("renderCategoryAxis_DateChart_BandPerPeriod", () => {

        const props = makeProps({
            slotAxis: null,
            datePeriod: Ren.DatePeriodEnum.Month,
            xScale: {
                getDomain: () => [
                    new Date(Date.UTC(2026, 0, 1)),
                    new Date(Date.UTC(2026, 3, 1))
                ]
            }
        });

        HorizontalLayout.renderCategoryAxis(props);

        expect(props.chartGroup.querySelectorAll(".ren-category-axis .tick").length).toBe(3);
    });
});
