namespace Ren.Client.Tests.Browser;

// These tests cover disableZoom, the visualisation setting that stops Ctrl + mouse wheel zooming a
// visualisation's popup.  The fixture's filter module popup was saved zoomed to 1.5.
[TestClass]
public class PopupZoomTests : BrowserTest
{
    private const string Fixture = "popup-zoom.html";

    private const string Popup = ".ren-report-popup-window";

    private Task<string> TransformAsync() =>
        Ren.Root.Locator(Popup).First.EvaluateAsync<string>("popup => popup.style.transform || \"none\"");

    private async Task OpenAsync()
    {
        await Ren.OpenAsync(Fixture);
        await Expect(Ren.Root.Locator(Popup).First).ToBeVisibleAsync();
        await Expect(Ren.Root.Locator(".ren-filter-module")).ToHaveCountAsync(1);
    }

    // Turns the wheel once towards zooming in, with Ctrl held and the mouse over the popup.
    private async Task CtrlWheelOverThePopupAsync()
    {
        var popup = (await Ren.Root.Locator(Popup).First.BoundingBoxAsync())!;

        await Page.Mouse.MoveAsync(popup.X + popup.Width / 2, popup.Y + popup.Height / 2);
        await Page.Keyboard.DownAsync("Control");
        await Page.Mouse.WheelAsync(0, -100);
        await Page.Keyboard.UpAsync("Control");
    }

    [TestMethod("a popup opens at its saved zoom, and Ctrl + wheel zooms it")]
    public async Task ByDefault_ThePopupIsZoomed()
    {
        await OpenAsync();
        await Poll(TransformAsync).ToBe("scale(1.5)");

        await CtrlWheelOverThePopupAsync();

        await Poll(TransformAsync).ToBe("scale(1.55)");
    }

    [TestMethod("a popup whose visualisation has disableZoom isn't zoomed by Ctrl + wheel")]
    public async Task DisableZoom_SetOnTheVisualisation_CtrlWheelLeavesThePopup()
    {
        await OpenAsync();
        await Poll(TransformAsync).ToBe("scale(1.5)");

        await Page.EvaluateAsync("""
            () => Ren.VisualisationCollection.getVisualisations()
                .find(v => v.visualisationTypeName === "FilterModule").disableZoom = true
            """);
        await CtrlWheelOverThePopupAsync();

        // Long enough for the wheel to have been handled.
        await Page.EvaluateAsync("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))");
        Expect(await TransformAsync()).ToBe("scale(1.5)");
    }

    [TestMethod("a type whose defaultOptions set disableZoom has its popups open unzoomed, and not zoomed by Ctrl + wheel")]
    public async Task DisableZoom_SetByTheType_ThePopupIsNotZoomed()
    {
        // Before the page's settings are applied.
        await Page.AddInitScriptAsync("""
            document.addEventListener("DOMContentLoaded", () => {
                window.Ren.VisualisationTypes.getByTypeName("FilterModule")
                    .defaultOptions.disableZoom = true;
            });
            """);

        await OpenAsync();
        Expect(await TransformAsync()).ToBe("none");

        await CtrlWheelOverThePopupAsync();

        await Page.EvaluateAsync("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))");
        Expect(await TransformAsync()).ToBe("none");
    }
}
