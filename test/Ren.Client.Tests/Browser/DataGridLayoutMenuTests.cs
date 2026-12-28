namespace Ren.Client.Tests.Browser;

// How the items of a grid's Layout menu are arranged.  What each does is tested with its setting.
[TestClass]
public class DataGridLayoutMenuTests : BrowserTest
{
    private const string Fixture = "ported/SortCalcFunctionTest01.html";

    private static readonly string[] Expected =
    {
        "Features:", "Show features",
        "Headings:", "Show row and column headings", "Show filter arrow buttons", "Simple column headings", "Column heading font...",
        "Rows:", "Row heights...", "Cell font...", "Totals row", "Paging",
        "Lines and colours:", "Gridlines...", "Alternate row backgrounds...", "Highlight",
        "Behaviour:", "Select clicked cell", "Scroll to bottom on load", "Auto preview"
    };

    // The text of the items in the same menu as one of them, with a colon after a section's heading.
    private Task<string[]> MenuTextsAsync(string itemSelector) => Page.EvaluateAsync<string[]>(
        """
        itemSelector => Array.from(document.querySelector(itemSelector).parentElement.children)
            .filter(element => element.textContent.trim() && element.offsetWidth > 0)
            .map(element => element.classList.contains("ren-context-menu__section-heading") ||
                element.querySelector(".ren-context-menu__section-heading")
                    ? element.textContent.trim() + ":"
                    : (element.querySelector(".ren-context-menu__item-text") ?? element).textContent.trim())
        """, itemSelector);

    [TestMethod("a cell's Layout menu is in sections, with submenus for what is shown and highlighted")]
    public async Task CellMenu()
    {
        await Ren.OpenAsync(Fixture);
        await Ren.Report.RightClickCellAsync("Name", 3);
        await Page.Locator("#layout-menu").HoverAsync();
        await Expect(Page.Locator("#layout-show-features")).ToBeVisibleAsync();
        Expect(string.Join("|", await MenuTextsAsync("#layout-show-features"))).ToBe(string.Join("|", Expected));

        await Page.Locator("#layout-show-features").HoverAsync();
        await Expect(Page.Locator("#layout-variations")).ToBeVisibleAsync();
        Expect(string.Join("|", await MenuTextsAsync("#layout-variations"))).ToBe(
            "Variations|Quick links|Stat bar|Simple search box...|Simple filters...|Simple filter alignment");

        await Page.Locator("#layout-highlight").HoverAsync();
        await Expect(Page.Locator("#layout-highlight-hovered-row")).ToBeVisibleAsync();
        Expect(string.Join("|", await MenuTextsAsync("#layout-highlight-hovered-row"))).ToBe("Hovered row...|Clicked row...");
    }

    [TestMethod("a column heading's Layout menu is the same")]
    public async Task HeadingMenu()
    {
        await Ren.OpenAsync("simple-column-headings.html");
        await Page.Locator(".ren-data-grid__cell.ren-h.ren-r-0").Filter(new() { HasText = "Name" }).First
            .ClickAsync(new() { Button = Microsoft.Playwright.MouseButton.Right });
        await Page.Locator("#layout-menu").HoverAsync();
        await Expect(Page.Locator("#layout-show-features")).ToBeVisibleAsync();
        Expect(string.Join("|", await MenuTextsAsync("#layout-show-features"))).ToBe(string.Join("|", Expected));
    }
}
