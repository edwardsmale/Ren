namespace Ren.Client.Tests.Browser;

// These tests cover the report's controls at the top right (see Ren.ReportHeaderModule), which are
// in front of popped-in popup windows, and behind floating ones.
[TestClass]
public class ReportHeaderModuleTests : BrowserTest
{
    private const string Toggle = ".js-ren-report-edit-mode-module";

    // Opens a report with a popped-in filter module, puts the report's controls on the page, which
    // a fixture page doesn't have, and turns on edit mode with their Edit toggle.
    private async Task OpenAsync()
    {
        await Ren.OpenAsync("relative-position-drag.html");
        await Expect(Page.Locator(".ren-filter-module")).ToHaveCountAsync(1);
        await Page.EvaluateAsync("() => window.Ren.ReportHeaderModule.initialise('body')");
        await Page.Locator(".ren-report-header-module").WaitForAsync(new() { State = Microsoft.Playwright.WaitForSelectorState.Attached });
        await Page.EvaluateAsync("() => window.Ren.ReportEditModeModule.initialise()");
        await Page.Locator(Toggle).ClickAsync();
        await Poll(() => Page.EvaluateAsync<bool>("() => window.Ren.ReportEditModeModule.getIsEditMode()")).ToBe(true);
    }

    private async Task<(float X, float Y)> MiddleAsync(string selector)
    {
        var box = (await Page.Locator(selector).BoundingBoxAsync())!;

        return (box.X + box.Width / 2, box.Y + box.Height / 2);
    }

    // Gets whether what is drawn at the middle of the Edit toggle is part of the report's controls.
    private Task<bool> ToggleIsInFrontAsync() => Page.EvaluateAsync<bool>("""
        (selector) => {
            const rect = document.querySelector(selector).getBoundingClientRect();
            const element = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
            return !!element?.closest(".ren-report-header-module");
        }
        """, Toggle);

    private const string FilterWindow = """
        () => Ren.PopupRelativePositioning.getPopupWindow(Ren.VisualisationCollection.getVisualisations()
            .find(v => v.visualisationTypeName === "FilterModule"))
        """;

    [TestMethod("the report's controls are in front of a popped-in popup window over them, and its handles")]
    public async Task TheControlsAreInFrontOfAPoppedInPopupWindowOverThem()
    {
        await OpenAsync();

        var (x, y) = await MiddleAsync(Toggle);

        // Its top-left corner, with its resize handle, on the toggle, in front of other popups.
        await Page.EvaluateAsync($$"""
            ([x, y]) => {
                const popupWindow = ({{FilterWindow}})();
                const rect = popupWindow.getBoundingClientRect();
                popupWindow.style.left = (parseFloat(getComputedStyle(popupWindow).left) + x - rect.left - 2) + "px";
                popupWindow.style.top = (parseFloat(getComputedStyle(popupWindow).top) + y - rect.top - 2) + "px";
                Ren.PopupWindowOrder.bringToFront(popupWindow);
            }
            """, new[] { (double)x, (double)y });

        // Below the controls, the window is in front of what's under it.
        Expect(await Page.EvaluateAsync<bool>($$"""
            ([x, y]) => ({{FilterWindow}})().contains(document.elementFromPoint(x + 10, y + 100))
            """, new[] { (double)x, (double)y })).ToBe(true);
        Expect(await ToggleIsInFrontAsync()).ToBe(true);
    }

    [TestMethod("the report's controls are in front of a popped-in popup window dragged over them, and once it is dropped")]
    public async Task TheControlsAreInFrontOfAPoppedInPopupWindowDraggedOverThem()
    {
        await OpenAsync();

        var handle = await Page.EvaluateAsync<float[]>($$"""
            () => {
                const rect = ({{FilterWindow}})()
                    .querySelector(".ren-report-popup-window__title-bar-drag-handle").getBoundingClientRect();
                return [rect.left + 10, rect.top + rect.height / 2];
            }
            """);
        var (x, y) = await MiddleAsync(Toggle);

        await Page.Mouse.MoveAsync(handle[0], handle[1]);
        await Page.Mouse.DownAsync();
        await Page.Mouse.MoveAsync(x, y, new() { Steps = 10 });

        await Expect(Page.Locator(".ren-popup-window-drag-cover")).ToHaveCountAsync(1);

        // The drag cover is over everything, so they are compared by z-index.
        Expect(await Page.EvaluateAsync<bool>($$"""
            () => +getComputedStyle(document.querySelector(".ren-report-header-module")).zIndex >
                +getComputedStyle(({{FilterWindow}})()).zIndex
            """)).ToBe(true);

        await Page.Mouse.UpAsync();

        await Expect(Page.Locator(".ren-popup-window-drag-cover")).ToHaveCountAsync(0);
        await Expect(Page.Locator(".ren-report-popup-window--popped-in")).ToHaveCountAsync(1);
        Expect(await ToggleIsInFrontAsync()).ToBe(true);
    }

    [TestMethod("a floating popup window is in front of the report's controls")]
    public async Task AFloatingPopupWindowIsInFrontOfTheControls()
    {
        await OpenAsync();

        var (x, y) = await MiddleAsync(Toggle);

        await Page.EvaluateAsync("""
            ([x, y]) => Ren.PopupWindow("floating-test-popup", () => {}, "Floating",
                { leftPos: x - 100, topPos: y - 5, width: 200, height: 200 })
            """, new[] { (double)x, (double)y });

        await Poll(ToggleIsInFrontAsync).ToBe(false);
    }

    [TestMethod("a full screen popup window, as focus mode uses, is in front of the report's controls")]
    public async Task AFullScreenPopupWindowIsInFrontOfTheControls()
    {
        await OpenAsync();

        await Page.EvaluateAsync("""
            () => Ren.PopupWindow("full-screen-test-popup", () => {}, "Full screen", { isFullScreen: true })
            """);

        await Poll(ToggleIsInFrontAsync).ToBe(false);
    }

    [TestMethod("a maximised popup window starts below the report's controls, so its buttons can be clicked")]
    public async Task AMaximisedPopupWindowStartsBelowTheControls()
    {
        await OpenAsync();

        // Popped out, as only a floating window has the button to maximise it.
        await Page.EvaluateAsync("""
            () => Ren.VisualisationCollection.getVisualisations()
                .find(v => v.visualisationTypeName === "FilterModule").popup.revertPopIn()
            """);
        await Expect(Page.Locator(".ren-report-popup-window--popped-in")).ToHaveCountAsync(0);

        await Page.Locator(".ren-report-popup-window__maximise-button").ClickAsync();

        await Expect(Page.Locator(".ren-report-popup-window--maximised")).ToHaveCountAsync(1);

        var controls = (await Page.Locator(".ren-report-header-module").BoundingBoxAsync())!;
        var titleBar = (await Page.Locator(".ren-report-popup-window--maximised .ren-report-popup-window__title-bar").BoundingBoxAsync())!;

        Expect(titleBar.Y).ToBeGreaterThan(controls.Y + controls.Height - 1);

        // Restored by its button, which is clicked where it's seen.
        await Page.Locator(".ren-report-popup-window--maximised .ren-report-popup-window__maximise-button").ClickAsync();

        await Expect(Page.Locator(".ren-report-popup-window--maximised")).ToHaveCountAsync(0);
    }

    [TestMethod("the download button's menu is in front of the report's controls")]
    public async Task TheDownloadMenuIsInFrontOfTheControls()
    {
        await OpenAsync();

        Expect(await Page.EvaluateAsync<bool>("""
            () => {
                const menu = document.createElement("div");
                menu.className = "ren-context-menu";
                document.body.appendChild(menu);
                const inFront = +getComputedStyle(menu).zIndex >
                    +getComputedStyle(document.querySelector(".ren-report-header-module")).zIndex;
                menu.remove();
                return inFront;
            }
            """)).ToBe(true);
    }
}
