namespace Ren.Client.Tests.Browser;

// These tests cover "Value label frequency" on a chart's "Labels" submenu, which labels only the
// first point in each week, month and so on.  The fixture's chart has a bar a day.
[TestClass]
public class DateValueChartValueLabelFrequencyTests : BrowserTest
{
    private const string Fixture = "ported/DateValueChartTest01.html";
    private const string EveryPoint = "Every point";

    private async Task CreateChartAsync()
    {
        await Ren.OpenAsync(Fixture);
        await Ren.Report.SelectColumnsAsync("CreatedOn", "Unique Searches Per Day");
        await DateValueChart.CreateFromColumnHeadingAsync(Ren, "CreatedOn");
    }

    private Task SelectFrequencyAsync(string optionText) =>
        DateValueChart.ClickMenuPathAsync(Ren, "Labels", "Value label frequency", optionText);

    // Gets which of the chart's points, in date order, are due a label.
    private Task<int[]> LabelledIndexesAsync() => Page.EvaluateAsync<int[]>("""
        () => Array.from(document.querySelectorAll(".ren-value-labels-layer .ren-text-wrapper"))
            .map((wrapper, index) => getComputedStyle(wrapper).display === "none" ? -1 : index)
            .filter(index => index !== -1)
        """);

    // Gets the first plotted point in each period, worked out from the dates plotted.
    private Task<int[]> FirstIndexesAsync(string periodCalcMethod) => Page.EvaluateAsync<int[]>("""
        method => {

            const periods = new Set();
            const indexes = [];

            Array.from(document.querySelectorAll(".ren-value-labels-layer .ren-text-wrapper title"))
                .forEach((title, index) => {

                    const date = new Date(title.textContent.split("\n")[0]);
                    const period = String(Ren.DateUtils[method](date));

                    if (periods.has(period)) return;

                    periods.add(period);
                    indexes.push(index);
                });

            return indexes;
        }
        """, periodCalcMethod);

    [TestMethod("labels only the first point in each period, saved with the chart")]
    public async Task LabelsOnlyTheFirstPointInEachPeriod()
    {
        await CreateChartAsync();

        var everyIndex = await LabelledIndexesAsync();
        Expect(everyIndex.Length).ToBeGreaterThan(1);

        await SelectFrequencyAsync("Year");

        var labelled = await LabelledIndexesAsync();

        Expect(labelled.Length).ToBeLessThan(everyIndex.Length);
        Expect(labelled).ToEqual(await FirstIndexesAsync("startOfYear"));
        Expect(await SavedSettingsTextAsync()).ToContain("\"valueLabelFrequency\":\"year\"");
    }

    [TestMethod("every point is labelled again once set back")]
    public async Task EveryPointIsLabelledAgainOnceSetBack()
    {
        await CreateChartAsync();

        var everyIndex = await LabelledIndexesAsync();

        await SelectFrequencyAsync("Year");
        await SelectFrequencyAsync(EveryPoint);

        Expect(await LabelledIndexesAsync()).ToEqual(everyIndex);
        Expect(await SavedSettingsTextAsync()).Not.ToContain("\"valueLabelFrequency\":\"year\"");
    }

    [TestMethod("a mark of the highest value gives it where its point has no label")]
    public async Task AMarkGivesItsValueWhereItsPointHasNoLabel()
    {
        await CreateChartAsync();
        await SelectFrequencyAsync("Year");
        await DateValueChart.ClickMenuPathAsync(Ren, "Analysis", "Mark highest and lowest");
        await Ren.Root.Locator(".ren-extreme-label").First.WaitForAsync();

        // Only the first point is labelled, so at least one of the two marks is of another.
        var shownValueCount = await Page.EvaluateAsync<int>("""
            () => Array.from(document.querySelectorAll(".ren-extreme-label tspan:last-child"))
                .filter(value => getComputedStyle(value).display !== "none").length
            """);

        Expect(shownValueCount).ToBeGreaterThan(0);
    }
}
