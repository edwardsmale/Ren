describe("Ren.DateValueChart_ChartBrowser", () => {

    const ChartBrowser = Ren.DateValueChart_ChartBrowser;

    const describeLayout = (choiceCount, availableWidth, availableHeight = 2000) => {

        const layout = ChartBrowser.getLayout(choiceCount, availableWidth, availableHeight);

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

        const layout = ChartBrowser.getLayout(3, 2000, 2000);

        // The previews, with the gaps around and between them, and a caption above each.
        expect(layout.width).toBe(12 + 3 * (400 + 12));
        expect(layout.height).toBe(12 + 28 + 260 + 12);
        expect(layout.scrolls).toBe(false);
    });

    test("getLayout_RowsTooTallForTheSpace_ScrollsThem", () => {

        const layout = ChartBrowser.getLayout(9, 2000, 600);

        // The space less the window's title bar.
        expect(layout.height).toBe(600 - 24);
        expect(layout.scrolls).toBe(true);
    });

    const describeGridLayout = (choiceCount, contentWidth, contentHeight) => {

        const layout = ChartBrowser.getGridLayout(choiceCount, contentWidth, contentHeight);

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
