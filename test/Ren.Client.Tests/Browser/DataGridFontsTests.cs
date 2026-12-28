using Microsoft.Playwright;

namespace Ren.Client.Tests.Browser;

// The fonts of a grid's column headings and cells, from the windows its Layout menu and
// settings window open, its markup and the report settings.
[TestClass]
public class DataGridFontsTests : BrowserTest
{
    private const string Fixture = "ported/SortCalcFunctionTest01.html";

    // Grouped by Id, then by Id and Name, with every font setting set in the markup.
    private const string NestedFixture = "fonts-nested-groups.html";

    private async Task<string> StyleAsync(string heading, int row, string property) =>
        await Page.Locator(await Ren.Report.CellSelectorAsync(heading, row)).First
            .EvaluateAsync<string>("(element, property) => getComputedStyle(element)[property]", property);

    private async Task<string> FontAsync(int row, string heading = "Name") =>
        (await StyleAsync(heading, row, "fontFamily")).Split(',')[0].Trim('"') + " " +
        await StyleAsync(heading, row, "fontSize") + " " +
        await StyleAsync(heading, row, "fontWeight");

    private Task ExpectFontAsync(int row, string expected) => Poll(() => FontAsync(row)).ToBe(expected);

    private ILocator Popup => Page.Locator(".ren-font-popup");

    private Task OpenPopupAsync(string target) =>
        Ren.Report.ChooseFromCellMenuAsync("Name", 3, "#layout-menu", $"#layout-{target}-font");

    private async Task ClosePopupAsync()
    {
        await Page.Locator(".qa-ren-font-popup-ok").ClickAsync();
        await Expect(Popup).ToHaveCountAsync(0);
    }

    // The button of a row of the font window, which shows its value.
    private ILocator Row(string target, string property) =>
        Popup.Locator($"[data-key$='layout-{target}-font-{property}']");

    private async Task ChooseAsync(string target, string property, string value)
    {
        await Row(target, property).ClickAsync();
        await Page.Locator($"#layout-{target}-font-{property}-{value}").ClickAsync();
    }

    private Task ExpectRowAsync(string property, string expected) =>
        Expect(Row("cell", property).Locator(".ren-menu-settings-form__menu-value")).ToHaveTextAsync(expected);

    private Task SetAsync(string settings) => Page.EvaluateAsync(
        $$"""
        () => window.Ren.DataGridRowColours.setSettings(
            window.Ren.VisualisationCollection.getVisualisations()
                .find(visualisation => visualisation.visualisationTypeName === "GridSet"),
            {{settings}})
        """);

    // Whether all the text of the heading or cell shows, across and down.
    private async Task<bool> FitsAsync(string heading, int row) =>
        await Page.Locator(await Ren.Report.CellSelectorAsync(heading, row)).First.EvaluateAsync<bool>(
            """
            cell => {
                const range = document.createRange();
                range.selectNodeContents(cell);
                const text = range.getBoundingClientRect();
                const box = cell.getBoundingClientRect();
                return text.height > 0 && text.top >= box.top && text.bottom <= box.bottom &&
                    cell.scrollWidth <= cell.clientWidth;
            }
            """);

    [TestMethod("the Layout menu sets the headings' and cells' fonts separately, which is saved")]
    public async Task LayoutMenuSetsTheFonts()
    {
        await Ren.OpenAsync(Fixture);
        var heading = await FontAsync(1);
        var cell = await FontAsync(3);

        await OpenPopupAsync("cell");
        await ChooseAsync("cell", "family", "georgia");
        await ChooseAsync("cell", "size", "18px");
        await ChooseAsync("cell", "weight", "bold");
        await ExpectFontAsync(3, "Georgia 18px 700");
        await ExpectFontAsync(1, heading);

        await ClosePopupAsync();
        await OpenPopupAsync("heading");
        await ChooseAsync("heading", "family", "courier-new");
        await ChooseAsync("heading", "size", "20px");
        await ChooseAsync("heading", "weight", "normal");
        await ExpectFontAsync(1, "Courier New 20px 400");
        await ExpectFontAsync(3, "Georgia 18px 700");

        await Ren.OpenWithSettingsAsync(Fixture, await Ren.SavedSettingsAsync());
        await ExpectFontAsync(1, "Courier New 20px 400");
        await ExpectFontAsync(3, "Georgia 18px 700");

        await OpenPopupAsync("heading");
        await ChooseAsync("heading", "family", "default");
        await ChooseAsync("heading", "size", "default");
        await ChooseAsync("heading", "weight", "default");
        await ClosePopupAsync();
        await OpenPopupAsync("cell");
        await ExpectRowAsync("family", "Georgia");
        await Page.Locator(".qa-ren-font-popup-reset").ClickAsync();
        await ExpectRowAsync("family", "Default");

        await ExpectFontAsync(1, heading);
        await ExpectFontAsync(3, cell);
    }

    [TestMethod("the rows and columns are made to fit the text, unless the rows' height is set")]
    public async Task RowsAndColumnsFitTheText()
    {
        await Ren.OpenAsync(Fixture);

        // The widest name.
        await SetAsync("{ cellFontStyle: 'font: 30pt Verdana', headingFontStyle: 'font-size: 30px' }");
        await ExpectFontAsync(7, "Verdana 40px 400");
        await Poll(() => FitsAsync("Name", 7)).ToBe(true);
        await Poll(() => FitsAsync("Name", 1)).ToBe(true);

        var tall = await Page.Locator(await Ren.Report.CellSelectorAsync("Name", 7)).First.BoundingBoxAsync();
        await SetAsync("{ rowHeight: 30 }");
        await Poll(async () => (await Page.Locator(await Ren.Report.CellSelectorAsync("Name", 7)).First
            .BoundingBoxAsync())!.Height < tall!.Height).ToBe(true);
    }

    [TestMethod("fonts from the markup leave the grouping's own and the totals row's as they are")]
    public async Task GroupingFontsTakePrecedence()
    {
        await Ren.OpenAsync(NestedFixture);
        await ExpectFontAsync(1, "Georgia 20px 400");
        await ExpectFontAsync(2, "Verdana 16px 600");
        Expect(await StyleAsync("Name", 1, "fontStyle")).ToBe("italic");

        // Only the font properties and the colour are used.
        Expect(await StyleAsync("Name", 2, "backgroundColor")).Not.ToBe("rgb(255, 255, 0)");

        await Ren.Report.ExpandCollapseGroupAsync(2);
        await ExpectFontAsync(3, "Verdana 16px 600");
        await Ren.Report.ExpandCollapseGroupAsync(3);

        // A data row inside both groups.
        await ExpectFontAsync(4, "Calibri 16px 600");

        var totals = await Page.EvaluateAsync<string>(
            """
            () => {
                const cells = Array.from(document.querySelectorAll(".ren-data-grid__cell:not(.ren-h)"))
                    .filter(cell => cell.offsetWidth);
                const last = cells.reduce((a, b) =>
                    b.getBoundingClientRect().bottom > a.getBoundingClientRect().bottom ? b : a);
                return getComputedStyle(last).fontWeight;
            }
            """);

        Expect(totals).ToBe("700");
    }

    [TestMethod("what isn't valid CSS, or would end the style rule, is ignored")]
    public async Task InvalidCssIsIgnored()
    {
        await Ren.OpenAsync(Fixture);
        var original = await FontAsync(3);

        await SetAsync("{ cellFontStyle: 'font-family: \\\"a}b\\\"; font-weight: heavy; font-size: big; x' }");
        await Page.WaitForTimeoutAsync(100);
        await ExpectFontAsync(3, original);
    }

    [TestMethod("the settings window has a Set font button for each, and its Reset puts them back")]
    public async Task SettingsWindowOpensTheFontWindow()
    {
        await Ren.OpenAsync(Fixture);
        var original = await FontAsync(3);
        await Page.Locator(".qa-ren-data-grid-settings").ClickAsync();

        var window = Page.Locator(".ren-menu-settings-window");
        var button = window.Locator(".ren-menu-settings-form__button:visible:text-is('Set font')");

        await window.Locator(".ren-menu-settings-form__subtab:text-is('Headings')").ClickAsync();
        await Expect(button).ToHaveCountAsync(1);
        await window.Locator(".ren-menu-settings-form__subtab:text-is('Rows')").ClickAsync();
        await button.ClickAsync();
        await ExpectRowAsync("family", "Default");

        await ChooseAsync("cell", "family", "segoe-ui");
        await ChooseAsync("cell", "weight", "600");
        await ChooseAsync("cell", "size", "custom");
        await Page.Locator(".js-ren-number-editor-popup-input").FillAsync("17");
        await ExpectFontAsync(3, "Segoe UI 17px 600");
        await ExpectRowAsync("family", "Segoe UI");
        await ExpectRowAsync("weight", "Semi-bold");
        await ExpectRowAsync("size", "Custom (17px)");

        await window.Locator(".ren-menu-settings-window__reset").ClickAsync();
        await ExpectFontAsync(3, original);
        await ExpectRowAsync("family", "Default");
    }

    // The font of the widest name, its column's width and the row's height.
    private async Task<string> LayoutAsync() =>
        await FontAsync(7) + " " + await StyleAsync("Name", 7, "width") + " " + await StyleAsync("Name", 7, "height");

    [TestMethod("hovering an option shows it, and leaving the menu or pressing Escape puts the font back")]
    public async Task HoveringPreviews()
    {
        await Ren.OpenAsync(Fixture);
        await OpenPopupAsync("cell");
        var original = await LayoutAsync();
        var saved = await Ren.SavedSettingsAsync();

        async Task OpenSizesAsync()
        {
            await Row("cell", "size").ClickAsync();
            await Page.Locator("#layout-cell-font-size-24px").HoverAsync();
            await ExpectFontAsync(7, "Arial 24px 400");
            await Poll(() => FitsAsync("Name", 7)).ToBe(true);
        }

        await OpenSizesAsync();
        await Page.Locator("#layout-cell-font-size-20px").HoverAsync();
        await ExpectFontAsync(7, "Arial 20px 400");
        await ExpectRowAsync("size", "Default");

        // Off the menu, which stays open.
        await Page.Mouse.MoveAsync(1200, 700);
        await Poll(LayoutAsync).ToBe(original);
        await Expect(Page.Locator("#layout-cell-font-size-24px")).ToBeVisibleAsync();

        // Escape closes the menu but not the window.
        await OpenSizesAsync();
        await Page.Keyboard.PressAsync("Escape");
        await Expect(Page.Locator(".ren-context-menu")).ToHaveCountAsync(0);
        await Expect(Popup).ToBeVisibleAsync();
        await Poll(LayoutAsync).ToBe(original);

        // Clicking elsewhere closes it too.
        await OpenSizesAsync();
        await Page.Mouse.ClickAsync(1200, 700);
        await Poll(LayoutAsync).ToBe(original);
        Expect(await Ren.SavedSettingsAsync()).ToBe(saved);

        // The one clicked is kept.
        await OpenSizesAsync();
        await Page.Locator("#layout-cell-font-size-24px").ClickAsync();
        await Page.Mouse.MoveAsync(1200, 700);
        await Page.WaitForTimeoutAsync(300);
        await ExpectFontAsync(7, "Arial 24px 400");
        Expect(await FitsAsync("Name", 7)).ToBe(true);
    }

    [TestMethod("the font window reads the CSS set, and changes only what is chosen in it")]
    public async Task WindowReadsTheCss()
    {
        await Ren.OpenAsync(Fixture);
        await SetAsync("{ cellFontStyle: 'font-style: italic; font-weight: 700; font-size: 1.5rem; font-family: Segoe UI' }");

        await OpenPopupAsync("cell");
        await ExpectRowAsync("family", "Segoe UI");
        await ExpectRowAsync("size", "Custom (1.5rem)");
        await ExpectRowAsync("weight", "Bold");

        await ChooseAsync("cell", "size", "14px");
        await ExpectFontAsync(3, "Segoe UI 14px 700");
        Expect(await Page.EvaluateAsync<string>(
            "() => window.Ren.VisualisationCollection.getVisualisations()" +
            ".find(visualisation => visualisation.visualisationTypeName === 'GridSet').cellFontStyle"))
            .ToBe("font-style: italic; font-weight: 700; font-size: 14px; font-family: \"Segoe UI\"");
    }

    [TestMethod("light and semi-bold are only offered for a font that has them")]
    public async Task WeightsTheFontHas()
    {
        await Ren.OpenAsync(Fixture);
        await OpenPopupAsync("cell");

        async Task ExpectWeightsAsync(params string[] expected)
        {
            await Row("cell", "weight").ClickAsync();
            await Expect(Page.Locator("[id^='layout-cell-font-weight-']")).ToHaveTextAsync(expected);
            await Page.Keyboard.PressAsync("Escape");
        }

        // Arial.
        await ExpectWeightsAsync("Default", "Normal", "Bold");

        await ChooseAsync("cell", "family", "segoe-ui");
        await ExpectWeightsAsync("Default", "Light", "Normal", "Semi-bold", "Bold");

        // One already set is still shown.
        await ChooseAsync("cell", "weight", "600");
        await ChooseAsync("cell", "family", "arial");
        await ExpectWeightsAsync("Default", "Normal", "Semi-bold", "Bold");
    }

    [TestMethod("a font that looks like the default leaves the columns as wide as they were")]
    public async Task SameFontKeepsTheWidths()
    {
        await Ren.OpenAsync("ported/CellSelectionTest01.html");
        await OpenPopupAsync("cell");
        Task<string> WidthsAsync() => Page.EvaluateAsync<string>(
            """
            () => Array.from(document.querySelectorAll(".ren-data-grid__cell.ren-h.ren-r-0"))
                .filter(cell => cell.offsetWidth).map(cell => cell.offsetWidth).join(" ")
            """);
        var original = await WidthsAsync();

        foreach (var (property, value) in new[] { ("weight", "normal"), ("size", "12px"), ("family", "arial") })
        {
            await Row("cell", property).ClickAsync();
            await Page.Locator($"#layout-cell-font-{property}-{value}").HoverAsync();

            // Long enough for a width to have changed.
            await Page.WaitForTimeoutAsync(300);
            Expect(await WidthsAsync()).ToBe(original);
            await Page.Keyboard.PressAsync("Escape");
        }

        // Set rather than hovered, and with the text no narrower in bold.
        await ChooseAsync("cell", "weight", "normal");
        await Page.WaitForTimeoutAsync(300);
        Expect(await WidthsAsync()).ToBe(original);

        await ChooseAsync("cell", "weight", "bold");
        await ExpectFontAsync(3, "Arial 12px 700");
        await Page.WaitForTimeoutAsync(300);
        var bold = await WidthsAsync();
        Assert.IsTrue(
            bold.Split(' ').Zip(original.Split(' '), (after, before) => int.Parse(after) >= int.Parse(before)).All(isAsWide => isAsWide),
            $"{bold} against {original}");
    }

    // They have a normal weight by default, unlike other headings.
    [TestMethod("simple column headings: a normal or bold weight leaves the columns as wide as they were")]
    public async Task SimpleHeadingsKeepTheWidths()
    {
        await Ren.OpenAsync("simple-column-headings.html");
        await OpenPopupAsync("heading");
        async Task<string> WidthsAsync() => await StyleAsync("Id", 1, "width") + " " + await StyleAsync("Name", 1, "width");
        var original = await WidthsAsync();

        foreach (var (weight, expected) in new[] { ("normal", "400"), ("bold", "700") })
        {
            await Row("heading", "weight").ClickAsync();
            await Page.Locator("#layout-heading-font-weight-" + weight).HoverAsync();
            await Poll(() => StyleAsync("Name", 1, "fontWeight")).ToBe(expected);
            await Page.WaitForTimeoutAsync(300);
            Expect(await WidthsAsync()).ToBe(original);
            await Page.Keyboard.PressAsync("Escape");
        }
    }

    private ILocator Colour => Page.Locator("input.qa-ren-font-popup-colour");

    private Task ExpectColourAsync(int row, string expected) =>
        Poll(() => StyleAsync("Name", row, "color")).ToBe(expected);

    [TestMethod("the font windows set the headings' and cells' text colours separately, which is saved")]
    public async Task WindowsSetTheColours()
    {
        await Ren.OpenAsync(Fixture);
        var heading = await StyleAsync("Name", 1, "color");
        var cell = await StyleAsync("Name", 2, "color");
        var width = await StyleAsync("Name", 3, "width");

        await OpenPopupAsync("cell");
        await Expect(Colour).ToHaveValueAsync("");
        await Colour.FillAsync("#c00000");
        await ExpectColourAsync(3, "rgb(192, 0, 0)");
        await ExpectColourAsync(1, heading);

        // The cell the menu was opened on is selected, and the others aren't.
        await ExpectColourAsync(2, "rgb(192, 0, 0)");

        // The font's other settings are kept, and the columns stay as they were.
        Expect(await StyleAsync("Name", 3, "width")).ToBe(width);
        await ChooseAsync("cell", "weight", "bold");
        await ExpectFontAsync(3, "Arial 12px 700");
        await ExpectColourAsync(3, "rgb(192, 0, 0)");
        await Expect(Colour).ToHaveValueAsync("#c00000");
        await ClosePopupAsync();

        await OpenPopupAsync("heading");
        await Colour.FillAsync("#00800080");
        await ExpectColourAsync(1, "rgba(0, 128, 0, 0.5)");
        await ExpectColourAsync(3, "rgb(192, 0, 0)");

        await Ren.OpenWithSettingsAsync(Fixture, await Ren.SavedSettingsAsync());
        await ExpectColourAsync(1, "rgba(0, 128, 0, 0.5)");
        await ExpectColourAsync(3, "rgb(192, 0, 0)");

        await OpenPopupAsync("heading");
        await Expect(Colour).ToHaveValueAsync("#00800080");
        await Page.Locator(".qa-ren-font-popup-colour-clear").ClickAsync();
        await ExpectColourAsync(1, heading);
        await ClosePopupAsync();

        await OpenPopupAsync("cell");
        await Page.Locator(".qa-ren-font-popup-reset").ClickAsync();
        await ExpectColourAsync(2, cell);
        await Expect(Colour).ToHaveValueAsync("");
    }

    [TestMethod("a colour picked for the cells' text shows at once, and the picker closes with the window")]
    public async Task ColourIsPicked()
    {
        await Ren.OpenAsync(Fixture);
        var cell = await StyleAsync("Name", 3, "color");

        await OpenPopupAsync("cell");
        await Page.Locator(".qa-ren-font-popup-colour-swatch").ClickAsync();
        await Expect(Page.Locator(".ren-colour-picker-window")).ToHaveCountAsync(1);
        await Page.Locator(".ren-colour-picker-window [title^='#']").Nth(5).ClickAsync();
        await Poll(() => StyleAsync("Name", 3, "color")).Not.ToBe(cell);

        // By its title bar's button, as the picker is over the others.
        await Popup.Locator("xpath=ancestor-or-self::*[contains(@class, 'ren-report-popup-window')][1]")
            .Locator(".ren-report-popup-window__close-button").First.ClickAsync();
        await Expect(Popup).ToHaveCountAsync(0);
        await Expect(Page.Locator(".ren-colour-picker-window")).ToHaveCountAsync(0);
    }

    [TestMethod("the text colours the groupings give the rows inside groups take precedence")]
    public async Task GroupColoursTakePrecedence()
    {
        await Ren.OpenAsync(NestedFixture);
        await ExpectColourAsync(2, "rgb(192, 0, 0)");

        await Page.Locator(".ren-data-grid__group-expand-collapse-button").First.ClickAsync();
        await Poll(() => StyleAsync("Name", 3, "color")).Not.ToBe("rgb(192, 0, 0)");

        // Selected too, when it is as selected cells are by default.
        await Page.Locator(await Ren.Report.CellSelectorAsync("Name", 3)).First.ClickAsync();
        await ExpectColourAsync(3, "rgb(23, 33, 58)");
    }
}
