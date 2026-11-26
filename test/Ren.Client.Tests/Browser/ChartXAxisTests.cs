using Microsoft.Playwright;

namespace Ren.Client.Tests.Browser;

// These tests cover charts drawn across a column's categories, or as a histogram of a column's
// numbers, rather than across dates, chosen through the chart's "X axis" item.
[TestClass]
public class ChartXAxisTests : BrowserTest
{
    // Eight order lines, half Nuts (605 between them) and half Screws (355), over 2024.
    private const string Fixture = "ported/DateValueChartTest06.html";

    private async Task CreateChartAsync(params string[] columnHeadings)
    {
        await Ren.OpenAsync(Fixture);
        await Ren.Report.SelectColumnsAsync(columnHeadings);
        await DateValueChart.CreateFromColumnHeadingAsync(Ren, columnHeadings[0]);
    }

    private async Task<string[]> ValuesAsync() => (await DateValueChart.DateValuesAsync(Ren)).Values.ToArray();

    [TestMethod("a chart across a text column's categories draws a bar per category, greatest first")]
    public async Task AChartAcrossATextColumnsCategoriesDrawsABarPerCategory()
    {
        await CreateChartAsync("Category", "Order Lines");

        await DateValueChart.ClickMenuPathAsync(Ren, "X axis", "Categories of", "Category");

        await Poll(() => DateValueChart.XAxisLabelsAsync(Ren)).ToEqual(new[] { "Nuts", "Screws" });
        await Poll(ValuesAsync).ToEqual(new[] { "605", "355" });

        // The split by the same column is dropped, leaving the one series.
        await Poll(() => DateValueChart.SeriesCountAsync(Ren)).ToBe(1);
    }

    [TestMethod("a chart across a text column's categories names each bar by its category")]
    public async Task AChartAcrossATextColumnsCategoriesNamesEachBarByItsCategory()
    {
        await CreateChartAsync("Category", "Order Lines");

        await DateValueChart.ClickMenuPathAsync(Ren, "X axis", "Categories of", "Category");
        await Poll(() => DateValueChart.XAxisLabelsAsync(Ren)).ToEqual(new[] { "Nuts", "Screws" });

        await DateValueChart.ClickSeriesMenuPathAsync(Ren, 1, "Labels", "Names in bars");

        var names = Ren.Root.Locator(".ren-bar-series-name-label");

        await Poll(async () => (await names.EvaluateAllAsync<string[]>(
            "labels => labels.map(label => label.getAttribute('data-full-name'))")))
            .ToEqual(new[] { "Nuts", "Screws" });
    }

    [TestMethod("a histogram of a number column counts the rows in each bin")]
    public async Task AHistogramOfANumberColumnCountsTheRowsInEachBin()
    {
        await CreateChartAsync("Category", "Order Lines");

        await DateValueChart.ClickMenuPathAsync(Ren, "X axis", "Histogram of", "Order Lines");

        // 70 to 190 in bins of 10, the empty ones drawn too, labelled at their edges.
        await Poll(() => DateValueChart.XAxisLabelsAsync(Ren)).ToEqual(new[]
        {
            "70", "80", "90", "100", "110", "120", "130", "140", "150", "160", "170", "180", "190", "200"
        });
    }

    [TestMethod("a histogram's bars stand edge to edge, whatever gap and width its bars were given")]
    public async Task AHistogramsBarsStandEdgeToEdge()
    {
        await CreateChartAsync("Order Date", "Order Lines");

        // As a date chart, its periods set apart and its bars dragged narrower.
        await Page.EvaluateAsync("""
            () => {
                const chart = Ren.VisualisationCollection.getVisualisations()
                    .find(visualisation => visualisation.xAxisType !== undefined || visualisation.selectedColumns?.includes("Order Lines"));

                chart.periodGap = 12;
                chart.barNarrowingRatio = 0.5;
            }
            """);

        await DateValueChart.ClickMenuPathAsync(Ren, "X axis", "Histogram of", "Order Lines");
        await Poll(async () => (await DateValueChart.XAxisLabelsAsync(Ren))[0]).ToBe("70");

        // Each bar's right edge against the next bar's left, across the whole axis.
        var gaps = await Page.EvaluateAsync<double[]>("""
            () => {
                const rects = Array.from(document.querySelectorAll(".ren-bar.ren-vertical"))
                    .map(rect => rect.getBoundingClientRect())
                    .filter(rect => rect.width > 0)
                    .sort((a, b) => a.left - b.left);

                return rects.slice(1).map((rect, i) => rect.left - rects[i].right);
            }
            """);

        Expect(gaps.Length).ToBeGreaterThan(0);
        Expect(gaps.All(gap => Math.Abs(gap) < 0.5 || gap > 20)).ToBe(true);
        Expect(gaps.Count(gap => Math.Abs(gap) < 0.5)).ToBeGreaterThan(0);
    }

    [TestMethod("a bar chart of categories keeps its gaps between bars")]
    public async Task ABarChartOfCategoriesKeepsItsGapsBetweenBars()
    {
        await CreateChartAsync("Category", "Order Lines");

        await DateValueChart.ClickMenuPathAsync(Ren, "X axis", "Categories of", "Category");
        await Poll(() => DateValueChart.XAxisLabelsAsync(Ren)).ToEqual(new[] { "Nuts", "Screws" });

        var gap = await Page.EvaluateAsync<double>("""
            () => {
                const rects = Array.from(document.querySelectorAll(".ren-bar.ren-vertical"))
                    .map(rect => rect.getBoundingClientRect())
                    .sort((a, b) => a.left - b.left);

                return rects[1].left - rects[0].right;
            }
            """);

        Expect(gap).ToBeGreaterThan(1);
    }

    private ILocator PickerLabelled(string label) =>
        Ren.Root.Locator(".ren-date-value-chart-column-pickers__picker").Filter(new() { HasText = label });

    [TestMethod("a histogram's pickers offer the width of its bins and a filter rather than a subdivision and split")]
    public async Task AHistogramsPickersOfferTheWidthOfItsBins()
    {
        await CreateChartAsync("Category", "Order Lines");

        await DateValueChart.ClickMenuPathAsync(Ren, "X axis", "Histogram of", "Order Lines");
        await Poll(async () => (await DateValueChart.XAxisLabelsAsync(Ren))[0]).ToBe("70");

        await Poll(async () => await PickerLabelled("Bin width:").TextContentAsync() ?? "").ToContain("10");
        Expect(await PickerLabelled("Subdivide by:").CountAsync()).ToBe(0);
        Expect(await PickerLabelled("Split by:").CountAsync()).ToBe(0);
        Expect(await PickerLabelled("Filter by:").TextContentAsync() ?? "").ToContain("None");
        Expect(await PickerLabelled("Filter values:").TextContentAsync() ?? "").ToContain("None");
    }

    [TestMethod("a histogram filtered by a column counts the rows of the values chosen on its plot")]
    public async Task AHistogramFilteredByAColumnCountsTheRowsOfTheValueChosen()
    {
        // Category is not selected, so the chart takes it up for the filter alone.
        await CreateChartAsync("Order Date", "Order Lines");

        await DateValueChart.ClickMenuPathAsync(Ren, "X axis", "Histogram of", "Order Lines");
        await Poll(async () => (await DateValueChart.XAxisLabelsAsync(Ren))[0]).ToBe("70");

        var selector = Ren.Root.Locator(".ren-date-value-chart-chart-filter");
        var items = Ren.Root.Locator(".ren-context-menu .ren-context-menu__item--clickable");

        async Task<int> CountAsync() =>
            (await ValuesAsync()).Sum(value => int.TryParse(value, out var count) ? count : 0);

        await Poll(CountAsync).ToBe(8);
        Expect(await selector.CountAsync()).ToBe(0);

        await PickerLabelled("Filter by:").ClickAsync();
        await Poll(() => items.AllTextContentsAsync()).ToContain("Category");
        await items.Filter(new() { HasTextString = "Category" }).ClickAsync();

        // Showing every row, it names nothing worth reading, so shows only while hovered.
        await Poll(async () => await selector.TextContentAsync() ?? "").ToContain("Show all");
        await Expect(selector).ToHaveClassAsync(new System.Text.RegularExpressions.Regex("--showing-all"));
        await Poll(async () => await PickerLabelled("Filter by:").TextContentAsync() ?? "").ToContain("Category");

        var selectorValue = selector.Locator(".ren-date-value-chart-chart-filter__value");

        await selector.ClickAsync();
        await Poll(() => items.AllTextContentsAsync()).ToEqual(new[] { "Show all", "Nuts", "Screws" });
        await items.Filter(new() { HasTextString = "Nuts" }).ClickAsync();

        // Only Nuts' rows are counted, into the bins every row makes.
        await Poll(async () => await selectorValue.TextContentAsync() ?? "").ToBe("Nuts");
        await Expect(selector).Not.ToHaveClassAsync(new System.Text.RegularExpressions.Regex("--showing-all"));
        await Poll(CountAsync).ToBe(4);
        Expect(await DateValueChart.XAxisLabelsAsync(Ren)).ToEqual(Edges(70, 200));

        Expect(await Page.EvaluateAsync<string>("""
            () => JSON.stringify(Ren.VisualisationCollection.getVisualisations()
                .find(visualisation => visualisation.xAxisType !== undefined).filterBy)
            """)).ToBe("{\"column\":\"Category\",\"values\":[\"Nuts\"]}");

        // The menu stays open, so more values can be ticked, each named on the plot.
        await items.Filter(new() { HasTextString = "Screws" }).ClickAsync();
        await Poll(async () => await selectorValue.TextContentAsync() ?? "").ToBe("Nuts, Screws");
        await Poll(CountAsync).ToBe(8);

        await items.Filter(new() { HasTextString = "Nuts" }).ClickAsync();
        await Poll(async () => await selectorValue.TextContentAsync() ?? "").ToBe("Screws");
        await Poll(CountAsync).ToBe(4);

        // Showing every row again, it counts them all.
        await items.Filter(new() { HasTextString = "Show all" }).ClickAsync();
        await Poll(CountAsync).ToBe(8);
        await Poll(async () => await selectorValue.TextContentAsync() ?? "").ToBe("Show all");
    }

    [TestMethod("a histogram keeps only the rows whose value meets the conditions typed, its x axis spanning them")]
    public async Task AHistogramKeepsOnlyTheRowsWhoseValueMeetsTheConditionsTyped()
    {
        await CreateHistogramAsync();

        var items = Ren.Root.Locator(".ren-context-menu .ren-context-menu__item--clickable");
        var editor = Ren.Root.Locator(".ren-value-expression-editor");
        var okButton = editor.GetByRole(AriaRole.Button, new() { Name = "OK", Exact = true });

        async Task<int> CountAsync() =>
            (await ValuesAsync()).Sum(value => int.TryParse(value, out var count) ? count : 0);

        await Poll(CountAsync).ToBe(8);

        // The Filter by picker offers only columns, the chart's own menu offering the editor.
        await PickerLabelled("Filter by:").ClickAsync();
        await Poll(() => items.AllTextContentsAsync()).ToContain("Category");
        Expect(string.Join("|", await items.AllTextContentsAsync())).Not.ToContain("Filter values");
        await Page.Mouse.ClickAsync(5, 5);

        // A condition that can't be read is refused, the editor staying open to show why.
        await DateValueChart.ClickMenuPathAsync(Ren, "Filter values...");
        await editor.Locator("textarea").FillAsync("value != 70\nvalue <");
        await okButton.ClickAsync();
        await Expect(editor.Locator(".ren-value-expression-editor__error")).ToContainTextAsync("Line 2: ");
        await Poll(CountAsync).ToBe(8);

        // 70 and 190 are the least and greatest, so the bins are worked out from the rest.
        await editor.Locator("textarea").FillAsync("value != 70\nvalue < 190");
        await okButton.ClickAsync();
        await Expect(editor).ToHaveCountAsync(0);
        await Poll(() => DateValueChart.XAxisLabelsAsync(Ren)).ToEqual(Edges(80, 160));
        await Poll(CountAsync).ToBe(6);

        Expect(await Page.EvaluateAsync<string>("""
            () => JSON.stringify(Ren.VisualisationCollection.getVisualisations()
                .find(visualisation => visualisation.xAxisType !== undefined).filterValues)
            """)).ToBe("[\"value != 70\",\"value < 190\"]");

        // The menu and the picker name the conditions, and the editor opens with them.
        await Expect(PickerLabelled("Filter values:")).ToContainTextAsync("value != 70; value < 190");
        await DateValueChart.ClickMenuPathAsync(Ren, "Filter values (value != 70; value < 190)...");
        Expect(await editor.Locator("textarea").InputValueAsync()).ToBe("value != 70\nvalue < 190");

        await editor.Locator("textarea").FillAsync("");
        await okButton.ClickAsync();
        await Poll(() => DateValueChart.XAxisLabelsAsync(Ren)).ToEqual(Edges(70, 200));
        await Poll(CountAsync).ToBe(8);
        await Expect(PickerLabelled("Filter values:")).ToContainTextAsync("None");

        // The picker opens the editor too.
        await PickerLabelled("Filter values:").ClickAsync();
        await editor.Locator("textarea").FillAsync("value * value < 10000");
        await okButton.ClickAsync();
        await Poll(CountAsync).ToBe(3);

        // Typing rowVals and a dot lists the columns it can be read by, Tab taking the first.
        await PickerLabelled("Filter values:").ClickAsync();
        await editor.Locator("textarea").FillAsync("");
        await editor.Locator("textarea").PressSequentiallyAsync("rowVals.Cat");

        var suggestions = Ren.Root.Locator(".qa-ren-function-editor-auto-complete-item");

        await Expect(suggestions.First).ToContainTextAsync("Category");
        await editor.Locator("textarea").PressAsync("Tab");
        await Poll(() => editor.Locator("textarea").InputValueAsync())
            .ToMatch(@"^rowVals(\.|\[).*Category");
    }

    [TestMethod("a chart over dates is filtered by a column's values and by conditions on its value")]
    public async Task AChartOverDatesIsFilteredByAColumnsValuesAndByConditionsOnItsValue()
    {
        await CreateChartAsync("Order Date", "Order Lines");

        var selector = Ren.Root.Locator(".ren-date-value-chart-chart-filter");
        var items = Ren.Root.Locator(".ren-context-menu .ren-context-menu__item--clickable");
        var editor = Ren.Root.Locator(".ren-value-expression-editor");

        async Task<int> TotalAsync() => (int)Math.Round((await ValuesAsync()).Sum(value =>
            double.TryParse(value.Replace(",", ""), out var number) ? number : 0));

        await Poll(TotalAsync).ToBe(960);

        await PickerLabelled("Filter by:").ClickAsync();
        await Poll(() => items.AllTextContentsAsync()).ToContain("Category");
        await items.Filter(new() { HasTextString = "Category" }).ClickAsync();

        await Poll(async () => await selector.TextContentAsync() ?? "").ToContain("Show all");
        await selector.ClickAsync();
        await Poll(() => items.AllTextContentsAsync()).ToEqual(new[] { "Show all", "Nuts", "Screws" });
        await items.Filter(new() { HasTextString = "Nuts" }).ClickAsync();
        await Poll(TotalAsync).ToBe(605);

        await items.Filter(new() { HasTextString = "Show all" }).ClickAsync();
        await Poll(TotalAsync).ToBe(960);
        await Page.Mouse.ClickAsync(5, 5);

        // Its value is its value column's, 190 being the greatest of the order lines.
        await DateValueChart.ClickMenuPathAsync(Ren, "Filter values...");
        await editor.Locator("textarea").FillAsync("value < 190");
        await editor.GetByRole(AriaRole.Button, new() { Name = "OK", Exact = true }).ClickAsync();
        await Poll(TotalAsync).ToBe(770);
        await Expect(PickerLabelled("Filter values:")).ToContainTextAsync("value < 190");

        Expect(await Page.EvaluateAsync<string>("""
            () => JSON.stringify(Ren.VisualisationCollection.getVisualisations()
                .find(visualisation => visualisation.filterValues !== undefined).filterValues)
            """)).ToBe("[\"value < 190\"]");
    }

    [TestMethod("a chart's filter chip is dragged anywhere, even off the chart, and kept there")]
    public async Task AChartsFilterChipIsDraggedAnywhereAndKeptThere()
    {
        await CreateChartAsync("Order Date", "Order Lines");

        var selector = Ren.Root.Locator(".ren-date-value-chart-chart-filter");
        var items = Ren.Root.Locator(".ren-context-menu .ren-context-menu__item--clickable");

        await PickerLabelled("Filter by:").ClickAsync();
        await Poll(() => items.AllTextContentsAsync()).ToContain("Category");
        await items.Filter(new() { HasTextString = "Category" }).ClickAsync();
        await Poll(() => selector.CountAsync()).ToBe(1);
        await Page.Mouse.ClickAsync(5, 5);

        Task<string> StoredPositionAsync() => Page.EvaluateAsync<string>("""
            () => JSON.stringify(Ren.VisualisationCollection.getVisualisations()
                .find(visualisation => visualisation.filterBy !== undefined).filterChipPosition ?? null)
            """);

        async Task<LocatorBoundingBoxResult> BoxAsync() => (await selector.BoundingBoxAsync())!;

        // Moved only a little while pressed, it's clicked rather than dragged.
        var before = await BoxAsync();
        var centreX = before.X + before.Width / 2;
        var centreY = before.Y + before.Height / 2;

        await Page.Mouse.MoveAsync(centreX, centreY);
        await Page.Mouse.DownAsync();
        await Page.Mouse.MoveAsync(centreX - 3, centreY + 2);
        await Page.Mouse.UpAsync();

        await Poll(() => items.AllTextContentsAsync()).ToEqual(new[] { "Show all", "Nuts", "Screws" });
        Expect((await BoxAsync()).X).ToBe(before.X);
        Expect(await StoredPositionAsync()).ToBe("null");

        // Click away to close the context menu.
        await Page.Mouse.ClickAsync(5, 5);

        // Moved further, it's dragged to below the chart's popup window, with a grabbing hand,
        // though the window clips what's in it.
        const string ChartElement = """
            Ren.VisualisationCollection.getVisualisations()
                .find(visualisation => visualisation.filterBy !== undefined).element
            """;

        await Page.EvaluateAsync("() => { const element = " + ChartElement
            + "; element.closest('.ren-report-popup-window').style.overflow = 'hidden'; }");

        var chartBottom = await Page.EvaluateAsync<double>("() => { const element = " + ChartElement
            + "; return (element.closest('.ren-report-popup-window') ?? element).getBoundingClientRect().bottom; }");

        Task<string> CursorAsync() => Page.EvaluateAsync<string>("() => getComputedStyle(document.body).cursor");

        await Page.Mouse.MoveAsync(centreX, centreY);
        await Page.Mouse.DownAsync();
        await Page.Mouse.MoveAsync(centreX - 10, centreY);
        await Expect(selector).ToHaveClassAsync(new System.Text.RegularExpressions.Regex("--dragging"));
        Expect(await CursorAsync()).ToBe("grabbing");
        await Page.Mouse.MoveAsync(
            before.X - 200 + before.Width / 2,
            (float)chartBottom + 40 + before.Height / 2,
            new() { Steps = 8 });
        await Page.Mouse.UpAsync();

        var after = await BoxAsync();

        Expect(Math.Abs(after.X - (before.X - 200))).ToBeLessThan(2);
        Expect(after.Y).ToBeGreaterThan(chartBottom);
        Expect(await StoredPositionAsync()).Not.ToBe("null");
        await Expect(selector).Not.ToHaveClassAsync(new System.Text.RegularExpressions.Regex("--dragging"));
        Expect(await CursorAsync()).Not.ToBe("grabbing");

        // Off the chart, it's still shown rather than clipped.
        Expect(await selector.EvaluateAsync<bool>("""
            chip => {
                const rect = chip.getBoundingClientRect();

                return chip.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2));
            }
            """)).ToBe(true);

        // The drag doesn't open the menu, though a click still does, and it stays where it was
        // dropped as the chart is redrawn.
        Expect(await Ren.Root.Locator(".ren-context-menu").CountAsync()).ToBe(0);

        await selector.ClickAsync();
        await Poll(() => items.AllTextContentsAsync()).ToEqual(new[] { "Show all", "Nuts", "Screws" });
        await items.Filter(new() { HasTextString = "Nuts" }).ClickAsync();
        await Poll(async () => await selector.TextContentAsync() ?? "").ToContain("Nuts");

        // Clicking it may have scrolled it into view, so it's measured against the chart.
        Expect(await Page.EvaluateAsync<string>("() => { const element = " + ChartElement + """
            ;
                const chip = document.querySelector(".ren-date-value-chart-chart-filter");
                const chipRect = chip.getBoundingClientRect();
                const elementRect = element.getBoundingClientRect();

                return JSON.stringify({
                    left: Math.round(chipRect.left - elementRect.left - element.clientLeft),
                    top: Math.round(chipRect.top - elementRect.top - element.clientTop)
                });
            }
            """)).ToBe(await StoredPositionAsync());

        // The chart's image takes it in where it was dropped, below the chart.
        await Page.Mouse.ClickAsync(5, 5);
        await Page.EvaluateAsync("""
            () => {
                const createObjectURL = URL.createObjectURL;

                URL.createObjectURL = (blob) => {
                    window.caughtImage = blob;
                    return createObjectURL(blob);
                };

                HTMLAnchorElement.prototype.click = () => {};
            }
            """);
        await DateValueChart.ClickMenuPathAsync(Ren, "Download image", "SVG");
        await Poll(() => Page.EvaluateAsync<bool>("() => !!window.caughtImage")).ToBe(true);

        Expect(await Page.EvaluateAsync<string>("""
            async () => {
                const image = new DOMParser()
                    .parseFromString(await window.caughtImage.text(), "image/svg+xml").documentElement;
                const chip = image.querySelector(".ren-date-value-chart-chart-filter-image");
                const chart = image.querySelector(":scope > svg");
                const viewBox = image.getAttribute("viewBox").split(" ").map(Number);
                const chipTop = Number(chip.getAttribute("transform").match(/, ([\d.]+)\)/)[1])
                    + Number(chip.querySelector("rect").getAttribute("y"));
                const chartBottom = Number(chart.getAttribute("y")) + Number(chart.getAttribute("height"));

                return [
                    chip.querySelector("text").textContent,
                    chipTop > chartBottom,
                    chipTop < viewBox[1] + viewBox[3]
                ].join();
            }
            """)).ToBe("Nuts,true,true");
    }

    [TestMethod("a histogram counts its rows, its picker choosing the column it bins")]
    public async Task AHistogramCountsItsRowsItsPickerChoosingTheColumnItBins()
    {
        await Ren.OpenAsync("ported/DateValueChartTest05.html");
        await Ren.Report.SelectColumnsAsync(new[] { "Searches", "Published" });
        await DateValueChart.CreateFromColumnHeadingAsync(Ren, "Searches");

        await DateValueChart.ClickMenuPathAsync(Ren, "X axis", "Histogram of", "Published");

        var histogramPicker = PickerLabelled("Histogram of:");
        var legend = Ren.Root.Locator(".ren-date-value-chart-legend-html").First;
        var items = Ren.Root.Locator(".ren-context-menu .ren-context-menu__item--clickable");

        await Poll(async () => await histogramPicker.TextContentAsync() ?? "").ToContain("Published");
        await Poll(async () => await legend.TextContentAsync() ?? "").ToBe("Count");
        Expect(await PickerLabelled("Value:").CountAsync()).ToBe(0);

        // Choosing another column bins that one instead, as the X axis menu does.
        await histogramPicker.ClickAsync();
        await Poll(() => items.AllTextContentsAsync()).ToContain("Searches");
        await items.Filter(new() { HasTextString = "Searches" }).ClickAsync();

        await Poll(async () => await histogramPicker.TextContentAsync() ?? "").ToContain("Searches");
        Expect(await Page.EvaluateAsync<string>("""
            () => Ren.VisualisationCollection.getVisualisations()
                .find(visualisation => visualisation.xAxisType !== undefined).xColumn
            """)).ToBe("Searches");
        await Poll(async () => await legend.TextContentAsync() ?? "").ToBe("Count");

        // Drawn over dates again, it shows the value it had.
        await DateValueChart.ClickMenuPathAsync(Ren, "X axis", "Dates");
        await Poll(async () => await legend.TextContentAsync() ?? "").ToBe("Searches");
    }

    [TestMethod("a bar chart's value can be its row count, named as the data names it")]
    public async Task ABarChartsValueCanBeItsRowCount()
    {
        await Ren.OpenAsync("ported/DateValueChartTest05.html");
        await Ren.Report.SelectColumnsAsync(new[] { "Searches", "Published" });
        await DateValueChart.CreateFromColumnHeadingAsync(Ren, "Searches");

        await DateValueChart.ClickMenuPathAsync(Ren, "X axis", "Categories of", "Event");

        var valuePicker = PickerLabelled("Value:");
        var legend = Ren.Root.Locator(".ren-date-value-chart-legend-html").First;
        var items = Ren.Root.Locator(".ren-context-menu .ren-context-menu__item--clickable");

        await Poll(async () => await valuePicker.TextContentAsync() ?? "").ToContain("Searches");

        await valuePicker.ClickAsync();
        await Poll(() => items.AllTextContentsAsync()).ToContain("Count");
        await items.Filter(new() { HasTextString = "Count" }).ClickAsync();

        await Poll(async () => await valuePicker.TextContentAsync() ?? "").ToContain("Count");
        Expect(await valuePicker.TextContentAsync() ?? "").Not.ToContain("__Count");

        await valuePicker.ClickAsync();
        await Poll(() => items.AllTextContentsAsync()).ToContain("Published");
        await items.Filter(new() { HasTextString = "Published" }).ClickAsync();

        await Poll(async () => await valuePicker.TextContentAsync() ?? "").ToContain("Published");
        await Poll(async () => await legend.TextContentAsync() ?? "").ToBe("Published");
    }

    [TestMethod("sliding a histogram's bin width redraws it in bins that wide")]
    public async Task SlidingAHistogramsBinWidthRedrawsIt()
    {
        await CreateChartAsync("Category", "Order Lines");

        await DateValueChart.ClickMenuPathAsync(Ren, "X axis", "Histogram of", "Order Lines");
        await Poll(async () => (await DateValueChart.XAxisLabelsAsync(Ren))[0]).ToBe("70");

        await PickerLabelled("Bin width:").ClickAsync();

        // The slider stops at 0.025, 0.05, 0.1, 0.2, 0.25 and so on, from about 5,000 bins to one.
        var slider = Ren.Root.Locator(".qa-ren-number-editor-slider");

        Expect(await slider.InputValueAsync()).ToBe("10");

        await slider.FillAsync("11");

        await Poll(() => DateValueChart.XAxisLabelsAsync(Ren)).ToEqual(new[]
        {
            "60", "80", "100", "120", "140", "160", "180", "200"
        });
        Expect(await Ren.Root.Locator(".qa-ren-number-editor-input").InputValueAsync()).ToBe("20");
        await Poll(async () => await PickerLabelled("Bin width:").TextContentAsync() ?? "").ToContain("20");
    }

    private async Task CreateHistogramAsync()
    {
        await CreateChartAsync("Category", "Order Lines");

        await DateValueChart.ClickMenuPathAsync(Ren, "X axis", "Histogram of", "Order Lines");
        await Poll(async () => (await DateValueChart.XAxisLabelsAsync(Ren))[0]).ToBe("70");
    }

    private static string[] Edges(int from, int to) =>
        Enumerable.Range(0, (to - from) / 10 + 1).Select(i => (from + i * 10).ToString()).ToArray();

    [TestMethod("a histogram's x axis is zoomed, moved and shown in full from the menu")]
    public async Task AHistogramsXAxisIsZoomedMovedAndShownInFullFromTheMenu()
    {
        await CreateHistogramAsync();

        // Halved about the middle, rounded inwards.
        await DateValueChart.ClickMenuPathAsync(Ren, "X axis", "Zoom in");
        await Poll(() => DateValueChart.XAxisLabelsAsync(Ren)).ToEqual(Edges(110, 160));

        await DateValueChart.ClickMenuPathAsync(Ren, "X axis", "Move right");
        await Poll(() => DateValueChart.XAxisLabelsAsync(Ren)).ToEqual(Edges(140, 190));

        await DateValueChart.ClickMenuPathAsync(Ren, "X axis", "Show all");
        await Poll(() => DateValueChart.XAxisLabelsAsync(Ren)).ToEqual(Edges(70, 200));
    }

    private const string LeftAxis = ".ren-y-axis.ren-value-axis:not(.ren-y-axis-2)";

    private Task<string[]> LeftAxisLabelsAsync() =>
        Ren.Root.Locator($"{LeftAxis} .tick text").AllTextContentsAsync().ContinueWith(t => t.Result.ToArray());

    [TestMethod("panning a bar chart holds its y axis still, raised only for taller bars")]
    public async Task PanningABarChartHoldsItsYAxisStill()
    {
        await CreateChartAsync("Category", "Order Lines");

        await DateValueChart.ClickMenuPathAsync(Ren, "X axis", "Categories of", "Category");
        await DateValueChart.ClickMenuPathAsync(Ren, "X axis", "Zoom in");
        await Poll(() => DateValueChart.XAxisLabelsAsync(Ren)).ToEqual(new[] { "Screws" });

        var screwsLabels = await LeftAxisLabelsAsync();

        // Nuts' taller bar raises the axis...
        await DateValueChart.ClickMenuPathAsync(Ren, "X axis", "Move left");
        await Poll(() => DateValueChart.XAxisLabelsAsync(Ren)).ToEqual(new[] { "Nuts" });
        await Poll(LeftAxisLabelsAsync).Not.ToEqual(screwsLabels);

        var heldLabels = await LeftAxisLabelsAsync();

        // ...and panning back leaves it there.
        await DateValueChart.ClickMenuPathAsync(Ren, "X axis", "Move right");
        await Poll(() => DateValueChart.XAxisLabelsAsync(Ren)).ToEqual(new[] { "Screws" });
        Expect(await LeftAxisLabelsAsync()).ToEqual(heldLabels);

        // A zoom fits it to the bars again.
        await DateValueChart.ClickMenuPathAsync(Ren, "X axis", "Show all");
        await DateValueChart.ClickMenuPathAsync(Ren, "X axis", "Zoom in");
        await Poll(() => DateValueChart.XAxisLabelsAsync(Ren)).ToEqual(new[] { "Screws" });
        await Poll(LeftAxisLabelsAsync).ToEqual(screwsLabels);
    }

    [TestMethod("a histogram's x axis is zoomed with Ctrl + wheel and panned with Shift + wheel")]
    public async Task AHistogramsXAxisIsZoomedAndPannedWithTheWheel()
    {
        await CreateHistogramAsync();

        var axis = await Ren.Root.Locator(".ren-x-axis").BoundingBoxAsync();

        Assert.IsNotNull(axis);

        // Over the plot, above the axis' middle.
        await Page.Mouse.MoveAsync(axis.X + axis.Width / 2, axis.Y - 40);

        await Page.Keyboard.DownAsync("Control");
        await Page.Mouse.WheelAsync(0, -300);
        await Page.Keyboard.UpAsync("Control");

        await Poll(async () => (await DateValueChart.XAxisLabelsAsync(Ren)).Length).ToBeLessThan(14);

        var zoomed = await DateValueChart.XAxisLabelsAsync(Ren);

        Expect(zoomed[0]).Not.ToBe("70");

        await Page.Keyboard.DownAsync("Shift");
        await Page.Mouse.WheelAsync(0, 300);
        await Page.Keyboard.UpAsync("Shift");

        // Moved right, as many bins shown as before.
        await Poll(async () => (await DateValueChart.XAxisLabelsAsync(Ren))[0]).Not.ToBe(zoomed[0]);
        Expect((await DateValueChart.XAxisLabelsAsync(Ren)).Length).ToBe(zoomed.Length);
        Expect(int.Parse((await DateValueChart.XAxisLabelsAsync(Ren))[0])).ToBeGreaterThan(int.Parse(zoomed[0]));
    }

    [TestMethod("a bar chart's categories are zoomed in on from the menu")]
    public async Task ABarChartsCategoriesAreZoomedInOnFromTheMenu()
    {
        await CreateChartAsync("Category", "Order Lines");

        await DateValueChart.ClickMenuPathAsync(Ren, "X axis", "Categories of", "Category");
        await Poll(() => DateValueChart.XAxisLabelsAsync(Ren)).ToEqual(new[] { "Nuts", "Screws" });

        await DateValueChart.ClickMenuPathAsync(Ren, "X axis", "Zoom in");
        await Poll(() => DateValueChart.XAxisLabelsAsync(Ren)).ToEqual(new[] { "Screws" });
        await Poll(ValuesAsync).ToEqual(new[] { "355" });

        await DateValueChart.ClickMenuPathAsync(Ren, "X axis", "Move left");
        await Poll(() => DateValueChart.XAxisLabelsAsync(Ren)).ToEqual(new[] { "Nuts" });
    }

    [TestMethod("switching the x axis back to dates draws the chart over its dates again")]
    public async Task SwitchingTheXAxisBackToDatesDrawsTheChartOverItsDatesAgain()
    {
        await CreateChartAsync("Order Date", "Order Lines");

        await Poll(async () => (await ValuesAsync()).Length).ToBeGreaterThan(1);

        await DateValueChart.ClickMenuPathAsync(Ren, "X axis", "Histogram of", "Order Lines");
        await DateValueChart.ClickMenuPathAsync(Ren, "X axis", "Dates");

        await Poll(async () => (await DateValueChart.DatesWithValuesAsync(Ren))[0]).ToMatch("^2024");
    }
}
