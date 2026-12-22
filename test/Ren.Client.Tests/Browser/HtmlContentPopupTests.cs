using System.Text.Json.Nodes;
using Microsoft.Playwright;

namespace Ren.Client.Tests.Browser;

// These tests cover the size of HTML content in a popup restored from saved report settings.
[TestClass]
public class HtmlContentPopupTests : BrowserTest
{
    private const string Fixture = "relative-position-drag.html";

    private const string Popup = ".ren-report-popup-window:has(.ren-html-content)";

    private async Task OpenPopupAsync(bool isPoppedIn = false)
    {
        var settings = JsonNode.Parse("""
            {
                "visualisations": [
                    {
                        "visualisationTypeName": "HtmlContent",
                        "contentHtml": "<div id='tall' style='height: 400px'>Notes</div>",
                        "isPopup": true,
                        "resizeToFitContentOnLoad": false,
                        "popupLeft": 300,
                        "popupTop": 100,
                        "popupWidth": 240,
                        "popupHeight": 150
                    }
                ]
            }
            """)!;

        settings["visualisations"]![0]!["popupIsPoppedIn"] = isPoppedIn;

        await Ren.OpenWithSettingsAsync(Fixture, settings);

        await Expect(Page.Locator(Popup)).ToBeVisibleAsync();
    }

    private sealed record Size(double Width, double Height);

    // The size of the part of the HTML that can be seen, clipped by whatever is around it.
    private Task<Size> VisibleSizeAsync() => Page.Locator("#tall").EvaluateAsAsync<Size>("""
        element => {
            let { left, top, right, bottom } = element.getBoundingClientRect();
            for (let parent = element.parentElement; parent !== document.body; parent = parent.parentElement) {
                if (getComputedStyle(parent).overflowY === "visible") continue;
                const rect = parent.getBoundingClientRect();
                left = Math.max(left, rect.left);
                top = Math.max(top, rect.top);
                right = Math.min(right, rect.right);
                bottom = Math.min(bottom, rect.bottom);
            }
            return { width: right - left, height: bottom - top };
        }
        """);

    private async Task EnableEditModeAsync()
    {
        await Page.EvaluateAsync("() => window.Ren.ReportHeaderModule.initialise('body')");
        await Page.Locator(".ren-report-header-module").WaitForAsync(new() { State = WaitForSelectorState.Attached });
        await Page.EvaluateAsync("() => window.Ren.ReportEditModeModule.initialise()");

        await Page.Locator(".js-ren-report-edit-mode-module").ClickAsync();
        await Poll(() => Page.EvaluateAsync<bool>("() => window.Ren.ReportEditModeModule.getIsEditMode()")).ToBe(true);
    }

    private async Task DragCornerAsync(float right, float down)
    {
        var handle = (await Page.Locator(Popup + " .ren-report-popup-window__resize-handle--bottom-right").BoundingBoxAsync())!;
        var x = handle.X + handle.Width / 2;
        var y = handle.Y + handle.Height / 2;

        await Page.Mouse.MoveAsync(x, y);
        await Page.Mouse.DownAsync();
        await Page.Mouse.MoveAsync(x + right, y + down, new() { Steps = 5 });
        await Page.Mouse.UpAsync();
    }

    [TestMethod("enlarging a restored popup shows more of its HTML")]
    public async Task EnlargingARestoredPopupShowsMoreOfItsHtml()
    {
        await OpenPopupAsync();

        var before = await VisibleSizeAsync();

        await DragCornerAsync(100, 150);

        var after = await VisibleSizeAsync();

        Expect(Math.Abs(after.Width - before.Width - 100) < 5).ToBe(true);
        Expect(Math.Abs(after.Height - before.Height - 150) < 5).ToBe(true);
    }

    [TestMethod("shortening a restored popup clips its HTML to the popup")]
    [DataRow(false)]
    [DataRow(true)]
    public async Task ShorteningARestoredPopupClipsItsHtml(bool isPoppedIn)
    {
        await OpenPopupAsync(isPoppedIn);

        // A popped-in popup can only be resized in edit mode.
        if (isPoppedIn) await EnableEditModeAsync();

        var before = await VisibleSizeAsync();

        await DragCornerAsync(0, -60);

        var after = await VisibleSizeAsync();
        var popupHeight = (await Page.Locator(Popup).BoundingBoxAsync())!.Height;

        Expect(Math.Abs(before.Height - after.Height - 60) < 5).ToBe(true);
        Expect(after.Height <= popupHeight).ToBe(true);
    }

    [TestMethod("HTML taller than its restored popup can be scrolled to its end")]
    public async Task HtmlTallerThanItsPopupCanBeScrolled()
    {
        await OpenPopupAsync();

        await Page.Locator(Popup + " .ren-html-content").HoverAsync();
        await Page.Mouse.WheelAsync(0, 1000);

        await Poll(() => Page.EvaluateAsync<bool>("""
            (popup) => document.querySelector("#tall").getBoundingClientRect().bottom <=
                document.querySelector(popup).getBoundingClientRect().bottom + 1
            """, Popup)).ToBe(true);
    }
}
