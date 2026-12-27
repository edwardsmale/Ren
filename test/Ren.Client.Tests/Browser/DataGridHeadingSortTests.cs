using Microsoft.Playwright;

namespace Ren.Client.Tests.Browser;

// A grid's sortByHeadingClick setting sorts it by a column when its heading is clicked, in place of
// the headings' down arrow buttons, whose menus are shown by right-clicking the headings.
[TestClass]
public class DataGridHeadingSortTests : BrowserTest
{
    private const string Fixture = "sort-by-heading-click.html";

    // The same setting, with the strip of column headings and more columns.
    private const string StripFixture = "sort-by-heading-click-strip.html";

    private const string DefaultFixture = "ported/SortCalcFunctionTest01.html";

    private const string Ascending = "\" ▴\"";
    private const string Descending = "\" ▾\"";

    private ILocator HeaderCell(string heading) =>
        Page.Locator(".ren-data-grid__cell.ren-h.ren-r-0").Filter(new() { HasText = heading }).First;

    private Task ExpectArrowAsync(string heading, string expected) =>
        Poll(() => HeaderCell(heading).Locator(".ren-data-grid__header-cell-value")
            .EvaluateAsync<string>("element => getComputedStyle(element, '::after').content")).ToBe(expected);

    // The names shown, from the top down.
    private Task ExpectNamesAsync(string expected) => Poll(() => Page.EvaluateAsync<string>(
        """
        () => {
            const heading = Array.from(document.querySelectorAll(".ren-h.ren-r-0"))
                .find(cell => cell.textContent.includes("Name"));
            const column = Array.from(heading.classList).find(name => name.startsWith("ren-c-"));
            return Array.from(document.querySelectorAll(`.ren-data-grid__cell.${column}:not(.ren-h)`))
                .filter(cell => !cell.classList.contains("ren-data-grid__cell--group"))
                .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)
                .map(cell => cell.textContent)
                .join(" ");
        }
        """)).ToBe(expected);

    private const string NamesAscending = "Alice Di Elizabeth Jonathan Sam William";
    private const string NamesDescending = "William Sam Jonathan Elizabeth Di Alice";

    [TestMethod("clicking a heading sorts ascending, then descending, then ascending again")]
    public async Task ClickingAHeadingSorts()
    {
        await Ren.OpenAsync(Fixture);
        await ExpectArrowAsync("Name", "none");

        await HeaderCell("Name").ClickAsync();
        await ExpectNamesAsync(NamesAscending);
        await ExpectArrowAsync("Name", Ascending);

        await HeaderCell("Name").ClickAsync();
        await ExpectNamesAsync(NamesDescending);
        await ExpectArrowAsync("Name", Descending);

        await HeaderCell("Name").ClickAsync();
        await ExpectNamesAsync(NamesAscending);

        await HeaderCell("Id").ClickAsync();
        await ExpectArrowAsync("Id", Ascending);
        await ExpectArrowAsync("Name", "none");
    }

    [TestMethod("the headings are centred, number columns' included, without down arrow buttons")]
    public async Task HeadingsAreCentred()
    {
        await Ren.OpenAsync(Fixture);

        await Expect(HeaderCell("Name")).ToHaveCSSAsync("text-align", "center");
        await Expect(HeaderCell("Id")).ToHaveCSSAsync("text-align", "center");
        await Expect(HeaderCell("Name").Locator(".qa-ren-down-arrow-button")).ToBeHiddenAsync();
    }

    [TestMethod("right-clicking a heading shows its down arrow button's menu")]
    public async Task RightClickShowsTheDownArrowMenu()
    {
        await Ren.OpenAsync(Fixture);

        await HeaderCell("Name").ClickAsync(new() { Button = MouseButton.Right });

        await Expect(Page.Locator("#show-column-default-filter-window-menu-item")).ToBeVisibleAsync();
        await Expect(Page.Locator("#layout-menu")).ToHaveCountAsync(0);

        await Page.Locator("#sort-all-descending").ClickAsync();
        await ExpectNamesAsync(NamesDescending);
        await ExpectArrowAsync("Name", Descending);
    }

    [TestMethod("a plain click doesn't select the column, but a Ctrl-click does, without sorting")]
    public async Task CtrlClickSelectsTheColumn()
    {
        await Ren.OpenAsync(StripFixture);

        await HeaderCell("Category").ClickAsync();
        await ExpectArrowAsync("Category", Ascending);
        Expect(await Ren.Report.SelectedTextAsync() ?? "").Not.ToContain("Category");

        await HeaderCell("Category").ClickAsync(new() { Modifiers = [KeyboardModifier.Control] });
        await Poll(() => Ren.Report.SelectedTextAsync()).ToContain("Category");
        await ExpectArrowAsync("Category", Ascending);
    }

    [TestMethod("the Layout menu swaps the down arrows for sorting by heading, which is saved")]
    public async Task LayoutMenuTurnsItOnAndOff()
    {
        await Ren.OpenAsync(DefaultFixture);

        var button = HeaderCell("Name").Locator(".qa-ren-down-arrow-button");
        await Expect(button).ToBeVisibleAsync();

        await Ren.Report.ChooseFromCellMenuAsync("Name", 2, "#layout-menu", "#layout-sort-by-heading-click");
        await Expect(button).ToBeHiddenAsync();

        await Ren.OpenWithSettingsAsync(DefaultFixture, await Ren.SavedSettingsAsync());
        await Expect(button).ToBeHiddenAsync();

        // The fixture is already sorted by the column, ascending.
        await ExpectArrowAsync("Name", Ascending);
        await HeaderCell("Name").ClickAsync();
        await ExpectNamesAsync(NamesDescending);

        // Showing the down arrows again turns it off.
        await Ren.Report.ChooseFromCellMenuAsync("Name", 2, "#layout-menu", "#layout-filter-arrow-buttons");
        await Expect(button).ToBeVisibleAsync();
        await ExpectArrowAsync("Name", "none");

        await HeaderCell("Name").ClickAsync(new() { Position = new() { X = 5, Y = 5 } });
        await ExpectNamesAsync(NamesDescending);
    }
}
