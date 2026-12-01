describe("Ren.DateValueChart_ChartBrowser", () => {

    const ChartBrowser = Ren.DateValueChart_ChartBrowser;

    // Previews a column wide each, or spanning the given numbers of columns.
    const toSpans = (choices) => Array.isArray(choices) ? choices : new Array(choices).fill(1);

    const describeLayout = (choices, availableWidth, availableHeight = 2000) => {

        const layout = ChartBrowser.getLayout(toSpans(choices), availableWidth, availableHeight);

        return layout.columns + "x" + layout.rows + " of " + layout.previewWidth + "px";
    };

    test("getLayout_UpToThreeCharts_ShowsThemSideBySide", () => {

        expect(describeLayout(1, 2000)).toBe("1x1 of 400px");
        expect(describeLayout(2, 2000)).toBe("2x1 of 400px");
        expect(describeLayout(3, 2000)).toBe("3x1 of 400px");
    });

    test("getLayout_MoreThanThreeCharts_ShowsThemInAGridAsNearSquareAsItCanBe", () => {

        expect(describeLayout(4, 2000)).toBe("2x2 of 400px");
        expect(describeLayout(5, 2000)).toBe("3x2 of 400px");
        expect(describeLayout(9, 2000)).toBe("3x3 of 400px");
        expect(describeLayout(10, 2000)).toBe("4x3 of 400px");
    });

    test("getLayout_RowTooWide_NarrowsThePreviewsToFit", () => {

        // (1152 - 12) / 3 - 12
        expect(describeLayout(3, 1152)).toBe("3x1 of 368px");
    });

    test("getLayout_PreviewsTooNarrow_PutsThemInFewerColumns", () => {

        expect(describeLayout(3, 700)).toBe("2x2 of 332px");
        expect(describeLayout(3, 200)).toBe("1x3 of 300px");
    });

    test("getLayout_WindowSizedToItsPreviews", () => {

        const layout = ChartBrowser.getLayout(toSpans(3), 2000, 2000);

        // The previews, with the gaps around and between them, and a caption above each.
        expect(layout.width).toBe(12 + 3 * (400 + 12));
        expect(layout.height).toBe(12 + 28 + 260 + 12);
        expect(layout.scrolls).toBe(false);
    });

    test("getLayout_RowsTooTallForTheSpace_ScrollsThem", () => {

        const layout = ChartBrowser.getLayout(toSpans(9), 2000, 600);

        // The space less the window's title bar.
        expect(layout.height).toBe(600 - 24);
        expect(layout.scrolls).toBe(true);
    });

    const describeGridLayout = (choices, contentWidth, contentHeight) => {

        const layout = ChartBrowser.getGridLayout(toSpans(choices), contentWidth, contentHeight);

        return layout.columns + " columns of " + layout.previewWidth + "x" + layout.previewHeight + "px";
    };

    test("getGridLayout_WindowMadeLarger_PreviewsFillIt", () => {

        // (1612 - 12) / 3 - 12 wide, and 900 - 12 - 12 - 28 high.
        expect(describeGridLayout(3, 1612, 900)).toBe("3 columns of 521x848px");
    });

    test("getGridLayout_WindowMadeNarrower_PreviewsNarrowedThenPutInFewerColumns", () => {

        expect(describeGridLayout(4, 1000, 640)).toBe("2 columns of 482x274px");
        expect(describeGridLayout(4, 600, 640)).toBe("1 columns of 576x180px");
    });

    test("getGridLayout_WindowMadeShorter_RowsKeptToTheLeastHeightAndScrolled", () => {

        expect(describeGridLayout(9, 1200, 300)).toBe("3 columns of 384x180px");
    });

    const getPointsSpan = xAxisPointCount => ChartBrowser.getPreviewSpan({ xAxisPointCount });

    test("getPreviewSpan_ManyPointsAcrossTheXAxis_SpansColumnsEnoughForThemUpToThree", () => {

        // 60px for the value axis, and 24px a point, in columns of 400px and a gap of 12px.
        expect(getPointsSpan(null)).toBe(1);
        expect(getPointsSpan(12)).toBe(1);
        expect(getPointsSpan(14)).toBe(1);
        expect(getPointsSpan(15)).toBe(2);
        expect(getPointsSpan(31)).toBe(2);
        expect(getPointsSpan(32)).toBe(3);
        expect(getPointsSpan(400)).toBe(3);
    });

    test("getPreviewSpan_SeveralChartsSideBySide_SpansAColumnEachUpToThree", () => {

        const getChartsSpan = multiChartMaxCount => ChartBrowser.getPreviewSpan({
            xAxisPointCount: null,
            chartSettings: { multiChartMaxCount }
        });

        expect(getChartsSpan(2)).toBe(2);
        expect(getChartsSpan(4)).toBe(3);
    });

    test("getLayout_WidePreviews_ColumnsEnoughForTheWidestAndGapsFilledByLaterOnes", () => {

        // A wide one alone, with one either side of it.
        expect(describeLayout([3], 2000)).toBe("3x1 of 400px");
        expect(describeLayout([1, 3, 1], 2000)).toBe("3x2 of 400px");

        // Two wide and two narrow in a grid of three, the last narrow one beside the second
        // wide one.
        expect(describeLayout([2, 2, 1, 1], 2000)).toBe("3x2 of 400px");

        // Spanning no more than the columns that fit.
        expect(describeLayout([3, 1], 700)).toBe("2x2 of 332px");
    });

    test("getGridLayout_WidePreviews_RowsShareTheHeightAsTheyAreFilled", () => {

        // Two rows: 640 - 12 less 2 * (12 + 28), halved.
        expect(describeGridLayout([2, 2, 1, 1], 1248, 640)).toBe("3 columns of 400x274px");
    });
    test("getChartSize_PreviewNarrowerThanAChart_WidenedToAChartsWidthAtTheSameAspectRatio", () => {

        expect(ChartBrowser.getChartSize(400, 250, 1000)).toEqual({ width: 640, height: 400 });
    });

    test("getChartSize_PreviewWiderThanAChart_KeptAtItsSize", () => {

        expect(ChartBrowser.getChartSize(800, 400, 1000)).toEqual({ width: 800, height: 400 });
    });

    test("getChartSize_TooTallForTheSpace_NarrowedToFitAtTheSameAspectRatio", () => {

        expect(ChartBrowser.getChartSize(300, 600, 640)).toEqual({ width: 320, height: 640 });
    });

    test("getChartSize_PreviewNotLaidOut_NoSize", () => {

        expect(ChartBrowser.getChartSize(0, 0, 640)).toBeNull();
    });
});
