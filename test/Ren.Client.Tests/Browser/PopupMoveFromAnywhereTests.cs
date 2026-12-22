namespace Ren.Client.Tests.Browser;

// These tests cover moveFromAnywhere, the visualisation setting that lets a popup be moved by
// dragging anywhere on its content, as by its title bar, with a hand shown over the content.
[TestClass]
public class PopupMoveFromAnywhereTests : BrowserTest
{
    private const string Fixture = "popup-move-from-anywhere.html";

    private const string Popup = ".ren-report-popup-window";

    private const string Content = Popup + "__content-container";

    private sealed record Box(double Left, double Top, double Width, double Height);

    private Task<Box> PopupBoxAsync() => Ren.Root.Locator(Popup).First.EvaluateAsAsync<Box>("""
        popup => {
            const rect = popup.getBoundingClientRect();
            return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
        }
        """);

    // The cursor shown over the element at the middle of the popup's content, which is one of
    // the chart's own elements rather than the content container.
    private Task<string> CursorOverContentAsync() => Ren.Root.Locator(Content).First.EvaluateAsync<string>("""
        container => {
            const rect = container.getBoundingClientRect();
            const element = document.elementFromPoint(
                rect.left + rect.width / 2, rect.top + rect.height / 2);
            return getComputedStyle(element).cursor;
        }
        """);

    private Task SetMoveFromAnywhereAsync(bool value) => Page.EvaluateAsync("""
        (value) => {
            const chart = Ren.VisualisationCollection.getVisualisations()
                .find(v => v.visualisationTypeName === "Chart");
            chart.moveFromAnywhere = value;
            chart.popup.setMoveFromAnywhere(value);
        }
        """, value);

    private async Task DragContentAsync(float deltaX, float deltaY)
    {
        var content = (await Ren.Root.Locator(Content).First.BoundingBoxAsync())!;

        await DragMouseAsync(content.X + content.Width / 2, content.Y + content.Height / 2, deltaX, deltaY);
    }

    private async Task OpenAsync()
    {
        await Ren.OpenAsync(Fixture);
        await Expect(Ren.Root.Locator(Popup).First).ToBeVisibleAsync();
        await Poll(async () => (await PopupBoxAsync()).Width).ToBe(600.0);
        await Expect(Ren.Root.Locator(Content + " svg").First).ToBeVisibleAsync();
    }

    [TestMethod("MoveFromAnywhere_Set_ShowsAHandOverTheContent")]
    public async Task MoveFromAnywhere_Set_ShowsAHandOverTheContent()
    {
        await OpenAsync();

        Expect(await CursorOverContentAsync()).ToBe("grab");
    }

    [TestMethod("MoveFromAnywhere_Set_DraggingTheContentMovesThePopup")]
    public async Task MoveFromAnywhere_Set_DraggingTheContentMovesThePopup()
    {
        await OpenAsync();
        var before = await PopupBoxAsync();

        await DragContentAsync(-120, 60);

        var after = await PopupBoxAsync();

        Expect(after.Left - before.Left).ToBeCloseTo(-120, 0);
        Expect(after.Top - before.Top).ToBeCloseTo(60, 0);
        Expect(after.Width).ToBe(before.Width);
        Expect(after.Height).ToBe(before.Height);
    }

    // Chrome hides scroll bars when headless, so borders stand in for them: they too are part of the
    // container past its client width and height.
    [TestMethod("MoveFromAnywhere_ContentsScrollBarsDragged_LeavesThePopup")]
    [DataRow(true)]
    [DataRow(false)]
    public async Task MoveFromAnywhere_ContentsScrollBarsDragged_LeavesThePopup(bool isVertical)
    {
        await OpenAsync();
        await Ren.Root.Locator(Content).First.EvaluateAsync("""
            (container, side) => { container.style[side] = "40px solid grey"; }
            """, isVertical ? "borderRight" : "borderBottom");

        var before = await PopupBoxAsync();
        var content = (await Ren.Root.Locator(Content).First.BoundingBoxAsync())!;

        await DragMouseAsync(
            content.X + (isVertical ? content.Width - 20 : content.Width / 2),
            content.Y + (isVertical ? content.Height / 2 : content.Height - 20),
            -120,
            60);

        Expect(await PopupBoxAsync()).ToEqual(before);
    }

    [TestMethod("MoveFromAnywhere_TurnedOff_DraggingTheContentLeavesThePopup")]
    public async Task MoveFromAnywhere_TurnedOff_DraggingTheContentLeavesThePopup()
    {
        await OpenAsync();
        await SetMoveFromAnywhereAsync(false);
        var before = await PopupBoxAsync();

        await DragContentAsync(-120, 60);

        Expect(await PopupBoxAsync()).ToEqual(before);
        Expect(await CursorOverContentAsync()).Not.ToBe("grab");
    }
}
