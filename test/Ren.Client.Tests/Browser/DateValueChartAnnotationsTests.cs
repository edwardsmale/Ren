using Microsoft.Playwright;

namespace Ren.Client.Tests.Browser;

// These tests cover a chart's annotations: notes added, edited and removed from its menu, which can
// shade the dates they are about behind the series, and can be dragged around the plot.
[TestClass]
public class DateValueChartAnnotationsTests : BrowserTest
{
    private const string Fixture = "ported/DateValueChartTest01.html";
    private const string FirstTick = ".ren-x-axis.ren-date-axis g.tick >> nth=0";
    private const string Note = ".ren-annotation__note";
    private const string Shading = "[data-annotation-shading]";

    private ILocator Field(string name) => Page.Locator(".qa-ren-annotation-popup-" + name);

    private async Task CreateChartAsync()
    {
        await Ren.OpenAsync(Fixture);
        await Ren.Report.SelectColumnsAsync("CreatedOn", "Unique Searches Per Day");
        await DateValueChart.CreateFromColumnHeadingAsync(Ren, "CreatedOn");
    }

    private async Task AddNoteAsync(string label, string text = "")
    {
        await DateValueChart.ClickMenuPathAsync(Ren, "Annotations", "Add annotation...");
        await Field("label").FillAsync(label);
        await Field("text").FillAsync(text);
        await Field("ok").ClickAsync();
        await Expect(Field("ok")).ToHaveCountAsync(0);
        await Ren.WaitUntilLoadedAsync();
    }

    private async Task ShadeFirstPeriodAsync(string label)
    {
        await DateValueChart.OpenMenuAsync(Ren, FirstTick);
        await Ren.Root.ClickAsync("#chart-annotate-period");
        await Field("label").FillAsync(label);
        await Field("ok").ClickAsync();
        await Expect(Ren.Root.Locator(Shading)).ToHaveCountAsync(1);
    }

    private async Task DragNoteAsync(float x, float y)
    {
        var box = (await Ren.Root.Locator(Note).BoundingBoxAsync())!;
        var startX = box.X + box.Width / 2;
        var startY = box.Y + box.Height / 2;

        await Page.Mouse.MoveAsync(startX, startY);
        await Page.Mouse.DownAsync();
        await Page.Mouse.MoveAsync(startX + x, startY + y, new() { Steps = 5 });
        await Page.Mouse.UpAsync();
    }

    [TestMethod("adds a note, saved with the chart")]
    public async Task AddsANoteSavedWithTheChart()
    {
        await CreateChartAsync();
        await AddNoteAsync("Launch", "The new site");

        await Expect(Ren.Root.Locator(Note)).ToHaveCountAsync(1);
        await Expect(Ren.Root.Locator(Note + " tspan").First).ToHaveTextAsync("Launch");
        await Expect(Ren.Root.Locator(Shading)).ToHaveCountAsync(0);
        Expect(await SavedSettingsTextAsync()).ToContain("\"annotations\":[{");
    }

    [TestMethod("shades the period right-clicked, behind the series and the full height of the plot")]
    public async Task ShadesThePeriodRightClicked()
    {
        await CreateChartAsync();
        await ShadeFirstPeriodAsync("First");

        var isBehind = await Ren.Root.Locator(".ren-annotation-shading").EvaluateAsync<bool>(
            "group => group.parentNode.firstElementChild === group");

        Expect(isBehind).ToBe(true);

        // The first tick is halfway through its period, so the shading is centred on it.
        var difference = await Page.EvaluateAsync<double>("""
            () => {

                const shading = document.querySelector("[data-annotation-shading]").getBoundingClientRect();
                const label = document.querySelector(".ren-x-axis.ren-date-axis g.tick text").getBoundingClientRect();

                return Math.abs((shading.left + shading.right - label.left - label.right) / 2);
            }
            """);

        Expect(difference).ToBeLessThan(4);
    }

    [TestMethod("moves a note dragged, without narrowing the dates shown")]
    public async Task MovesANoteDragged()
    {
        await CreateChartAsync();
        await AddNoteAsync("Launch");

        var ticks = await DateValueChart.XAxisLabelsAsync(Ren);
        var before = (await Ren.Root.Locator(Note).BoundingBoxAsync())!;

        await DragNoteAsync(-60, -40);

        var after = (await Ren.Root.Locator(Note).BoundingBoxAsync())!;

        // To the nearest day, so a few pixels either way.
        Expect(Math.Abs(after.X - before.X + 60)).ToBeLessThan(12);
        Expect(Math.Abs(after.Y - before.Y + 40)).ToBeLessThan(3);
        Expect(await DateValueChart.XAxisLabelsAsync(Ren)).ToEqual(ticks);
        Expect(await SavedSettingsTextAsync()).ToContain("\"top\":");
    }

    [TestMethod("joins a note dragged clear of its shading back to it")]
    public async Task JoinsANoteDraggedClearOfItsShadingBackToIt()
    {
        await CreateChartAsync();
        await ShadeFirstPeriodAsync("First");

        var connector = Ren.Root.Locator(".ren-annotation__connector");

        await Expect(connector).ToHaveAttributeAsync("display", "none");
        await DragNoteAsync(250, 60);
        await Expect(connector).ToHaveAttributeAsync("display", "inline");
    }

    [TestMethod("edits a note double-clicked")]
    public async Task EditsANoteDoubleClicked()
    {
        await CreateChartAsync();
        await AddNoteAsync("Launch");
        await Ren.Root.Locator(Note).DblClickAsync();

        await Expect(Field("label")).ToHaveValueAsync("Launch");
        await Field("label").FillAsync("Relaunch");
        await Field("ok").ClickAsync();

        await Expect(Ren.Root.Locator(Note + " tspan")).ToHaveTextAsync("Relaunch");
    }

    [TestMethod("removes a note from its own menu")]
    public async Task RemovesANoteFromItsOwnMenu()
    {
        await CreateChartAsync();
        await AddNoteAsync("Launch");
        await DateValueChart.ClickMenuPathOnAsync(Ren, Note, "Remove this annotation");

        await Expect(Ren.Root.Locator(Note)).ToHaveCountAsync(0);
    }

    [TestMethod("adds nothing where nothing is entered")]
    public async Task AddsNothingWhereNothingIsEntered()
    {
        await CreateChartAsync();
        await DateValueChart.ClickMenuPathAsync(Ren, "Annotations", "Add annotation...");
        await Field("ok").ClickAsync();

        await Expect(Page.Locator(".ren-annotation-popup__error")).ToBeVisibleAsync();
        await Expect(Ren.Root.Locator(Note)).ToHaveCountAsync(0);
    }
}
