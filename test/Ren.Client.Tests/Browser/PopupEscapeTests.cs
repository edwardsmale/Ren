using Microsoft.Playwright;

namespace Ren.Client.Tests.Browser;

// These tests cover Escape closing the popup opened last, unless something else uses the key press.
[TestClass]
public class PopupEscapeTests : BrowserTest
{
    // Opens a popup with a line of text in it, well apart from the others.
    private Task OpenPopupAsync(string name, int index, string options = "{}") => Page.EvaluateAsync("""
        ([name, index, options]) => {
            window.testPopups ??= {};
            window.testPopups[name] = window.Ren.PopupWindow(
                "test-popup-" + name,
                (container) => {
                    const content = document.createElement("div");
                    content.className = "ren-test-content";
                    content.textContent = name;
                    container.appendChild(content);
                },
                name,
                Object.assign(
                    { leftPos: 50 + index * 260, topPos: 200, width: 200, height: 120 },
                    JSON.parse(options)
                )
            );
        }
        """, new object[] { name, index, options });

    private Task ExpectOpenAsync(string name, bool isOpen) =>
        Expect(Page.Locator(".test-popup-" + name)).ToHaveCountAsync(isOpen ? 1 : 0);

    private Task ClickAsync(string name) =>
        Page.Locator(".test-popup-" + name + " .ren-test-content").ClickAsync();

    private Task PressEscapeAsync() => Page.Keyboard.PressAsync("Escape");

    [TestMethod("Escape closes the popup opened last, then the one before it")]
    public async Task ClosesThePopupOpenedLast()
    {
        await Ren.OpenAsync("popup-host.html");
        await OpenPopupAsync("first", 0);
        await OpenPopupAsync("second", 1);

        // Bringing the first to the front doesn't make it the last opened.
        await ClickAsync("first");
        await PressEscapeAsync();

        await ExpectOpenAsync("second", false);
        await ExpectOpenAsync("first", true);

        await PressEscapeAsync();
        await ExpectOpenAsync("first", false);

        // With none open, it does nothing.
        await PressEscapeAsync();
    }

    [TestMethod("Escape leaves a popped-in popup, and one with no way to close it")]
    public async Task LeavesPoppedInAndUnclosablePopups()
    {
        await Ren.OpenAsync("popup-host.html");
        await OpenPopupAsync("first", 0);
        await OpenPopupAsync("poppedin", 1);
        await OpenPopupAsync("fixed", 2, """{ "showTitleBarButtons": false }""");
        await Page.EvaluateAsync("() => window.testPopups.poppedin.popIn()");

        await ClickAsync("first");
        await PressEscapeAsync();
        await ExpectOpenAsync("first", false);

        await PressEscapeAsync();
        await ExpectOpenAsync("poppedin", true);
        await ExpectOpenAsync("fixed", true);
    }

    [TestMethod("a popup reused is the one opened last")]
    public async Task AReusedPopupIsTheOneOpenedLast()
    {
        await Ren.OpenAsync("popup-host.html");
        await OpenPopupAsync("first", 0, """{ "popupReuseId": "test" }""");
        await OpenPopupAsync("second", 1);
        await OpenPopupAsync("first", 0, """{ "popupReuseId": "test" }""");

        await ClickAsync("second");
        await PressEscapeAsync();

        await ExpectOpenAsync("first", false);
        await ExpectOpenAsync("second", true);
    }

    [TestMethod("Escape closes an open context menu before a popup")]
    public async Task ClosesAnOpenMenuFirst()
    {
        await Ren.OpenAsync("popup-host.html");
        await OpenPopupAsync("first", 0);
        await ClickAsync("first");
        await Page.EvaluateAsync("""
            () => window.Ren.ContextMenuRenderer.open(
                [{ text: "Test item", action: () => { } }],
                { x: 400, y: 400 }
            )
            """);
        await Expect(Page.Locator(".ren-context-menu")).ToHaveCountAsync(1);

        await PressEscapeAsync();
        await Expect(Page.Locator(".ren-context-menu")).ToHaveCountAsync(0);
        await ExpectOpenAsync("first", true);

        await PressEscapeAsync();
        await ExpectOpenAsync("first", false);
    }

    [TestMethod("Escape used by something else, or held down, closes no popup")]
    public async Task LeavesPopupsWhenTheKeyPressIsUsed()
    {
        await Ren.OpenAsync("popup-host.html");
        await OpenPopupAsync("first", 0);
        await Page.EvaluateAsync("""
            () => {
                const content = document.querySelector(".test-popup-first .ren-test-content");
                const press = (options) => content.dispatchEvent(new KeyboardEvent("keydown",
                    { key: "Escape", bubbles: true, cancelable: true, ...options }));

                press({ repeat: true });
                content.addEventListener("keydown", (e) => e.preventDefault(), { once: true });
                press({});
            }
            """);

        await ExpectOpenAsync("first", true);

        await ClickAsync("first");
        await PressEscapeAsync();
        await ExpectOpenAsync("first", false);
    }

    private ILocator ChartPopups => Page.Locator(".ren-visualisation-popup");

    // Presses Escape once more than there are chart popups, with one of them last clicked.
    private async Task PressEscapeOnChartPopupsAsync()
    {
        var popup = (await ChartPopups.First.BoundingBoxAsync())!;

        // On the title bar, clear of the handle at the window's edge.
        await Page.Mouse.ClickAsync(popup.X + 40, popup.Y + 12);

        for (var i = 0; i < 3; i++) await PressEscapeAsync();
    }

    [TestMethod("by default, Escape closes visualisations' popups")]
    public async Task DisableCloseOnEscape_NotSet_ThePopupsClose()
    {
        await Ren.OpenAsync("popup-selection.html");
        await Expect(ChartPopups).ToHaveCountAsync(2);

        await PressEscapeOnChartPopupsAsync();

        await Expect(ChartPopups).ToHaveCountAsync(0);
    }

    [TestMethod("Escape leaves the popup of a visualisation with disableCloseOnEscape")]
    public async Task DisableCloseOnEscape_SetOnTheVisualisation_LeavesItsPopup()
    {
        await Ren.OpenAsync("popup-selection.html");
        await Expect(ChartPopups).ToHaveCountAsync(2);
        await Page.EvaluateAsync("""
            () => window.Ren.VisualisationCollection.getVisualisations()
                .find(v => v.popupTitle === "Chart 2").disableCloseOnEscape = true
            """);

        await PressEscapeOnChartPopupsAsync();

        await Expect(ChartPopups).ToHaveCountAsync(1);
        await Expect(ChartPopups).ToContainTextAsync("Chart 2");
    }

    [TestMethod("Escape leaves the popups of a type whose defaultOptions set disableCloseOnEscape")]
    public async Task DisableCloseOnEscape_SetByTheType_LeavesItsPopups()
    {
        // Before the page's settings are applied.
        await Page.AddInitScriptAsync("""
            document.addEventListener("DOMContentLoaded", () => {
                window.Ren.VisualisationTypes.getByTypeName("Chart")
                    .defaultOptions.disableCloseOnEscape = true;
            });
            """);
        await Ren.OpenAsync("popup-selection.html");
        await Expect(ChartPopups).ToHaveCountAsync(2);

        await PressEscapeOnChartPopupsAsync();

        await Expect(ChartPopups).ToHaveCountAsync(2);
    }

    [TestMethod("Escape clears a selection of popups before closing one")]
    public async Task ClearsASelectionFirst()
    {
        await Ren.OpenAsync("popup-selection.html");
        await Expect(Page.Locator(".ren-visualisation-popup")).ToHaveCountAsync(2);
        await Poll(() => Page.EvaluateAsync<bool>("""
            () => window.Ren.VisualisationCollection.getVisualisations()
                .every(v => v.popup?.getWidth() === 300)
            """)).ToBe(true);

        await DragMouseAsync(50, 450, 550, -200);
        await Expect(Page.Locator(".ren-report-popup-window--selected")).ToHaveCountAsync(2);

        await PressEscapeAsync();
        await Expect(Page.Locator(".ren-report-popup-window--selected")).ToHaveCountAsync(0);
        await Expect(Page.Locator(".ren-visualisation-popup")).ToHaveCountAsync(2);
    }
}
