using Microsoft.Playwright;

namespace Ren.Client.Tests.Browser;

// These tests cover resizing a chart that sits in the page, rather than in a popup, by the handles
// it has in edit mode.
[TestClass]
public class ChartResizeTests : BrowserTest
{
    private const string Fixture = "chart-resize.html";

    private const string Chart = ".ren-visualisation--chart";
    private const string CornerHandle = ".js-ren-visualisation-resize-handle-bottom-right";
    private const string RightHandle = ".js-ren-visualisation-resize-handle-right";
    private const string BottomHandle = ".js-ren-visualisation-resize-handle-bottom";

    private const string GetChart =
        "Ren.VisualisationCollection.getVisualisations().find(v => v.settingsId === 'searches-chart')";

    private async Task OpenInEditModeAsync()
    {
        await Ren.OpenAsync(Fixture);
        await Page.EvaluateAsync("""
            () => {
                if (!Ren.ReportEditModeModule.getIsEditMode()) Ren.ReportEditModeModule.toggleEditMode();
            }
            """);
        await Expect(Page.Locator(CornerHandle)).ToBeVisibleAsync();
    }

    private async Task<(int Width, int Height)> SizeAsync(string selector)
    {
        var box = await Page.Locator(selector).First.BoundingBoxAsync();

        return ((int)Math.Round(box!.Width), (int)Math.Round(box.Height));
    }

    private async Task DragAsync(string handle, float x, float y)
    {
        var box = await Page.Locator(handle).BoundingBoxAsync();
        var startX = box!.X + box.Width / 2;
        var startY = box.Y + box.Height / 2;

        await Page.Mouse.MoveAsync(startX, startY);
        await Page.Mouse.DownAsync();
        await Page.Mouse.MoveAsync(startX + x, startY + y, new MouseMoveOptions { Steps = 5 });
        await Page.Mouse.UpAsync();
    }

    [TestMethod("a chart's resize handles are there only in edit mode")]
    public async Task ResizeHandlesAreThereOnlyInEditMode()
    {
        await OpenInEditModeAsync();

        await Page.EvaluateAsync("() => Ren.ReportEditModeModule.toggleEditMode()");

        await Expect(Page.Locator(CornerHandle)).ToHaveCountAsync(1);
        await Expect(Page.Locator(CornerHandle)).ToBeHiddenAsync();
    }

    [TestMethod("dragging a chart's corner resizes the chart and what it draws")]
    public async Task DraggingTheCornerResizesTheChartAndWhatItDraws()
    {
        await OpenInEditModeAsync();

        var before = await SizeAsync(Chart);
        var drawnBefore = await SizeAsync(Chart + " svg");

        await DragAsync(CornerHandle, -200, 100);

        await Poll(() => SizeAsync(Chart)).ToBe((before.Width - 200, before.Height + 100));
        await Poll(async () => (await SizeAsync(Chart + " svg")).Width).ToBeLessThan(drawnBefore.Width - 150);
        await Poll(async () => (await SizeAsync(Chart + " svg")).Height).ToBeGreaterThan(drawnBefore.Height + 50);
    }

    [TestMethod("each edge of a chart resizes one dimension")]
    public async Task EachEdgeResizesOneDimension()
    {
        await OpenInEditModeAsync();

        var before = await SizeAsync(Chart);

        await DragAsync(RightHandle, -100, 50);
        await Poll(() => SizeAsync(Chart)).ToBe((before.Width - 100, before.Height));

        await DragAsync(BottomHandle, 50, 60);
        await Poll(() => SizeAsync(Chart)).ToBe((before.Width - 100, before.Height + 60));
    }

    [TestMethod("a resized chart keeps its size when saved and when drawn again")]
    public async Task ResizedChartKeepsItsSizeWhenSavedAndWhenDrawnAgain()
    {
        await OpenInEditModeAsync();
        await DragAsync(CornerHandle, -200, 100);

        var size = await SizeAsync(Chart);
        var expected = $"{size.Width}px,{size.Height}px";

        Expect(await Page.EvaluateAsync<string>("""
            () => {
                const saved = Ren.VisualisationsTransformer.transform(false)
                    .find(v => v.settingsId === "searches-chart");
                return saved.resizedWidth + "," + saved.resizedHeight;
            }
            """)).ToBe(expected);

        // Where a chart declared as markup has its size saved.
        Expect(await Page.EvaluateAsync<string>($$"""
            () => {
                const saved = Ren.VisualisationPropertiesTransformer
                    .transform([{{GetChart}}])["searches-chart"];
                return saved.resizedWidth + "," + saved.resizedHeight;
            }
            """)).ToBe(expected);

        await Page.EvaluateAsync($"() => {{ {GetChart}.recreate(); }}");
        await Ren.WaitUntilLoadedAsync();

        await Poll(() => SizeAsync(Chart)).ToBe(size);
        await Expect(Page.Locator(CornerHandle)).ToHaveCountAsync(1);
    }

    [TestMethod("a resized chart is drawn at its saved size when the report is reloaded")]
    public async Task ResizedChartIsDrawnAtItsSavedSizeWhenTheReportIsReloaded()
    {
        await OpenInEditModeAsync();
        await DragAsync(CornerHandle, -200, 100);

        var size = await SizeAsync(Chart);

        await Ren.OpenWithSettingsAsync(Fixture, await Ren.SavedSettingsAsync());

        await Poll(() => SizeAsync(Chart)).ToBe(size);
        await Poll(async () => (await SizeAsync(Chart + " svg")).Width).ToBe(size.Width);
    }

    [TestMethod("Reset returns a resized chart to its declared size")]
    public async Task ResetReturnsAResizedChartToItsDeclaredSize()
    {
        await OpenInEditModeAsync();

        var before = await SizeAsync(Chart);

        await DragAsync(CornerHandle, -200, 100);
        await Poll(() => SizeAsync(Chart)).Not.ToBe(before);

        await Page.EvaluateAsync($"() => {{ Ren.VisualisationOriginalSettings.reset({GetChart}); }}");
        await Ren.WaitUntilLoadedAsync();

        await Poll(() => SizeAsync(Chart)).ToBe(before);
    }
}
