using Microsoft.Playwright;

namespace Ren.Client.Tests.Browser;

// These tests cover charts drawn across a column's categories, or as a histogram of a column's
// numbers, rather than across dates, chosen through the grid's Create menu or the chart's
// "Chart type" item.
[TestClass]
public class ChartXAxisTests : BrowserTest
{
    // Eight order lines, half Nuts (605 between them) and half Screws (355), over 2024.
    private const string Fixture = "ported/DateValueChartTest06.html";

    // Creates a chart over the order dates, as well as the columns given, so that it can then be
    // drawn as another type of chart.
    private async Task CreateChartAsync(params string[] columnHeadings)
    {
        await Ren.OpenAsync(Fixture);
        await Ren.Report.SelectColumnsAsync(columnHeadings.Prepend("Order Date").Distinct().ToArray());
        await DateValueChart.CreateFromColumnHeadingAsync(Ren, columnHeadings[0]);
    }

    // Thirty-six months' sales, enough for a histogram.
    private const string MonthlySalesFixture = "previous-year/monthly-sales.html";

    private async Task<string[]> CreateMenuItemsAsync(string columnHeading = "Order Lines")
    {
        await Ren.Report.RightClickAsync($".ren-data-grid__column-heading[title='{columnHeading}']");
        await Ren.Root.MouseOverAsync("#create-visualisation");

        var items = new List<string>();

        foreach (var id in new[] { "date-value-chart", "bar-chart", "histogram", "chart-browser" })
        {
            if (await Ren.Root.Locator("#create-visualisation-" + id).IsVisibleAsync()) items.Add(id);
        }

        await Page.Keyboard.PressAsync("Escape");

        return items.ToArray();
    }

    [TestMethod("the grid's Create menu offers the charts the selected columns can be drawn as")]
    public async Task TheCreateMenuOffersTheChartsTheSelectedColumnsCanBeDrawnAs()
    {
        await Ren.OpenAsync(Fixture);

        await Ren.Report.SelectColumnsAsync("Category", "Order Lines");
        Expect(await CreateMenuItemsAsync()).ToEqual(new[] { "bar-chart", "chart-browser" });

        await Ren.OpenAsync(Fixture);
        await Ren.Report.SelectColumnsAsync("Order Date", "Order Lines");
        Expect(await CreateMenuItemsAsync()).ToEqual(new[] { "date-value-chart", "chart-browser" });

        // Eight numbers are too few for a histogram, so they can only be totalled.
        await Ren.OpenAsync(Fixture);
        await Ren.Report.SelectColumnsAsync("Order Lines");
        Expect(await CreateMenuItemsAsync()).ToEqual(new[] { "date-value-chart" });

        await Ren.OpenAsync(MonthlySalesFixture);
        await Ren.Report.SelectColumnsAsync("Sales");
        Expect(await CreateMenuItemsAsync("Sales")).ToEqual(new[] { "histogram", "chart-browser" });
    }

    [TestMethod("a selection of many rows is profiled for charts from a sample, scaled up to all of them")]
    public async Task ManyRowsAreProfiledFromASample()
    {
        await Ren.OpenAsync(Fixture);

        // 300,000 rows, a second apart from 1 June 2026, each of a quantity of 2, as a grid's rows.
        var profiles = await Page.EvaluateAsync<double[]>("""
            () => {

                const start = Date.UTC(2026, 5, 1);
                const rows = [];

                for (let i = 0; i < 300000; i++) {

                    const iso = new Date(start + i * 1000).toISOString();
                    rows.push({ When: iso.slice(0, 10) + " " + iso.slice(11, 19), Qty: 2 });
                }

                const headings = ["When", "Qty"];
                const Formats = Ren.SpreadsheetColumnFormatEnum;

                const tabularData = {
                    columnResolver: {
                        getColumnIndex: (key) => headings.indexOf(key),
                        getColumnIdOrHeading: (columnIndex) => headings[columnIndex]
                    },
                    ColumnModels: [
                        { Heading: "When", ColumnFormat: Formats.DateTime },
                        { Heading: "Qty", ColumnFormat: Formats.Integer, ColumnType: "Number" }
                    ],
                    ColumnCount: 2,
                    DataRowCount: 1,
                    RowModels: [{ CV: ["2026-06-01 00:00:00", 2] }],
                    IsColumnCompressed: [false, false],
                    CompressionDictionary: { decompressValue: (value) => value }
                };

                const [when, qty] = Ren.DateValueChart_ChartSuggestions.getColumnProfilesForData(
                    tabularData,
                    headings,
                    rows,
                    []
                );

                return [when.valueCount, when.maxTime - when.minTime, when.distinctCount, qty.kind === "measure" ? 1 : 0, qty.valueCount, qty.total];
            }
            """);

        // The dates from the first row's to the last's, of the 10,000 rows sampled.
        Expect(profiles[0]).ToBe(300000);
        Expect(profiles[1]).ToBe(299999 * 1000);
        Expect(profiles[2]).ToBe(10000);

        Expect(profiles[3]).ToBe(1);
        Expect(profiles[4]).ToBe(300000);
        Expect(profiles[5]).ToBe(600000);
    }

    [TestMethod("Suggested Charts charts a few dates over a week by day")]
    public async Task SuggestedChartsChartsAFewDatesOverAWeekByDay()
    {
        // Three dates, over seven days.
        await Ren.OpenAsync("ported/DataGroupingSettingsTest03.html");
        await Ren.Report.SelectColumnsAsync("CreatedOn", "Total Searches");
        await DateValueChart.CreateFromColumnHeadingAsync(Ren, "CreatedOn", "#create-visualisation-chart-browser");

        await Poll(ChartBrowserCaptionsAsync)
            .ToEqual(new[]
            {
                "Date/Value Chart: Total Searches by Day",
                "Date/Value Chart: Average Total Searches by Day, as lines"
            });
    }

    private async Task OpenChartBrowserAsync()
    {
        await Ren.OpenAsync(Fixture);
        await Ren.Report.SelectColumnsAsync("Order Date", "Category", "Order Lines");
        await DateValueChart.CreateFromColumnHeadingAsync(Ren, "Category", "#create-visualisation-chart-browser");
    }

    private Task<string[]> ChartBrowserCaptionsAsync() =>
        Ren.Root.Locator(".ren-chart-browser__caption").EvaluateAllAsync<string[]>(
            "captions => captions.map(caption => Array.from(caption.children, part => part.textContent).join(': '))");

    // The eight order dates over most of 2024 are charted by month rather than by day or week, and
    // the two categories split, subdivide and slice the order lines.
    private static readonly string[] SuggestedCharts =
    {
        "Date/Value Chart: Order Lines by Month",
        "Date/Value Chart: Order Lines by Month, split by Category, stacked",
        "Date/Value Chart: Order Lines by Month, split by Category, as stacked, shaded lines",
        "Date/Value Chart: Order Lines by Month, subdivided by Category",
        "Bar Chart: Order Lines by Category",
        "Date/Value Chart: Order Lines by Quarter",
        "Horizontal Bar Chart: Order Lines by Category",
        "Pie Chart: Share of Order Lines by Category"
    };

    private const int StackedBarChartByMonth = 1;
    private const int StackedLinesByMonth = 2;

    private const string PeriodSlider = ".ren-date-value-chart-period-slider [role=slider]";
    private const int SubdividedBarChartByMonth = 3;
    private const int BarChartByCategory = 4;

    private const string FocusModeButton = ".js-ren-visualisation-focus-mode-button";
    private const string FocusModeWindow = ".ren-visualisation-focus-mode-popup";
    private const string SubdivisionMark = ".ren-bar-subdivision";

    [TestMethod("Suggested Charts previews the charts that suit the selected columns' data")]
    public async Task SuggestedChartsPreviewsTheChartsThatSuitTheSelectedColumnsData()
    {
        await OpenChartBrowserAsync();

        Expect(await ChartBrowserCaptionsAsync()).ToEqual(SuggestedCharts);

        await Poll(() => DateValueChart.ChartCountAsync(Ren)).ToBe(SuggestedCharts.Length);
        await Poll(() => Ren.Root.Locator(".ren-chart-browser__preview .ren-x-axis g.tick").CountAsync())
            .ToBeGreaterThan(0);
    }

    [TestMethod("Suggested Charts previews the charts that suit selected cells")]
    public async Task SuggestedChartsPreviewsTheChartsThatSuitSelectedCells()
    {
        await Ren.OpenAsync(Fixture);
        await Ren.Report.SelectCellsAsync("Order Date", 1, "Order Lines", 8);

        await Ren.Report.RightClickCellAsync("Category", 1);
        await Ren.Root.MouseOverAsync("#create-visualisation");
        await Ren.Root.ClickAsync("#create-visualisation-chart-browser");

        await Poll(ChartBrowserCaptionsAsync).ToEqual(SuggestedCharts);
        await Poll(() => DateValueChart.ChartCountAsync(Ren)).ToBe(SuggestedCharts.Length);

        await Ren.Root.Locator(".qa-ren-chart-browser-choice").Nth(BarChartByCategory).ClickAsync();

        await Poll(() => DateValueChart.ChartCountAsync(Ren)).ToBe(1);
        await Poll(() => DateValueChart.XAxisLabelsAsync(Ren)).ToEqual(new[] { "Nuts", "Screws" });
        await Poll(ValuesAsync).ToEqual(new[] { "605", "355" });
    }

    [TestMethod("picking a chart in Suggested Charts closes it and creates that chart")]
    public async Task PickingAChartInSuggestedChartsClosesItAndCreatesThatChart()
    {
        await OpenChartBrowserAsync();

        await Ren.Root.Locator(".qa-ren-chart-browser-choice").Nth(BarChartByCategory).ClickAsync();

        await Poll(() => Ren.Root.Locator(".ren-chart-browser").CountAsync()).ToBe(0);
        await Poll(() => DateValueChart.ChartCountAsync(Ren)).ToBe(1);
        await Poll(() => DateValueChart.XAxisLabelsAsync(Ren)).ToEqual(new[] { "Nuts", "Screws" });
        await Poll(ValuesAsync).ToEqual(new[] { "605", "355" });
        await Poll(() => DateValueChart.SeriesCountAsync(Ren)).ToBe(1);
    }

    [TestMethod("a chart picked in Suggested Charts has its preview's aspect ratio")]
    public async Task AChartPickedInSuggestedChartsHasItsPreviewsAspectRatio()
    {
        await OpenChartBrowserAsync();

        var choice = Ren.Root.Locator(".qa-ren-chart-browser-choice").Nth(BarChartByCategory);
        var previewRatio = await choice.Locator(".ren-chart-browser__preview")
            .EvaluateAsync<double>("preview => preview.clientWidth / preview.clientHeight");

        await choice.ClickAsync();

        await Poll(() => DateValueChart.ChartCountAsync(Ren)).ToBe(1);
        await Poll(async () => Math.Abs(await Ren.Root
                .Locator(".ren-visualisation-popup .ren-report-popup-window__content-container")
                .EvaluateAsync<double>("content => content.clientWidth / content.clientHeight") - previewRatio))
            .ToBeLessThan(0.02);
    }

    [TestMethod("Suggested Charts counts a single column of words as a bar chart, pies and a word cloud")]
    public async Task SuggestedChartsCountsASingleColumnOfWords()
    {
        await Ren.OpenAsync(Fixture);
        await Ren.Report.SelectColumnsAsync("Category");
        await DateValueChart.CreateFromColumnHeadingAsync(Ren, "Category", "#create-visualisation-chart-browser");

        await Poll(ChartBrowserCaptionsAsync).ToEqual(new[]
        {
            "Bar Chart: Rows by Category",
            "Horizontal Bar Chart: Rows by Category",
            "Pie Chart: Share of Rows by Category",
            "Pie Chart with Hole: Share of Rows by Category",
            "Word Cloud: Rows by Category"
        });

        var wordCloudChoice = Ren.Root.Locator(".qa-ren-chart-browser-choice").Nth(4);

        await Poll(() => wordCloudChoice.Locator(".ren-word-cloud-word").CountAsync()).ToBe(2);

        await wordCloudChoice.ClickAsync();

        await Poll(() => Ren.Root.Locator(".ren-chart-browser").CountAsync()).ToBe(0);
        await Poll(() => Ren.Root.Locator(".ren-word-cloud-word").CountAsync()).ToBe(2);
    }

    [TestMethod("Suggested Charts slices a pie of many values into the largest six and the rest")]
    public async Task SuggestedChartsSlicesAPieOfManyValuesIntoTheLargestSixAndTheRest()
    {
        await Ren.OpenAsync("ported/ColumnFilteringTest01.html");
        await Ren.Report.SelectColumnsAsync("Product Name");
        await DateValueChart.CreateFromColumnHeadingAsync(Ren, "Product Name", "#create-visualisation-chart-browser");

        // Drawn across first, as its names are many.
        await Poll(async () => (await ChartBrowserCaptionsAsync()).Skip(2).Take(2).ToArray()).ToEqual(new[]
        {
            "Pie Chart: Share of Rows by Product Name",
            "Pie Chart with Hole: Share of Rows by Product Name"
        });

        var choices = Ren.Root.Locator(".qa-ren-chart-browser-choice");

        await Poll(() => choices.Nth(2).Locator(".ren-pie-slice").CountAsync()).ToBe(7);
        await Poll(() => choices.Nth(2).Locator(".ren-pie-total").CountAsync()).ToBe(0);
        await Poll(() => choices.Nth(3).Locator(".ren-pie-slice").CountAsync()).ToBe(7);
        await Poll(() => choices.Nth(3).Locator(".ren-pie-total").CountAsync()).ToBe(1);
    }

    [TestMethod("Suggested Charts draws a word cloud of a column the grid isn't grouped by from its data rows")]
    public async Task SuggestedChartsDrawsAWordCloudOfAColumnTheGridIsntGroupedByFromItsDataRows()
    {
        // Grouped by its dates, so its group rows hold no product names.
        await Ren.OpenAsync("ported/ColumnFilteringTest06.html");
        await Ren.Report.SelectColumnsAsync("Product Name");
        await DateValueChart.CreateFromColumnHeadingAsync(Ren, "Product Name", "#create-visualisation-chart-browser");

        await Poll(ChartBrowserCaptionsAsync).ToContain("Word Cloud: Rows by Product Name");

        var captions = await ChartBrowserCaptionsAsync();
        var wordCloudChoice = Ren.Root.Locator(".qa-ren-chart-browser-choice")
            .Nth(Array.IndexOf(captions, "Word Cloud: Rows by Product Name"));

        await Poll(() => wordCloudChoice.Locator(".ren-word-cloud-word").CountAsync()).ToBeGreaterThan(0);

        await wordCloudChoice.ClickAsync();

        await Poll(() => Ren.Root.Locator(".ren-chart-browser").CountAsync()).ToBe(0);
        await Poll(() => Ren.Root.Locator(".ren-word-cloud-word").CountAsync()).ToBeGreaterThan(0);
    }

    [TestMethod("Suggested Charts suggests charts of the columns selected now, not those selected before")]
    public async Task SuggestedChartsFollowsTheSelection()
    {
        await Ren.OpenAsync("ported/ChartSuggestionsAxesTest.html");
        await Ren.Report.SelectColumnsAsync("Order Date", "Order Lines", "Qty Sold");
        await DateValueChart.CreateFromColumnHeadingAsync(Ren, "Order Lines", "#create-visualisation-chart-browser");

        await Poll(ChartBrowserCaptionsAsync).ToContain("Date/Value Chart: Order Lines and Qty Sold by Month");

        await Ren.Root.ClickAsync(".ren-chart-browser-window .qa-ren-popup-window-close-button");
        await Poll(() => Ren.Root.Locator(".ren-chart-browser").CountAsync()).ToBe(0);

        await Ren.Report.SelectColumnsAsync("Order Date", "Order Lines");
        await DateValueChart.CreateFromColumnHeadingAsync(Ren, "Order Lines", "#create-visualisation-chart-browser");

        await Poll(ChartBrowserCaptionsAsync).ToContain("Date/Value Chart: Order Lines by Month");
        await Poll(async () => (await ChartBrowserCaptionsAsync()).Any(caption =>
            caption.Contains("Qty Sold"))).ToBe(false);
    }

    [TestMethod("Suggested Charts draws values in different units on axes of their own, named after them")]
    public async Task SuggestedChartsDrawsValuesInDifferentUnitsOnAxesOfTheirOwn()
    {
        await Ren.OpenAsync("ported/ChartSuggestionsAxesTest.html");
        await Ren.Report.SelectColumnsAsync("Order Date", "Order Lines", "Qty Sold", "Revenue");
        await DateValueChart.CreateFromColumnHeadingAsync(Ren, "Order Lines", "#create-visualisation-chart-browser");

        await Poll(ChartBrowserCaptionsAsync).ToContain("Date/Value Chart: Order Lines, Qty Sold and Revenue by Month");

        var choice = Ren.Root.Locator(".qa-ren-chart-browser-choice").First;
        var rightAxisTicks = ".ren-y-axis-2 g.tick";

        await Poll(() => choice.Locator(rightAxisTicks).CountAsync()).ToBeGreaterThan(0);

        await choice.ClickAsync();

        await Poll(() => DateValueChart.ChartCountAsync(Ren)).ToBe(1);
        await Poll(() => DateValueChart.SeriesCountAsync(Ren)).ToBe(3);
        await Poll(() => Ren.Root.Locator(rightAxisTicks).AllTextContentsAsync())
            .ToContain("£4k");

        // Each axis is named after the series drawn on it, though Revenue is not the second series.
        await Poll(() => Ren.Root.Locator(".ren-value-axis-label tspan").AllTextContentsAsync())
            .ToEqual(new[] { "Order Lines", "Qty Sold" });
        await Poll(() => Ren.Root.Locator(".ren-value-axis-label-2 tspan").AllTextContentsAsync())
            .ToEqual(new[] { "Revenue" });

        // The heading is edited with a line break between each series' heading, and drawn with a
        // line for each line of the label.
        await Ren.Root.Locator(".ren-value-axis-label text").First
            .ClickAsync(new() { Button = MouseButton.Right });
        await Ren.Root.Locator(".ren-context-menu__item--clickable:has-text('Edit axis label...')")
            .ClickAsync();

        var labelEditorWindow = ".ren-report-popup-window:has-text('Edit Axis Label')";
        var labelEditor = Ren.Root.Locator(labelEditorWindow + " textarea");

        await Expect(labelEditor).ToHaveValueAsync("Order Lines\nQty Sold");

        await labelEditor.FillAsync("Units\nShipped");
        await Ren.Root.Locator(labelEditorWindow + " button:text-is('OK')").ClickAsync();

        await Poll(() => Ren.Root.Locator(".ren-value-axis-label tspan").AllTextContentsAsync())
            .ToEqual(new[] { "Units", "Shipped" });

        // Each heading stands clear of its axis' tick labels, and inside the chart.
        var chartSvg = Ren.Root.Locator("svg:has(.ren-value-axis-label-2)").First;

        await Poll(() => chartSvg.EvaluateAsync<string>(
            @"svg => {
                const box = selector => Array.from(svg.querySelectorAll(selector),
                    element => element.getBoundingClientRect());
                const svgBox = svg.getBoundingClientRect();
                const leftHeading = box('.ren-value-axis-label')[0];
                const rightHeading = box('.ren-value-axis-label-2')[0];
                const leftTicks = box('.ren-y-axis:not(.ren-y-axis-2) .tick text');
                const rightTicks = box('.ren-y-axis-2 .tick text');
                return [
                    leftHeading.right <= Math.min(...leftTicks.map(tick => tick.left)),
                    leftHeading.left >= svgBox.left,
                    rightHeading.left >= Math.max(...rightTicks.map(tick => tick.right)),
                    rightHeading.right <= svgBox.right
                ].join();
            }")).ToBe("true,true,true,true");
    }

    [TestMethod("a chart's value axis headings are drawn smaller when small, and full size when maximised")]
    public async Task ValueAxisHeadingsFollowTheChartsSize()
    {
        await Ren.OpenAsync("ported/ChartSuggestionsAxesTest.html");
        await Ren.Report.SelectColumnsAsync("Order Date", "Order Lines", "Qty Sold", "Revenue");
        await DateValueChart.CreateFromColumnHeadingAsync(Ren, "Order Lines", "#create-visualisation-chart-browser");

        // The narrowest preview with a right axis, as one over many periods is previewed wider.
        var choices = Ren.Root.Locator(".qa-ren-chart-browser-choice:has(.ren-value-axis-label-2)");

        await Poll(() => choices.CountAsync()).ToBeGreaterThan(0);

        var widths = await choices.EvaluateAllAsync<double[]>(
            "choices => choices.map(choice => choice.clientWidth)");
        var choice = choices.Nth(Array.IndexOf(widths, widths.Min()));
        var headingFontSize = "text => parseFloat(getComputedStyle(text).fontSize)";

        var previewHeading = choice.Locator(".ren-value-axis-label-2 text");

        await Poll(() => previewHeading.EvaluateAsync<double>(headingFontSize)).ToBeLessThan(16);

        await choice.ClickAsync();
        await Poll(() => DateValueChart.ChartCountAsync(Ren)).ToBe(1);

        var heading = Ren.Root.Locator(".ren-value-axis-label-2 text").First;
        var chartWindow = Ren.Root.Locator(".ren-report-popup-window:has(.ren-value-axis-label-2)");

        await chartWindow.Locator(".ren-report-popup-window__maximise-button").ClickAsync();

        await Poll(() => heading.EvaluateAsync<double>(headingFontSize)).ToBe(16);
    }

    [TestMethod("a chart over many periods is previewed wider in Suggested Charts")]
    public async Task AChartOverManyPeriodsIsPreviewedWiderInSuggestedCharts()
    {
        await Ren.OpenAsync("ported/ChartSuggestionsAxesTest.html");
        await Ren.Report.SelectColumnsAsync("Order Date", "Order Lines", "Qty Sold", "Revenue");
        await DateValueChart.CreateFromColumnHeadingAsync(Ren, "Order Lines", "#create-visualisation-chart-browser");

        var widths = await Ren.Root.Locator(".qa-ren-chart-browser-choice").EvaluateAllAsync<double[]>(
            "choices => choices.map(choice => choice.clientWidth)");

        // Spanning two or three columns, with the gaps between them.
        Expect(widths.Max()).ToBeGreaterThan(widths.Min() * 2);
    }

    [TestMethod("a chart picked in Suggested Charts takes the settings it was suggested with")]
    public async Task AChartPickedInSuggestedChartsTakesTheSettingsItWasSuggestedWith()
    {
        await OpenChartBrowserAsync();

        await Ren.Root.Locator(".qa-ren-chart-browser-choice").Nth(StackedBarChartByMonth).ClickAsync();

        await Poll(() => DateValueChart.ChartCountAsync(Ren)).ToBe(1);
        await Poll(() => DateValueChart.SeriesCountAsync(Ren)).ToBe(2);
        await Poll(() => DateValueChart.XAxisLabelsAsync(Ren)).ToContain("Jun");
    }

    [TestMethod("a chart of lines picked in Suggested Charts is split, stacked and shaded")]
    public async Task AChartOfLinesPickedInSuggestedChartsIsSplitStackedAndShaded()
    {
        await OpenChartBrowserAsync();

        await Ren.Root.Locator(".qa-ren-chart-browser-choice").Nth(StackedLinesByMonth).ClickAsync();

        await Poll(() => DateValueChart.ChartCountAsync(Ren)).ToBe(1);
        await Poll(() => DateValueChart.SeriesCountAsync(Ren)).ToBe(2);
        await Poll(() => Ren.Root.Locator(".ren-data-series__line-area").CountAsync()).ToBe(2);
    }

    [TestMethod("pies per year picked in Suggested Charts show two years at a time, totals in their holes")]
    public async Task PiesPerYearPickedInSuggestedChartsShowTwoYearsAtATimeTotalsInTheirHoles()
    {
        // Sales by category from 2021 to 2025: Core's 40 in 2024, and Core's 50 and Launch's 7 in
        // 2025.
        await Ren.OpenAsync("filter-module-chart-dates/category-sales.html");
        await Ren.Report.SelectColumnsAsync("OrderDate", "Category", "Sales");
        await DateValueChart.CreateFromColumnHeadingAsync(Ren, "Category", "#create-visualisation-chart-browser");

        const string caption = "Date/Value Chart: Share of Sales by Category, as a pie per year";

        await Poll(ChartBrowserCaptionsAsync).ToContain(caption);

        var index = Array.IndexOf(await ChartBrowserCaptionsAsync(), caption);
        var choice = Ren.Root.Locator(".qa-ren-chart-browser-choice").Nth(index);

        // The latest two years side by side, two columns wide, a slider beneath them stepping back
        // through the rest.
        var widths = await Ren.Root.Locator(".qa-ren-chart-browser-choice").EvaluateAllAsync<double[]>(
            "choices => choices.map(choice => choice.clientWidth)");

        Expect(widths[index]).ToBeGreaterThan(widths.Min() * 2);
        await Poll(() => choice.Locator(".ren-pie-total").CountAsync()).ToBe(2);
        await Poll(() => choice.Locator(PeriodSlider).CountAsync()).ToBe(1);

        await choice.ClickAsync();

        await Poll(() => Ren.Root.Locator(PeriodSlider).CountAsync()).ToBe(1);
        await Poll(() => Ren.Root.Locator(".ren-pie-total").AllTextContentsAsync())
            .ToEqual(new[] { "40", "57" });

        // Each slice's share is inside it, and its name outside, its value on the line below.
        await Poll(() => Ren.Root.Locator(".ren-pie-label").AllTextContentsAsync())
            .ToEqual(new[] { "100%", "Core40", "88%", "Core50", "12%", "Launch7" });
    }

    [TestMethod("a chart picked in Suggested Charts can be subdivided by the selected text column")]
    public async Task AChartPickedInSuggestedChartsCanBeSubdividedByTheSelectedTextColumn()
    {
        await OpenChartBrowserAsync();

        await Ren.Root.Locator(".qa-ren-chart-browser-choice").Nth(SubdividedBarChartByMonth).ClickAsync();

        await Poll(() => DateValueChart.ChartCountAsync(Ren)).ToBe(1);
        await Poll(() => DateValueChart.SeriesCountAsync(Ren)).ToBe(1);
        await Poll(() => Ren.Root.Locator(SubdivisionMark).CountAsync()).ToBeGreaterThan(0);
    }

    [TestMethod("a chart picked in Suggested Charts from selected cells can be subdivided too")]
    public async Task AChartPickedInSuggestedChartsFromSelectedCellsCanBeSubdividedToo()
    {
        await Ren.OpenAsync(Fixture);
        await Ren.Report.SelectCellsAsync("Order Date", 1, "Order Lines", 8);

        await Ren.Report.RightClickCellAsync("Category", 1);
        await Ren.Root.MouseOverAsync("#create-visualisation");
        await Ren.Root.ClickAsync("#create-visualisation-chart-browser");

        // The choice is picked by its place, so the cells have to have offered the same charts as
        // the columns do.
        await Poll(() => ChartBrowserCaptionsAsync()).ToEqual(SuggestedCharts);

        await Ren.Root.Locator(".qa-ren-chart-browser-choice").Nth(SubdividedBarChartByMonth).ClickAsync();

        await Poll(() => DateValueChart.ChartCountAsync(Ren)).ToBe(1);
        await Poll(() => Ren.Root.Locator(SubdivisionMark).CountAsync()).ToBeGreaterThan(0);
    }

    private record PreviewSize(double Preview, double Chart);

    // The first preview's width, and that of the widest drawing in it, which is the chart's.
    private async Task<PreviewSize> FirstPreviewSizeAsync()
    {
        var widths = await Ren.Root.Locator(".ren-chart-browser__preview").First.EvaluateAsync<double[]>("""
            preview => [
                preview.clientWidth,
                Math.max(...Array.from(preview.querySelectorAll("svg"), svg => svg.getBoundingClientRect().width))
            ]
            """);

        return new PreviewSize(widths[0], widths[1]);
    }

    private async Task DragChartBrowserCornerAsync(float dx, float dy)
    {
        var handle = (await Ren.Root
            .Locator(".ren-chart-browser-window .ren-report-popup-window__resize-handle--bottom-right")
            .BoundingBoxAsync())!;

        var x = handle.X + handle.Width / 2;
        var y = handle.Y + handle.Height / 2;

        await Page.Mouse.MoveAsync(x, y);
        await Page.Mouse.DownAsync();
        await Page.Mouse.MoveAsync(x + dx, y + dy, new() { Steps = 5 });
        await Page.Mouse.UpAsync();
    }

    [TestMethod("the previews in Suggested Charts grow and shrink with its window")]
    public async Task ThePreviewsInSuggestedChartsGrowAndShrinkWithItsWindow()
    {
        await OpenChartBrowserAsync();
        await Poll(() => Ren.Root.Locator(".ren-chart-browser__preview .ren-x-axis g.tick").CountAsync())
            .ToBeGreaterThan(0);

        var before = await FirstPreviewSizeAsync();

        // Still wide enough for three previews in a row.
        await DragChartBrowserCornerAsync(-150, -100);

        await Poll(async () => (await FirstPreviewSizeAsync()).Preview).ToBeLessThan(before.Preview - 30);
        await Poll(async () =>
        {
            var size = await FirstPreviewSizeAsync();
            return Math.Abs(size.Chart - size.Preview);
        }).ToBeLessThan(5);

        var shrunk = await FirstPreviewSizeAsync();

        await DragChartBrowserCornerAsync(250, 100);

        await Poll(async () => (await FirstPreviewSizeAsync()).Chart).ToBeGreaterThan(shrunk.Chart + 30);
    }

    [TestMethod("a preview in Suggested Charts can be shown in focus mode without picking it")]
    public async Task APreviewInSuggestedChartsCanBeShownInFocusModeWithoutPickingIt()
    {
        await OpenChartBrowserAsync();
        await Poll(() => DateValueChart.ChartCountAsync(Ren)).ToBe(SuggestedCharts.Length);

        var choice = Ren.Root.Locator(".qa-ren-chart-browser-choice").Nth(BarChartByCategory);

        await Page.EvaluateAsync("""
            () => window.Ren.Messages.Events.visualisationContainerResize.handle(
                (guid, width) => { window.resizedWidth = width; }
            )
            """);

        Task<int> ResizedWidthAsync() => Page.EvaluateAsync<int>("() => window.resizedWidth ?? 0");

        await choice.HoverAsync();
        await choice.Locator(FocusModeButton).ClickAsync();

        await Poll(() => Ren.Root.Locator(FocusModeWindow).CountAsync()).ToBe(1);
        Expect(await Ren.Root.Locator(FocusModeWindow).TextContentAsync())
            .ToContain("Bar Chart: Order Lines by Category");
        Expect(await Ren.Root.Locator(".ren-chart-browser").CountAsync()).ToBe(1);

        // The chart is told its new size, there and back.
        await Poll(ResizedWidthAsync).ToBeGreaterThan(1000);

        await Ren.Root.Locator(FocusModeWindow + " " + FocusModeButton).ClickAsync();

        await Poll(() => Ren.Root.Locator(FocusModeWindow).CountAsync()).ToBe(0);
        await Poll(ResizedWidthAsync).ToBeLessThan(1000);
        await Poll(() => choice.Locator(".ren-visualisation").CountAsync()).ToBe(1);
        Expect(await DateValueChart.ChartCountAsync(Ren)).ToBe(SuggestedCharts.Length);
    }

    [TestMethod("a bar chart created from the grid is drawn across the selected text column")]
    public async Task ABarChartCreatedFromTheGridIsDrawnAcrossTheSelectedTextColumn()
    {
        await Ren.OpenAsync(Fixture);
        await Ren.Report.SelectColumnsAsync("Category", "Order Lines");
        await DateValueChart.CreateFromColumnHeadingAsync(Ren, "Category", "#create-visualisation-bar-chart");

        await Poll(() => DateValueChart.XAxisLabelsAsync(Ren)).ToEqual(new[] { "Nuts", "Screws" });
        await Poll(ValuesAsync).ToEqual(new[] { "605", "355" });
        await Poll(() => DateValueChart.SeriesCountAsync(Ren)).ToBe(1);
    }

    [TestMethod("a bar chart staggers labels too crowded to sit side by side rather than dropping them")]
    public async Task ABarChartStaggersLabelsTooCrowdedToSitSideBySideRatherThanDroppingThem()
    {
        // Twelve colours, named at length, with a count of votes each.
        await Ren.OpenAsync("bar-chart-labels/colour-votes.html");
        await Ren.Report.SelectColumnsAsync("Colour", "Votes");
        await DateValueChart.CreateFromColumnHeadingAsync(Ren, "Colour", "#create-visualisation-bar-chart");

        await Poll(() => DateValueChart.XAxisLabelsAsync(Ren)).ToEqual(new[]
        {
            "Sapphire", "Lavender", "Chartreuse", "Periwinkle", "Crimson", "Turquoise",
            "Vermilion", "Mahogany", "Burgundy", "Cornflower", "Aquamarine", "Tangerine"
        });

        // Every other one is lowered a line, so each clears the one two before it.
        Expect(await Ren.Page.EvaluateAsync<int>(
            "() => Ren.QA.DateValueChart.getDateAxisLabelPlacements().lowered")).ToBe(6);
    }

    [TestMethod("a histogram created from the grid bins the selected number column")]
    public async Task AHistogramCreatedFromTheGridBinsTheSelectedNumberColumn()
    {
        await Ren.OpenAsync(MonthlySalesFixture);
        await Ren.Report.SelectColumnsAsync("Product", "Sales");
        await DateValueChart.CreateFromColumnHeadingAsync(Ren, "Product", "#create-visualisation-histogram");

        // Sales of 100 to 135, in bins of 5.
        await Poll(() => DateValueChart.XAxisLabelsAsync(Ren))
            .ToEqual(new[] { "100", "105", "110", "115", "120", "125", "130", "135", "140" });
    }

    private async Task<string[]> ValuesAsync() => (await DateValueChart.DateValuesAsync(Ren)).Values.ToArray();

    [TestMethod("a chart across a text column's categories draws a bar per category, greatest first")]
    public async Task AChartAcrossATextColumnsCategoriesDrawsABarPerCategory()
    {
        await CreateChartAsync("Category", "Order Lines");

        await DateValueChart.ClickMenuPathAsync(Ren, "Chart type", "Categories of", "Category");

        await Poll(() => DateValueChart.XAxisLabelsAsync(Ren)).ToEqual(new[] { "Nuts", "Screws" });
        await Poll(ValuesAsync).ToEqual(new[] { "605", "355" });

        // The split by the same column is dropped, leaving the one series.
        await Poll(() => DateValueChart.SeriesCountAsync(Ren)).ToBe(1);
    }

    [TestMethod("a bar chart's menu offers its x axis, and a chart over dates' doesn't")]
    public async Task ABarChartsMenuOffersItsXAxis()
    {
        await CreateChartAsync("Category", "Order Lines");

        await DateValueChart.HoverMenuPathAsync(Ren, "Chart type");
        await Expect(Ren.Root.Locator("#x-axis-type")).ToBeVisibleAsync();
        await Expect(Ren.Root.Locator("#x-axis")).ToBeHiddenAsync();
        await Page.Keyboard.PressAsync("Escape");

        await DateValueChart.ClickMenuPathAsync(Ren, "Chart type", "Categories of", "Category");
        await Poll(() => DateValueChart.XAxisLabelsAsync(Ren)).ToEqual(new[] { "Nuts", "Screws" });

        await DateValueChart.HoverMenuPathAsync(Ren, "X axis", "Order categories by name");
        await Expect(Ren.Root.Locator("#x-axis-zoom-in")).ToBeVisibleAsync();
    }

    [TestMethod("a chart across a text column's categories keeps them when its aggregation changes")]
    public async Task AChartAcrossCategoriesKeepsThemWhenItsAggregationChanges()
    {
        await CreateChartAsync("Category", "Order Lines");

        await DateValueChart.ClickMenuPathAsync(Ren, "Chart type", "Categories of", "Category");
        await Poll(() => DateValueChart.XAxisLabelsAsync(Ren)).ToEqual(new[] { "Nuts", "Screws" });

        await DateValueChart.ClickSeriesMenuPathAsync(Ren, 1, "Values", "Aggregation", "Average");

        await Poll(() => DateValueChart.XAxisLabelsAsync(Ren)).ToEqual(new[] { "Nuts", "Screws" });
        await Poll(ValuesAsync).ToEqual(new[] { "151.25", "88.75" });
    }

    [TestMethod("a chart across a text column's categories names each bar by its category")]
    public async Task AChartAcrossATextColumnsCategoriesNamesEachBarByItsCategory()
    {
        await CreateChartAsync("Category", "Order Lines");

        await DateValueChart.ClickMenuPathAsync(Ren, "Chart type", "Categories of", "Category");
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

        await DateValueChart.ClickMenuPathAsync(Ren, "Chart type", "Histogram of", "Order Lines");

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

        await DateValueChart.ClickMenuPathAsync(Ren, "Chart type", "Histogram of", "Order Lines");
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

        await DateValueChart.ClickMenuPathAsync(Ren, "Chart type", "Categories of", "Category");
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

    [TestMethod("a histogram's pickers offer the width of its bins and value filters rather than a subdivision and split")]
    public async Task AHistogramsPickersOfferTheWidthOfItsBins()
    {
        await CreateChartAsync("Category", "Order Lines");

        await DateValueChart.ClickMenuPathAsync(Ren, "Chart type", "Histogram of", "Order Lines");
        await Poll(async () => (await DateValueChart.XAxisLabelsAsync(Ren))[0]).ToBe("70");

        await Poll(async () => await PickerLabelled("Bin width:").TextContentAsync() ?? "").ToContain("10");
        Expect(await PickerLabelled("Subdivide by:").CountAsync()).ToBe(0);
        Expect(await PickerLabelled("Split by:").CountAsync()).ToBe(0);
        Expect(await PickerLabelled("Filter values:").TextContentAsync() ?? "").ToContain("None");

        // Nor does its menu offer a subdivision.
        await DateValueChart.HoverMenuPathAsync(Ren, "X axis");
        await Expect(Ren.Root.Locator("#subdivide-by")).ToBeHiddenAsync();
    }

    [TestMethod("a histogram keeps only the rows whose value meets the conditions typed, its x axis spanning them")]
    public async Task AHistogramKeepsOnlyTheRowsWhoseValueMeetsTheConditionsTyped()
    {
        await CreateHistogramAsync();

        var editor = Ren.Root.Locator(".ren-value-expression-editor");
        var okButton = editor.GetByRole(AriaRole.Button, new() { Name = "OK", Exact = true });

        async Task<int> CountAsync() =>
            (await ValuesAsync()).Sum(value => int.TryParse(value, out var count) ? count : 0);

        await Poll(CountAsync).ToBe(8);

        // A condition that can't be read is refused, the editor staying open to show why.
        await DateValueChart.ClickMenuPathAsync(Ren, "Filter", "Filter values...");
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
        await DateValueChart.ClickMenuPathAsync(Ren, "Filter", "Filter values (value != 70; value < 190)...");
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

    [TestMethod("a chart over dates is filtered by conditions on its value")]
    public async Task AChartOverDatesIsFilteredByConditionsOnItsValue()
    {
        await CreateChartAsync("Order Date", "Order Lines");

        var editor = Ren.Root.Locator(".ren-value-expression-editor");

        async Task<int> TotalAsync() => (int)Math.Round((await ValuesAsync()).Sum(value =>
            double.TryParse(value.Replace(",", ""), out var number) ? number : 0));

        await Poll(TotalAsync).ToBe(960);

        // Its value is its value column's, 190 being the greatest of the order lines.
        await DateValueChart.ClickMenuPathAsync(Ren, "Filter", "Filter values...");
        await editor.Locator("textarea").FillAsync("value < 190");
        await editor.GetByRole(AriaRole.Button, new() { Name = "OK", Exact = true }).ClickAsync();
        await Poll(TotalAsync).ToBe(770);

        // Only a histogram has a picker for them, the menu naming them.
        Expect(await PickerLabelled("Filter values:").CountAsync()).ToBe(0);
        await DateValueChart.ClickMenuPathAsync(Ren, "Filter", "Filter values (value < 190)...");
        await Expect(editor.Locator("textarea")).ToHaveValueAsync("value < 190");

        Expect(await Page.EvaluateAsync<string>("""
            () => JSON.stringify(Ren.VisualisationCollection.getVisualisations()
                .find(visualisation => visualisation.filterValues !== undefined).filterValues)
            """)).ToBe("[\"value < 190\"]");
    }

    [TestMethod("a histogram counts its rows, its picker choosing the column it bins")]
    public async Task AHistogramCountsItsRowsItsPickerChoosingTheColumnItBins()
    {
        await Ren.OpenAsync("ported/DateValueChartTest05.html");
        await Ren.Report.SelectColumnsAsync(new[] { "Date", "Searches", "Published" });
        await DateValueChart.CreateFromColumnHeadingAsync(Ren, "Searches");

        await DateValueChart.ClickMenuPathAsync(Ren, "Chart type", "Histogram of", "Published");

        var histogramPicker = PickerLabelled("Histogram of:");
        var legend = Ren.Root.Locator(".ren-date-value-chart-legend-html").First;
        var items = Ren.Root.Locator(".ren-context-menu .ren-context-menu__item--clickable");

        await Poll(async () => await histogramPicker.TextContentAsync() ?? "").ToContain("Published");
        await Poll(async () => await legend.TextContentAsync() ?? "").ToBe("Count");
        Expect(await PickerLabelled("Value:").CountAsync()).ToBe(0);

        // Choosing another column bins that one instead, as the Chart type menu does.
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
        await DateValueChart.ClickMenuPathAsync(Ren, "Chart type", "Dates");
        await Poll(async () => await legend.TextContentAsync() ?? "").ToBe("Searches");
    }

    [TestMethod("a bar chart's value can be its row count, named as the data names it")]
    public async Task ABarChartsValueCanBeItsRowCount()
    {
        await Ren.OpenAsync("ported/DateValueChartTest05.html");
        await Ren.Report.SelectColumnsAsync(new[] { "Date", "Searches", "Published" });
        await DateValueChart.CreateFromColumnHeadingAsync(Ren, "Searches");

        await DateValueChart.ClickMenuPathAsync(Ren, "Chart type", "Categories of", "Event");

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

        await DateValueChart.ClickMenuPathAsync(Ren, "Chart type", "Histogram of", "Order Lines");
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

        await DateValueChart.ClickMenuPathAsync(Ren, "Chart type", "Histogram of", "Order Lines");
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

        await DateValueChart.ClickMenuPathAsync(Ren, "Chart type", "Categories of", "Category");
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

        await DateValueChart.ClickMenuPathAsync(Ren, "Chart type", "Categories of", "Category");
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

        await DateValueChart.ClickMenuPathAsync(Ren, "Chart type", "Histogram of", "Order Lines");
        await DateValueChart.ClickMenuPathAsync(Ren, "Chart type", "Dates");

        await Poll(async () => (await DateValueChart.DatesWithValuesAsync(Ren))[0]).ToMatch("^2024");
    }
}
