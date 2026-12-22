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

    // Distinct values are only counted for a selection within one column, as counting the first
    // column of a wider one, before the second is reached, would be for nothing.
    [TestMethod("the stat bar doesn't count distinct values across several columns")]
    public async Task TheStatBarDoesNotCountDistinctValuesAcrossSeveralColumns()
    {
        await Ren.OpenAsync("stat-bar.html");
        await Ren.Report.SelectColumnsAsync("Id", "CreatedOn With Null");

        var values = Ren.Report.Locator(".ren-stat-bar__value");

        await Expect(values.Filter(new() { HasTextString = "Sum:" })).ToBeVisibleAsync();
        await Expect(values.Filter(new() { HasTextString = "Distinct:" })).ToHaveCountAsync(0);
    }

    [TestMethod("the stat bar doesn't count distinct values when everything is selected")]
    public async Task TheStatBarDoesNotCountDistinctValuesWhenEverythingIsSelected()
    {
        await Ren.OpenAsync("stat-bar.html");
        await Ren.Report.SelectAllAsync();

        var values = Ren.Report.Locator(".ren-stat-bar__value");

        await Expect(values.Filter(new() { HasTextString = "Rows:" })).ToBeVisibleAsync();
        await Expect(values.Filter(new() { HasTextString = "Distinct:" })).ToHaveCountAsync(0);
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

    private const string StatBar = ".ren-stat-bar__container";

    private const string ResetPositionItem = "#stat-bar-reset-position";

    private async Task<LayoutBox> StatBarBoxAsync()
    {
        var box = (await Ren.Report.Locator(StatBar).BoundingBoxAsync())!;

        return new(Math.Round(box.X), Math.Round(box.Y), Math.Round(box.Width));
    }

    private Task ExpectCursorAsync(string cursor) =>
        Poll(() => Page.EvaluateAsync<string>("() => document.body.style.cursor")).ToBe(cursor);

    // Presses the mouse down at a point, holds it there until the stat bar is picked up, where
    // asked, then moves it by the distance given and releases it.
    private async Task DragAsync(float x, float y, float dx, float dy, bool hold)
    {
        await Page.Mouse.MoveAsync(x, y);
        await Page.Mouse.DownAsync();

        if (hold) await ExpectCursorAsync("grabbing");

        await Page.Mouse.MoveAsync(x + dx, y + dy, new() { Steps = 5 });
        await Page.Mouse.UpAsync();
    }

    // Holds the mouse down on the middle of the stat bar until it can be dragged, and drags it.
    private async Task MoveStatBarAsync(float dx, float dy)
    {
        var box = (await Ren.Report.Locator(StatBar).BoundingBoxAsync())!;

        await DragAsync(box.X + box.Width / 2, box.Y + box.Height / 2, dx, dy, true);
    }

    [TestMethod("holding the mouse down on the stat bar, then dragging, moves it")]
    public async Task HoldingTheMouseDownOnTheStatBarThenDraggingMovesIt()
    {
        await Ren.OpenAsync(Fixture);

        var before = await StatBarBoxAsync();
        var box = (await Ren.Report.Locator(StatBar).BoundingBoxAsync())!;

        await Page.Mouse.MoveAsync(box.X + box.Width / 2, box.Y + box.Height / 2);
        await Page.Mouse.DownAsync();
        await ExpectCursorAsync("grabbing");

        await Page.Mouse.MoveAsync(box.X + box.Width / 2 - 150, box.Y + box.Height / 2 - 100, new() { Steps = 5 });
        await Page.Mouse.UpAsync();

        Expect(await Page.EvaluateAsync<string>("() => document.body.style.cursor")).ToBe("");
        Expect(await StatBarBoxAsync()).ToEqual(before with { X = before.X - 150, Y = before.Y - 100 });
    }

    [TestMethod("dragging the stat bar without holding the mouse still first leaves it in place")]
    public async Task DraggingTheStatBarWithoutHoldingLeavesItInPlace()
    {
        await Ren.OpenAsync(Fixture);

        var before = await StatBarBoxAsync();
        var box = (await Ren.Report.Locator(StatBar).BoundingBoxAsync())!;

        await PressAndMoveAtOnceAsync(box.X + box.Width / 2, box.Y + box.Height / 2, -150, -100);

        // Longer than the bar is held for to be picked up.
        await Page.WaitForTimeoutAsync(400);

        Expect(await Page.EvaluateAsync<string>("() => document.body.style.cursor")).ToBe("");
        await ReleaseMouseAsync();

        Expect(await StatBarBoxAsync()).ToEqual(before);
    }

    [TestMethod("dragging the stat bar's ends resizes it")]
    public async Task DraggingTheStatBarsEndsResizesIt()
    {
        await Ren.OpenAsync(Fixture);

        var before = await StatBarBoxAsync();
        var box = (await Ren.Report.Locator(StatBar).BoundingBoxAsync())!;
        var middleY = box.Y + box.Height / 2;

        await DragAsync(box.X + 1, middleY, -100, 0, false);

        Expect(await StatBarBoxAsync()).ToEqual(before with { X = before.X - 100, Width = before.Width + 100 });

        await DragAsync(box.X + box.Width - 1, middleY, -40, 0, false);

        Expect(await StatBarBoxAsync()).ToEqual(before with { X = before.X - 100, Width = before.Width + 60 });

        // Never narrower than its values.
        await DragAsync(box.X + box.Width - 41, middleY, -400, 0, false);

        Expect(await StatBarBoxAsync()).ToEqual(before with { X = before.X - 100 });
    }

    [TestMethod("the stat bar's position and width are saved with the settings")]
    public async Task TheStatBarsPositionAndWidthAreSaved()
    {
        await Ren.OpenAsync(Fixture);

        var box = (await Ren.Report.Locator(StatBar).BoundingBoxAsync())!;

        await DragAsync(box.X + 1, box.Y + box.Height / 2, -100, 0, false);
        await MoveStatBarAsync(-50, -80);

        var moved = await StatBarBoxAsync();

        await Ren.OpenWithSettingsAsync(Fixture, await Ren.SavedSettingsAsync());

        Expect(await StatBarBoxAsync()).ToEqual(moved);
    }

    [TestMethod("\"Reset position\" puts a moved stat bar back in its place, at its width")]
    public async Task ResetPositionPutsAMovedStatBarBack()
    {
        await Ren.OpenAsync(Fixture);

        var before = await StatBarBoxAsync();

        await Ren.Report.RightClickAsync(StatBar);
        await Expect(Ren.Root.Locator(".ren-context-menu")).ToBeVisibleAsync();
        await Expect(Ren.Root.Locator(ResetPositionItem)).ToHaveCountAsync(0);
        await Page.Keyboard.PressAsync("Escape");

        var box = (await Ren.Report.Locator(StatBar).BoundingBoxAsync())!;

        await DragAsync(box.X + 1, box.Y + box.Height / 2, -100, 0, false);
        await MoveStatBarAsync(-50, -80);

        Expect(await StatBarBoxAsync()).Not.ToEqual(before);

        await Ren.Report.RightClickAsync(StatBar);
        await Ren.Root.ClickAsync(ResetPositionItem);

        await Poll(StatBarBoxAsync).ToEqual(before);
    }

    // Moves the popup window holding the filter module over the middle of the stat bar, and gets
    // whether the stat bar is what is shown there.
    private Task<bool> StatBarIsInFrontOfFilterModuleAsync(string window) =>
        Page.EvaluateAsync<bool>("""
            (windowSelector) => {

                const window = document.querySelector(windowSelector);
                const container = document.querySelector(".ren-stat-bar__container");

                const statBarRect = container.getBoundingClientRect();
                const windowRect = window.getBoundingClientRect();

                const x = statBarRect.left + statBarRect.width / 2;
                const y = statBarRect.top + statBarRect.height / 2;

                window.style.left = (parseFloat(getComputedStyle(window).left) + x - windowRect.left - 10) + "px";
                window.style.top = (parseFloat(getComputedStyle(window).top) + y - windowRect.top - 10) + "px";

                return container.contains(document.elementFromPoint(x, y));
            }
            """, window);

    [TestMethod("the stat bar is in front of a filter module added to the report, and behind a floating one")]
    public async Task TheStatBarIsInFrontOfAFilterModuleAddedToTheReport()
    {
        await Ren.OpenAsync(Fixture);
        await Filters.OpenColumnFilterAsync(Ren, "Product Code");

        Expect(await StatBarIsInFrontOfFilterModuleAsync(".ren-report-popup-window")).ToBe(false);

        await Ren.Root.ClickAsync(".qa-ren-popup-report-add-to-report-button");

        var poppedIn = ".ren-report-popup-window--popped-in";

        await Expect(Ren.Root.Locator(poppedIn)).ToHaveCountAsync(1);

        Expect(await StatBarIsInFrontOfFilterModuleAsync(poppedIn)).ToBe(true);
    }

    private record LayoutBox(double X, double Y, double Width);
}
