using Microsoft.Playwright;

namespace Ren.Client.Tests.Browser;

// These tests cover the settings turned on and off from the Window item of a popup's menu.
[TestClass]
public class PopupWindowMenuTests : BrowserTest
{
    private const string Fixture = "popup-selection.html";

    private const string Popup = ".ren-report-popup-window";

    // Opens the Window submenu of Chart 1's popup, giving the item with the text.
    private async Task<ILocator> OpenWindowMenuAsync(string text)
    {
        await Page.Locator(Popup + "__title-bar-drag-handle").First.ClickAsync(new() { Button = MouseButton.Right });
        await Page.Locator("#visualisation-window").HoverAsync();

        return Page.Locator(".ren-context-menu__item").GetByText(text, new() { Exact = true })
            .Locator("xpath=ancestor-or-self::*[contains(concat(' ', @class, ' '), ' ren-context-menu__item ')][1]");
    }

    private async Task<bool> IsSavedAsync(string setting) =>
        await Page.EvaluateAsync<bool>("""
            (setting) => window.Ren.ReportSerializer.getReportSettingsObject(false).visualisations
                .find(visualisation => visualisation.popupTitle === "Chart 1")[setting] === true
            """, setting);

    [TestMethod("a setting on a popup's Window menu is turned on and off, ticked while on, and saved")]
    [DataRow("Scale content to fit", "scalePopupContentToFit", Popup + "__content-container--scaled")]
    [DataRow("Maintain aspect ratio", "maintainAspectRatio", null)]
    [DataRow("Move from anywhere", "moveFromAnywhere", Popup + "--move-from-anywhere")]
    public async Task ASettingIsTurnedOnAndOff(string text, string setting, string? shownWhileOn)
    {
        await Ren.OpenAsync(Fixture);
        await Expect(Page.Locator(Popup)).ToHaveCountAsync(2);

        foreach (var isOn in new[] { true, false })
        {
            var item = await OpenWindowMenuAsync(text);

            await Expect(item).ToHaveClassAsync(new System.Text.RegularExpressions.Regex(
                isOn ? "^(?!.*ren-is-checked)" : "ren-is-checked"));
            await item.ClickAsync();

            await Poll(() => IsSavedAsync(setting)).ToBe(isOn);

            if (shownWhileOn != null) await Expect(Page.Locator(shownWhileOn)).ToHaveCountAsync(isOn ? 1 : 0);
        }
    }
}
