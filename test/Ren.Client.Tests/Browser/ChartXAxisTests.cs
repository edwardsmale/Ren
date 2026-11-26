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

        // 70 to 190 in bins of 10, the empty ones drawn too.
        await Poll(async () => (await DateValueChart.XAxisLabelsAsync(Ren))[0]).ToBe("70–80");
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
