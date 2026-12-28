using Microsoft.Playwright;

namespace Ren.Client.Tests.Browser;

// A grid's simpleColumnHeadings setting makes its headings plain text that sorts by a column when
// clicked, in place of their down arrow buttons, whose menus are shown by right-clicking them.
[TestClass]
public class DataGridSimpleHeadingsTests : BrowserTest
{
    private const string Fixture = "simple-column-headings.html";

    // The same setting, with the strip of column headings and more columns.
    private const string StripFixture = "simple-column-headings-strip.html";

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

    [TestMethod("the headings are plain text over a line, with the sorted column's bold and blue")]
    public async Task HeadingsArePlain()
    {
        await Ren.OpenAsync(Fixture);

        var name = HeaderCell("Name");

        await Expect(name).ToHaveCSSAsync("text-align", "start");
        await Expect(name).ToHaveCSSAsync("font-weight", "400");
        await Expect(name).ToHaveCSSAsync("color", "rgb(91, 99, 120)");
        await Expect(name).ToHaveCSSAsync("background-color", "rgb(255, 255, 255)");
        await Expect(name).ToHaveCSSAsync("border-left-color", "rgba(0, 0, 0, 0)");
        await Expect(name).ToHaveCSSAsync("border-bottom-color", "rgb(227, 230, 238)");
        await Expect(name.Locator(".qa-ren-down-arrow-button")).ToBeHiddenAsync();

        await name.ClickAsync();
        await Expect(name).ToHaveCSSAsync("font-weight", "600");
        await Expect(name).ToHaveCSSAsync("color", "rgb(29, 63, 168)");
        await Expect(HeaderCell("Id")).ToHaveCSSAsync("font-weight", "400");
    }

    private async Task PressAsync(string heading)
    {
        await HeaderCell(heading).HoverAsync();
        await Page.Mouse.DownAsync();
    }

    // The headings of the columns shown as selected, from the left.
    private Task ExpectSelectedAsync(string expected) => Poll(() => Page.EvaluateAsync<string>(
        """
        () => Array.from(document.querySelectorAll(".ren-h.ren-r-0"))
            .filter(cell => getComputedStyle(cell).backgroundColor === "rgb(223, 223, 223)")
            .sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left)
            .map(cell => cell.querySelector(".ren-data-grid__header-cell-value").textContent.trim())
            .join()
        """)).ToBe(expected);

    private Task<string> HeadingsAsync(int count) => Page.EvaluateAsync<string>(
        """
        count => Array.from(document.querySelectorAll(".ren-h.ren-r-0"))
            .filter(cell => cell.offsetWidth > 0)
            .sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left)
            .slice(0, count)
            .map(cell => cell.querySelector(".ren-data-grid__header-cell-value").textContent.trim())
            .join()
        """, count);

    [TestMethod("a long press on a heading selects its column, without sorting")]
    [DataRow(Fixture)]
    [DataRow(StripFixture)]
    public async Task LongPressSelectsTheColumn(string fixture)
    {
        await Ren.OpenAsync(fixture);

        var heading = await HeadingsAsync(1);

        await PressAsync(heading);
        await ExpectSelectedAsync(heading);

        await Page.Mouse.UpAsync();
        await ExpectSelectedAsync(heading);
        await ExpectArrowAsync(heading, "none");

        // A quick click still sorts.
        await HeaderCell(heading).ClickAsync();
        await ExpectArrowAsync(heading, Ascending);
    }

    [TestMethod("dragging from a heading selects each column dragged over, even once below the headings")]
    [DataRow(Fixture, 2)]
    [DataRow(StripFixture, 3)]
    public async Task DraggingSelectsColumns(string fixture, int count)
    {
        await Ren.OpenAsync(fixture);

        var expected = await HeadingsAsync(count);
        var headings = expected.Split(',');
        var first = (await HeaderCell(headings[0]).BoundingBoxAsync())!;
        var last = (await HeaderCell(headings[^1]).BoundingBoxAsync())!;

        await Page.Mouse.MoveAsync(first.X + 6, first.Y + 8);
        await Page.Mouse.DownAsync();
        await Page.Mouse.MoveAsync(first.X + 14, first.Y + 8);
        await ExpectSelectedAsync(headings[0]);

        await Page.Mouse.MoveAsync(last.X + 8, last.Y + 8, new() { Steps = 10 });
        await ExpectSelectedAsync(expected);

        await Page.Mouse.MoveAsync(last.X + 9, last.Y + last.Height * 2.5f, new() { Steps = 5 });
        await Page.Mouse.UpAsync();
        await ExpectSelectedAsync(expected);
        await ExpectArrowAsync(headings[0], "none");

        // Moving on with the button up changes nothing.
        await Page.Mouse.MoveAsync(first.X + 6, first.Y + 8, new() { Steps = 5 });
        await ExpectSelectedAsync(expected);
    }

    [TestMethod("right-clicking a heading shows its down arrow button's menu")]
    public async Task RightClickShowsTheDownArrowMenu()
    {
        await Ren.OpenAsync(Fixture);

        await HeaderCell("Name").ClickAsync(new() { Button = MouseButton.Right });

        await Expect(Page.Locator("#show-column-default-filter-window-menu-item")).ToBeVisibleAsync();
        await Expect(Page.Locator("#layout-menu")).ToHaveCountAsync(1);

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

    [TestMethod("a heading's own menu has the Layout menu, which turns simple headings on and off")]
    public async Task HeadingMenuHasTheLayoutMenu()
    {
        await Ren.OpenAsync(Fixture);

        var button = HeaderCell("Name").Locator(".qa-ren-down-arrow-button");
        await Expect(button).ToBeHiddenAsync();

        await HeaderCell("Name").ClickAsync(new() { Button = MouseButton.Right });
        await Page.Locator("#layout-menu").HoverAsync();
        await Page.Locator("#layout-simple-column-headings").ClickAsync();
        await Expect(button).ToBeVisibleAsync();

        await button.ClickAsync();
        await Page.Locator("#layout-menu").HoverAsync();
        await Page.Locator("#layout-simple-column-headings").ClickAsync();
        await Expect(button).ToBeHiddenAsync();
    }

    [TestMethod("the Layout menu swaps the down arrows for simple headings, which is saved")]
    public async Task LayoutMenuTurnsItOnAndOff()
    {
        await Ren.OpenAsync(DefaultFixture);

        var button = HeaderCell("Name").Locator(".qa-ren-down-arrow-button");
        await Expect(button).ToBeVisibleAsync();

        await Ren.Report.ChooseFromCellMenuAsync("Name", 2, "#layout-menu", "#layout-simple-column-headings");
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

    [TestMethod("the quick links are nearer to simple headings, which have no box, whatever the row's height")]
    public async Task QuickLinksOffset()
    {
        await Ren.OpenAsync("simple-column-headings.html");

        // How far the links reach below the top of the heading row, and whether they can be clicked there.
        async Task ExpectOverlapAsync(string setting, int expected) => await Poll(() => Page.EvaluateAsync<string>(
            """
            setting => {
                const [grid] = Ren.VisualisationCollection.getVisualisations("GridSet");
                if (setting) {
                    const [name, value] = setting.split("=");
                    const parsed = JSON.parse(value);
                    if (grid[name] !== parsed) {
                        grid[name] = parsed;
                        Ren.VisualisationSettingsSynchroniser.commitChange(grid);
                    }
                }
                const link = document.querySelector(".ren-data-grid__export-link");
                const heading = Array.from(document.querySelectorAll(".ren-data-grid__cell.ren-h.ren-r-0")).find(cell => cell.offsetWidth);
                const box = link.getBoundingClientRect();
                const isOnTop = link.contains(document.elementFromPoint(box.left + box.width / 2, box.bottom - 1));
                return Math.round(box.bottom - heading.getBoundingClientRect().top) + " " + isOnTop;
            }
            """, setting)).ToBe(expected + " true");

        await ExpectOverlapAsync("", 3);
        await ExpectOverlapAsync("rowHeight=30", 7);
        await ExpectOverlapAsync("simpleColumnHeadings=false", 0);
    }
}
