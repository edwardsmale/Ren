using Microsoft.Playwright;

namespace Ren.Client.Tests.Browser;

// The settings window a data grid's cog opens, which offers what the grid's Layout menu does.
[TestClass]
public class DataGridSettingsWindowTests : BrowserTest
{
    private const string Fixture = "ported/SortCalcFunctionTest01.html";
    private const string Cog = ".qa-ren-data-grid-settings";

    private ILocator Window => Page.Locator(".ren-menu-settings-window");

    private async Task OpenAsync()
    {
        await Ren.OpenAsync(Fixture);
        await Page.Locator(Cog).ClickAsync();
        await Expect(Window).ToBeVisibleAsync();
    }

    private Task SelectSectionAsync(string title) =>
        Window.Locator($".ren-menu-settings-form__subtab:text-is('{title}')").ClickAsync();

    private ILocator Toggle(string label) =>
        Window.Locator(".ren-menu-settings-form__toggle:visible", new() { HasTextString = label }).Locator("input");

    // The totals row's position, which may be shown as radio buttons or a dropdown.
    private ILocator TotalsRowOption(string label) =>
        Window.Locator(".ren-menu-settings-form__radio:visible", new() { Has = Page.Locator($":text-is('{label}')") })
            .Locator("input");

    private Task<T> GridSetAsync<T>(string property) => Page.EvaluateAsync<T>(
        "property => window.Ren.VisualisationCollection.getVisualisations()" +
        ".find(visualisation => visualisation.visualisationTypeName === 'GridSet')[property]", property);

    [TestMethod("has the Layout menu's sections, in its order")]
    public async Task HasTheLayoutMenusSections()
    {
        await OpenAsync();

        await Expect(Window.Locator(".ren-menu-settings-form__subtab")).ToHaveTextAsync(
            new[] { "Features", "Headings", "Rows", "Lines and colours", "Behaviour" });

        foreach (var label in new[] { "Variations", "Quick links", "Stat bar" })
        {
            await Expect(Toggle(label)).ToBeCheckedAsync();
        }

        await SelectSectionAsync("Rows");
        await Expect(TotalsRowOption("Bottom")).ToBeCheckedAsync();

        // What opens a window is a button, whether or not the menu ticks it.
        await SelectSectionAsync("Lines and colours");
        await Expect(Window.Locator(".ren-menu-settings-form__button:visible")).ToHaveCountAsync(3);
        await Window.Locator(".ren-menu-settings-form__button:visible").First.ClickAsync();
        await Expect(Page.Locator(".qa-ren-gridline-colour")).ToBeVisibleAsync();
    }

    [TestMethod("changes the grid, shows changes made from its menu, and puts them back on Reset")]
    public async Task ChangesAndResets()
    {
        await OpenAsync();

        await Toggle("Stat bar").ClickAsync();
        await Poll(() => GridSetAsync<bool>("statBar")).ToBe(false);

        await SelectSectionAsync("Rows");
        await TotalsRowOption("None").ClickAsync();
        await Expect(TotalsRowOption("None")).ToBeCheckedAsync();
        await Toggle("Paging").ClickAsync();
        await Poll(() => GridSetAsync<int?>("pageSize")).ToBe(25);

        await SelectSectionAsync("Behaviour");
        await Toggle("Scroll to bottom on load").ClickAsync();
        await Expect(Toggle("Scroll to bottom on load")).ToBeCheckedAsync();

        await Expect(Toggle("Select clicked cell")).ToBeCheckedAsync();
        await Ren.Report.ChooseFromCellMenuAsync("Name", 3, "#layout-menu", "#layout-select-clicked-cell");
        await Expect(Toggle("Select clicked cell")).Not.ToBeCheckedAsync();

        await Window.Locator(".ren-menu-settings-window__reset").ClickAsync();
        await Expect(Toggle("Select clicked cell")).ToBeCheckedAsync();
        await Expect(Toggle("Scroll to bottom on load")).Not.ToBeCheckedAsync();
        await Poll(() => GridSetAsync<bool>("statBar")).ToBe(true);
        await Poll(() => GridSetAsync<int?>("pageSize")).ToBe(null);

        await SelectSectionAsync("Rows");
        await Expect(TotalsRowOption("Bottom")).ToBeCheckedAsync();
        await Expect(Toggle("Paging")).Not.ToBeCheckedAsync();
    }

    [TestMethod("the cog is left of Columns, and Remove Row Filter left of the cog")]
    public async Task CogIsBetweenTheLinks()
    {
        await Ren.OpenAsync(Fixture);
        await FilterRowsAsync();

        var rowFilter = (await Page.Locator(".qa-ren-remove-row-filter-link").BoundingBoxAsync())!;
        var cog = (await Page.Locator(Cog).BoundingBoxAsync())!;
        var columns = (await Page.Locator(".qa-ren-show-hide-columns-link").BoundingBoxAsync())!;

        // The grid is narrower than its links.
        Assert.IsTrue(rowFilter.X >= 0, $"{rowFilter.X} >= 0");
        Assert.IsTrue(rowFilter.X + rowFilter.Width <= cog.X, $"{rowFilter.X + rowFilter.Width} <= {cog.X}");
        Assert.IsTrue(cog.X + cog.Width <= columns.X, $"{cog.X + cog.Width} <= {columns.X}");
    }

    // Filters the rows with the Find window, which shows the Remove Row Filter link.
    private async Task FilterRowsAsync()
    {
        var viewport = Ren.Report.Locator(".ren-grid-set__viewport").First;

        await viewport.DispatchEventAsync("mousedown", new { bubbles = true });
        await viewport.DispatchEventAsync("mouseup", new { bubbles = true });
        await Page.Keyboard.PressAsync("Control+f");
        await Page.Locator(".qa-ren-find-window-input").FillAsync("Alice");
        await Page.Locator(".qa-ren-find-window-filter-rows-button").ClickAsync();
        await Expect(Page.Locator(".qa-ren-remove-row-filter-link")).ToBeVisibleAsync();
    }

    [TestMethod("the cog is level with the links' text, whatever the page's line height")]
    public async Task CogIsLevelWithTheLinks()
    {
        await Ren.OpenAsync(Fixture);

        foreach (var lineHeight in new[] { "normal", "2" })
        {
            var offset = await Page.EvaluateAsync<double>(
                """
                lineHeight => {
                    document.body.style.lineHeight = lineHeight;
                    const getMiddle = box => (box.top + box.bottom) / 2;
                    const text = document.createRange();
                    text.selectNodeContents(document.querySelector(".qa-ren-show-hide-columns-link"));
                    const icon = document.querySelector(".ren-data-grid__settings-icon");
                    return Math.abs(getMiddle(icon.getBoundingClientRect()) - getMiddle(text.getBoundingClientRect()));
                }
                """, lineHeight);

            Expect(offset <= 0.5).ToBe(true);
        }
    }
}
