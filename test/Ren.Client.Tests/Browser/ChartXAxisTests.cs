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

    [TestMethod("a histogram's pickers offer the width of its bins rather than a subdivision")]
    public async Task AHistogramsPickersOfferTheWidthOfItsBins()
    {
        await CreateChartAsync("Category", "Order Lines");

        await DateValueChart.ClickMenuPathAsync(Ren, "X axis", "Histogram of", "Order Lines");
        await Poll(async () => (await DateValueChart.XAxisLabelsAsync(Ren))[0]).ToBe("70");

        await Poll(async () => await PickerLabelled("Bin width:").TextContentAsync() ?? "").ToContain("10");
        Expect(await PickerLabelled("Subdivide by:").CountAsync()).ToBe(0);
        Expect(await PickerLabelled("Split by:").CountAsync()).ToBe(1);
    }

    [TestMethod("sliding a histogram's bin width redraws it in bins that wide")]
    public async Task SlidingAHistogramsBinWidthRedrawsIt()
    {
        await CreateChartAsync("Category", "Order Lines");

        await DateValueChart.ClickMenuPathAsync(Ren, "X axis", "Histogram of", "Order Lines");
        await Poll(async () => (await DateValueChart.XAxisLabelsAsync(Ren))[0]).ToBe("70");

        await PickerLabelled("Bin width:").ClickAsync();

        // The slider stops at 2, 2.5, 5, 10, 20 and so on, from about a hundred bins to one.
        var slider = Ren.Root.Locator(".qa-ren-number-editor-slider");

        Expect(await slider.InputValueAsync()).ToBe("3");

        await slider.FillAsync("4");

        await Poll(() => DateValueChart.XAxisLabelsAsync(Ren)).ToEqual(new[]
        {
            "60", "80", "100", "120", "140", "160", "180", "200"
        });
        Expect(await Ren.Root.Locator(".qa-ren-number-editor-input").InputValueAsync()).ToBe("20");
        await Poll(async () => await PickerLabelled("Bin width:").TextContentAsync() ?? "").ToContain("20");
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
