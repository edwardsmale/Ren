namespace Ren.Client.Tests.Browser;

// These tests cover maintainAspectRatio, the visualisation setting that has each of a popup's
// resize handles keep the ratio of its width to its height.  The fixture's chart popup is 600px by
// 300px, a ratio of 2.
[TestClass]
public class PopupAspectRatioTests : BrowserTest
{
    private const string Fixture = "popup-aspect-ratio.html";

    private const string Popup = ".ren-report-popup-window";

    private sealed record Size(double Width, double Height);

    private Task<Size> PopupSizeAsync() => Ren.Root.Locator(Popup).First.EvaluateAsAsync<Size>(
        "popup => ({ width: popup.offsetWidth, height: popup.offsetHeight })");

    private Task SetMaintainAspectRatioAsync(bool value) => Page.EvaluateAsync("""
        (value) => {
            Ren.VisualisationCollection.getVisualisations()
                .find(v => v.visualisationTypeName === "Chart")
                .maintainAspectRatio = value;
        }
        """, value);

    // A point, as [x, y], where the popup window's resize handle is uppermost, as the title bar's
    // buttons cover parts of its top handle.
    private async Task<(float X, float Y)> PointOnHandleAsync(string position)
    {
        var point = await Page.EvaluateAsync<float[]>("""
            (position) => {
                const handle = document.querySelector(
                    ".ren-report-popup-window .ren-report-popup-window__resize-handle--" + position);
                const rect = handle.getBoundingClientRect();
                const y = rect.top + rect.height / 2;
                for (let x = rect.left + rect.width / 2; x > rect.left; x -= 2) {
                    if (document.elementFromPoint(x, y) === handle) return [x, y];
                }
                for (let x = rect.left + rect.width / 2; x < rect.right; x += 2) {
                    if (document.elementFromPoint(x, y) === handle) return [x, y];
                }
                return null;
            }
            """, position);

        return (point[0], point[1]);
    }

    private async Task DragHandleAsync(string position, float deltaX, float deltaY)
    {
        var (x, y) = await PointOnHandleAsync(position);

        await Page.Mouse.MoveAsync(x, y);
        await Page.Mouse.DownAsync();
        await Page.Mouse.MoveAsync(x + deltaX, y + deltaY, new() { Steps = 5 });
        await Page.Mouse.UpAsync();
    }

    private async Task OpenAsync()
    {
        await Ren.OpenAsync(Fixture);
        await Expect(Ren.Root.Locator(Popup).First).ToBeVisibleAsync();
        await Poll(async () => (await PopupSizeAsync()).Width).ToBe(600.0);
    }

    [TestMethod("MaintainAspectRatio_ResizedByEachHandle_KeepsTheRatioOfWidthToHeight")]
    public async Task MaintainAspectRatio_ResizedByEachHandle_KeepsTheRatioOfWidthToHeight()
    {
        await OpenAsync();

        var drags = new (string Position, float DeltaX, float DeltaY)[]
        {
            ("right", 60, 0),
            ("bottom", 0, 30),
            ("bottom-right", 40, 5),
            ("bottom-right", 5, -40),
            ("left", 40, 0),
            ("top", 0, -20)
        };

        foreach (var (position, deltaX, deltaY) in drags)
        {
            var before = await PopupSizeAsync();

            await DragHandleAsync(position, deltaX, deltaY);

            var after = await PopupSizeAsync();

            Expect(after.Width, position).Not.ToBe(before.Width);
            Expect(after.Height, position).Not.ToBe(before.Height);
            Expect(after.Width / after.Height, position).ToBeCloseTo(2, 1);
        }
    }

    [TestMethod("MaintainAspectRatio_TurnedOff_RightHandleLeavesTheHeight")]
    public async Task MaintainAspectRatio_TurnedOff_RightHandleLeavesTheHeight()
    {
        await OpenAsync();
        await SetMaintainAspectRatioAsync(false);

        await DragHandleAsync("right", 60, 0);

        var size = await PopupSizeAsync();

        Expect(size.Width).ToBeCloseTo(660, 0);
        Expect(size.Height).ToBe(300.0);
    }
}
