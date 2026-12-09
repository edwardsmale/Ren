using System.Text.RegularExpressions;
using Microsoft.Playwright;

namespace Ren.Client.Tests.Browser;

// These tests cover the paging bar and the stat bar beneath a data grid: where each is placed once
// the grid is paged, and the stat bar's row count and its figures for a selected column.
[TestClass]
public class DataGridBarsTests : BrowserTest
{
    private const string Fixture = "ported/DataGroupingSettingsTest04.html";

    private static readonly Regex PlacedByLeftAndTop = new(@"^left:\d+px top:-?\d+(\.\d+)?px right: bottom:$");

    private async Task EnablePagingAsync()
    {
        await Ren.Report.ChooseFromCellMenuAsync("CreatedOn", 2, "#layout-menu", "#layout-paging");
        await Ren.WaitUntilLoadedAsync();
    }

    // Gets the left, top, right and bottom set inline on the absolutely positioned element that the
    // element matching a selector is in.
    private async Task<string> InlinePositionAsync(string selector)
    {
        var element = Ren.Report.Locator(selector).First;

        await element.WaitForAsync(new() { State = WaitForSelectorState.Attached });

        return await element.EvaluateAsync<string>("""
            (element) => {

                while (element.style.position !== "absolute") {
                    element = element.parentElement;
                }

                const style = element.style;

                return ["left", "top", "right", "bottom"]
                    .map(name => name + ":" + style[name])
                    .join(" ");
            }
            """);
    }

    [TestMethod("the paging bar is placed at the grid's left edge")]
    public async Task ThePagingBarIsPlacedAtTheGridsLeftEdge()
    {
        await Ren.OpenAsync(Fixture);
        await EnablePagingAsync();

        var position = await InlinePositionAsync(".ren-paging-bar");

        Expect(position).ToMatch(PlacedByLeftAndTop);
        Expect(position.StartsWith("left:0px ", StringComparison.Ordinal)).ToBe(true);
    }

    [TestMethod("the stat bar is placed by its left and top")]
    public async Task TheStatBarIsPlacedByItsLeftAndTop()
    {
        await Ren.OpenAsync(Fixture);
        await EnablePagingAsync();

        Expect(await InlinePositionAsync(".ren-stat-bar")).ToMatch(PlacedByLeftAndTop);
    }

    [TestMethod("the grid set's element takes in its stat bar")]
    public async Task TheGridSetsElementTakesInItsStatBar()
    {
        await Ren.OpenAsync(Fixture);

        var statBar = Ren.Report.Locator(".ren-visualisation--stat-bar").First;
        await statBar.WaitForAsync(new() { State = WaitForSelectorState.Visible });

        // Placing the bars and reserving room for them are deferred.
        await Poll(() => statBar.EvaluateAsync<bool>("""
            (element) => {

                const gridSetElement = element.parentElement;

                return gridSetElement.getBoundingClientRect().bottom >=
                    element.getBoundingClientRect().bottom;
            }
            """)).ToBe(true);
    }

    [TestMethod("the stat bar counts the grid's rows")]
    public async Task TheStatBarCountsTheGridsRows()
    {
        await Ren.OpenAsync(Fixture);

        // Read before selecting, which changes what the stat bar shows.
        var statBar = Ren.Report.Locator(".ren-stat-bar__value").First;
        await Expect(statBar).ToHaveTextAsync(new Regex(@"^Rows: [\d,]+$"));
        var rowCount = int.Parse((await statBar.TextContentAsync())!.Split(":")[1].Replace(",", "").Trim());

        await Ren.Report.SelectAllAsync();

        // Less the headings and totals rows.
        var lines = Tsv(await Ren.Report.SelectedTextAsync()).Split("\n");
        Expect(rowCount).ToBe(lines.Length - 2);
    }

    [TestMethod("the stat bar sums a column, and counts its distinct values as the grid shows them")]
    [DataRow(
        "stat-bar.html",
        "Id",
        "Rows: 16; Num: 16; Avg: 29.5; Sum: 472; Distinct: 16",
        "1 x 22\n1 x 23\n1 x 24\n1 x 26\n1 x 27\n1 x 28\n1 x 29\n1 x 30\n1 x 31\n1 x 32\n1 x 33\n1 x 34\n1 x 35\n1 x 36\n1 x 37\n1 x 25")]
    [DataRow(
        "stat-bar.html",
        "CreatedOn With Null",
        "Rows: 16; Distinct: 3",
        "7 x 12/01/2024\n5 x <blank>\n4 x 18/01/2024")]
    [DataRow("stat-bar.html", "Null Column", "Rows: 16; Distinct: 1", "16 x <blank>")]
    [DataRow(
        "stat-bar.html",
        "Search Terms",
        "Rows: 16; Length: 13 to 145; Distinct: 16",
        "1 x basic gasket | basic gaskets | gasket basic | gaskets basic | basicgasket | basicgaskets | gasket | gaskets | basic gasket set | basic gasket kit\n1 x basic valve | basic valves | valve basic | val...")]
    [DataRow(
        Fixture,
        "CreatedOn",
        "Rows: 3; Distinct: 3",
        "1 x 12/01/2024\n1 x 15/01/2024\n1 x 18/01/2024")]
    public async Task TheStatBarSumsAndCountsAColumn(
        string fixture,
        string columnHeading,
        string expectedValues,
        string expectedDistinctTitle)
    {
        await Ren.OpenAsync(fixture);
        await Ren.Report.SelectColumnsAsync(columnHeading);

        var values = Ren.Report.Locator(".ren-stat-bar__value");
        var distinct = values.Locator("span").Filter(new() { HasTextString = "Distinct:" });

        await Expect(distinct).ToBeVisibleAsync();

        Expect(string.Join("; ", await values.AllTextContentsAsync())).ToBe(expectedValues);
        Expect(await distinct.GetAttributeAsync("title")).ToBe(expectedDistinctTitle);
    }

    [TestMethod("the stat bar counts the selected rows out of all of them")]
    public async Task TheStatBarCountsTheSelectedRows()
    {
        await Ren.OpenAsync("stat-bar.html");

        // Drags down the row headings from the first data row to the third (headed 2 to 4).
        var (_, firstRowIndex) = await Ren.Report.CellIndexesAsync(null, 2);
        var (_, thirdRowIndex) = await Ren.Report.CellIndexesAsync(null, 4);

        var first = (await Ren.Report.Locator($".ren-data-grid__row-heading.ren-r-{firstRowIndex}").BoundingBoxAsync())!;
        var third = (await Ren.Report.Locator($".ren-data-grid__row-heading.ren-r-{thirdRowIndex}").BoundingBoxAsync())!;

        await Page.Mouse.MoveAsync(first.X + first.Width / 2, first.Y + first.Height / 2);
        await Page.Mouse.DownAsync();
        await Page.Mouse.MoveAsync(third.X + third.Width / 2, third.Y + third.Height / 2, new() { Steps = 5 });
        await Page.Mouse.UpAsync();

        var rows = Ren.Report.Locator(".ren-stat-bar__value").First;

        await Expect(rows).ToHaveTextAsync("Rows: 3 / 16");
        await Expect(rows.Locator("span")).ToHaveAttributeAsync("title", "18.8%");
    }

    [TestMethod("the stat bar shows no distinct count for cells in more than one column")]
    public async Task TheStatBarShowsNoDistinctCountForSeveralColumns()
    {
        await Ren.OpenAsync("stat-bar.html");
        await Ren.Report.SelectColumnsAsync("Id", "CreatedOn With Null");

        var values = Ren.Report.Locator(".ren-stat-bar__value");

        await Poll(async () => string.Join("; ", await values.AllTextContentsAsync()))
            .ToBe("Rows: 16; Num: 16; Avg: 29.5; Sum: 472");
    }

    [TestMethod("the stat bar is as wide as its values, showing each in full")]
    public async Task TheStatBarIsAsWideAsItsValues()
    {
        await Ren.OpenAsync("stat-bar-large-ids.html");

        var container = Ren.Root.Locator(".ren-stat-bar__container");

        await Expect(container).ToHaveTextAsync("Rows: 20");

        // Narrower than the space it is placed in, with only the row count to show.
        Expect(await container.EvaluateAsync<double>("element => element.offsetWidth")).ToBeLessThan(200);

        await Ren.Root.SelectColumnsAsync("Id");

        var values = Ren.Root.Locator(".ren-stat-bar__value");

        await Expect(values.Filter(new() { HasTextString = "Distinct:" })).ToBeVisibleAsync();

        // Each value lies within the bar, on its one line, rather than being wrapped and cut off.
        var outside = await Page.EvaluateAsync<string[]>("""
            () => {

                const contents = document.querySelector(".ren-stat-bar__contents").getBoundingClientRect();

                return Array.from(document.querySelectorAll(".ren-stat-bar__value"))
                    .filter(value => {

                        const rect = value.getBoundingClientRect();

                        return rect.left < contents.left ||
                            rect.right > contents.right ||
                            rect.bottom > contents.bottom;
                    })
                    .map(value => value.textContent);
            }
            """);

        Expect(string.Join(", ", outside)).ToBe("");

        // Wider than the space it is placed in.
        Expect(await container.EvaluateAsync<double>("element => element.offsetWidth")).ToBeGreaterThan(500);
    }

    [TestMethod("the stat bar ends at the right edge of a grid narrower than its space")]
    public async Task TheStatBarEndsAtTheRightEdgeOfANarrowGrid()
    {
        await Ren.OpenAsync("stat-bar-large-ids.html");

        var container = Ren.Root.Locator(".ren-stat-bar__container");

        await Expect(container).ToHaveTextAsync("Rows: 20");

        var bar = (await container.BoundingBoxAsync())!;
        var heading = (await Ren.Root.Locator(".ren-data-grid__column-heading[title='Id']").BoundingBoxAsync())!;

        // Level with the grid's right edge: its last column's, or its vertical scrollbar's.
        Expect(Math.Abs(bar.X + bar.Width - (heading.X + heading.Width))).ToBeLessThan(25);
    }

    [TestMethod("a stat bar wider than its grid starts at the grid's left edge")]
    public async Task AStatBarWiderThanItsGridStartsAtItsLeftEdge()
    {
        await Ren.OpenAsync("stat-bar-large-ids.html");
        await Ren.Root.SelectColumnsAsync("Id");

        var container = Ren.Root.Locator(".ren-stat-bar__container");

        await Expect(container.Locator(".ren-stat-bar__value", new() { HasTextString = "Distinct:" })).ToBeVisibleAsync();

        var bar = (await container.BoundingBoxAsync())!;
        var corner = (await Ren.Root.Locator(".qa-ren-heading-corner").BoundingBoxAsync())!;

        Expect(Math.Abs(bar.X - corner.X)).ToBeLessThan(5);
    }

    [TestMethod("on the editor page, a stat bar wider than its space grows to the left")]
    public async Task OnTheEditorPageAWideStatBarGrowsToTheLeft()
    {
        // The Editor page runs no report, so Ren is never done loading one.
        await Page.GotoAsync("/test/browser/fixtures/stat-bar-editor.html");
        await Ren.Root.Locator(".ren-data-grid__column-heading[title='Id']").WaitForAsync();
        await Ren.Root.SelectColumnsAsync("Id");

        var container = Ren.Root.Locator(".ren-stat-bar__container");

        await Expect(container.Locator(".ren-stat-bar__value", new() { HasTextString = "Distinct:" })).ToBeVisibleAsync();

        var bar = (await container.BoundingBoxAsync())!;
        var pageWidth = await Page.EvaluateAsync<double>("() => document.documentElement.clientWidth");

        Expect(bar.Width).ToBeGreaterThan(500);
        Expect(bar.X).ToBeGreaterThanOrEqual(0);
        Expect(bar.X + bar.Width).ToBeLessThanOrEqual(pageWidth);
    }
}
