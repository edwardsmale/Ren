using Microsoft.Playwright;

namespace Ren.Client.Tests.Browser;

// A grid's rowHeight setting makes its rows taller than the default 22 pixels, with its scrolling
// and row positions following.  The column headings strip stays the height it was.
[TestClass]
public class DataGridRowHeightTests : BrowserTest
{
    // A couple of hundred rows, 40 pixels high.
    private const string Fixture = "row-height.html";

    // The same rows, at the default height.
    private const string DefaultFixture = "ported/LotsOfRowsTest01.html";

    private const string Viewport = ".ren-grid-set__viewport";

    private ILocator RowHeading(int rowY) => Page.Locator($".ren-data-grid__row-heading.ren-r-{rowY}");

    private async Task<double> TopAsync(ILocator element) => (await element.BoundingBoxAsync())!.Y;

    private async Task<double> RowSpacingAsync() =>
        Math.Round(await TopAsync(RowHeading(2)) - await TopAsync(RowHeading(1)));

    private async Task<double> HeadingRowSpacingAsync() =>
        Math.Round(await TopAsync(RowHeading(1)) - await TopAsync(RowHeading(0).First));

    private Task<int> ScrollTopAsync() =>
        Page.Locator(Viewport).First.EvaluateAsync<int>("viewport => Math.round(viewport.scrollTop)");

    // The gap between the bottom of the grid's last row and the bottom of the viewport's content
    // area, less its scroll bar, and how far the row's heading is from being level with its cells.
    private Task<double[]> LastRowOffsetsAsync() => Page.EvaluateAsync<double[]>(
        """
        () => {
            const viewport = document.querySelector(".ren-grid-set__viewport");
            const cells = Array.from(viewport.querySelectorAll(".ren-data-grid__cell:not(.ren-h)"))
                .filter(cell => cell.offsetWidth);
            const last = cells.reduce((a, b) =>
                b.getBoundingClientRect().bottom > a.getBoundingClientRect().bottom ? b : a);
            const row = Array.from(last.classList).find(name => name.startsWith("ren-r-"));
            const heading = viewport.querySelector(".ren-data-grid__row-heading." + row);
            const viewportBottom = viewport.getBoundingClientRect().top + viewport.clientHeight;
            return [
                viewportBottom - last.getBoundingClientRect().bottom,
                heading.getBoundingClientRect().top - last.getBoundingClientRect().top
            ];
        }
        """);

    [TestMethod("a row-height attribute sets the rows' height and spacing, but not the column headings'")]
    public async Task AttributeSetsTheRowHeight()
    {
        await Ren.OpenAsync(Fixture);

        Expect(await RowSpacingAsync()).ToBe(40.0);

        var cell = (await Page.Locator(await Ren.Report.CellSelectorAsync("Category", 2)).BoundingBoxAsync())!;
        var columnHeading = (await Page.Locator(".ren-data-grid__column-heading[title='Category']").BoundingBoxAsync())!;

        // Cells are 2 pixels taller, to overlap their neighbours' borders.
        Expect(Math.Round(cell.Height)).ToBe(42.0);
        Expect(Math.Round(columnHeading.Height)).ToBe(22.0);
    }

    [TestMethod("a grid without a row height has the default")]
    public async Task DefaultRowHeight()
    {
        await Ren.OpenAsync(DefaultFixture);

        Expect(await RowSpacingAsync()).ToBe(22.0);
    }

    [TestMethod("a grid with taller rows scrolls down to its last row, with its row headings level")]
    public Task ScrollsToTheLastRow() => AssertScrollsToTheLastRowAsync(Fixture);

    [TestMethod("a grid too tall to scroll through directly still scrolls down to its last row")]
    public Task ScaledGridScrollsToTheLastRow() => AssertScrollsToTheLastRowAsync("row-height-scaled.html");

    private async Task AssertScrollsToTheLastRowAsync(string fixture)
    {
        await Ren.OpenAsync(fixture);

        await Page.Locator(Viewport).First.EvaluateAsync("viewport => viewport.scrollTop = viewport.scrollHeight");

        await ToPassAsync(async () =>
        {
            var offsets = await LastRowOffsetsAsync();

            await Expect(RowHeading(1000)).ToBeVisibleAsync();

            // It stops short of the last row's 2 pixel overhang, whatever the rows' height.
            Expect(offsets[0]).ToBeGreaterThan(-3);
            Expect(offsets[0]).ToBeLessThan(30);
            Expect(Math.Abs(offsets[1])).ToBeLessThan(1);
        });
    }

    [TestMethod("scrolling over the row headings keeps them level with the cells at the bottom")]
    public async Task WheelOverRowHeadingsKeepsThemLevel()
    {
        await Ren.OpenAsync(Fixture);

        var heading = (await RowHeading(3).BoundingBoxAsync())!;

        await Page.Mouse.MoveAsync(heading.X + 5, heading.Y + 5);

        await Page.Mouse.WheelAsync(0, 100000);
        await Page.Mouse.WheelAsync(0, 100000);

        await ToPassAsync(async () =>
        {
            var offsets = await LastRowOffsetsAsync();

            Expect(offsets[0]).ToBeGreaterThan(-3);
            Expect(offsets[0]).ToBeLessThan(30);
            Expect(Math.Abs(offsets[1])).ToBeLessThan(1);
        });
    }

    [TestMethod("a short grid with taller rows shows all of them, with its fixed totals row last")]
    public async Task ShortGridShowsAllItsRows()
    {
        await Ren.OpenAsync("row-height-short.html");

        await ToPassAsync(async () =>
        {
            var offsets = await LastRowOffsetsAsync();

            Expect(offsets[0]).ToBeGreaterThan(-1);
        });

        // The heading row, two data rows and the totals row, evenly spaced.
        var tops = await Page.EvaluateAsync<double[]>(
            """
            () => Array.from(new Set(
                Array.from(document.querySelectorAll(".ren-data-grid__cell"))
                    .filter(cell => cell.offsetWidth)
                    .map(cell => Math.round(cell.getBoundingClientRect().top))
            )).sort((a, b) => a - b)
            """);

        Expect(tops.Length).ToBe(4);

        for (var index = 1; index < tops.Length; index++)
        {
            Expect(tops[index] - tops[index - 1]).ToBe(60.0);
        }
    }

    private Task OpenRowHeightsAsync(int rowHeading = 2) =>
        Ren.Report.ChooseFromCellMenuAsync("Category", rowHeading, "#layout-menu", "#layout-row-heights");

    // A row of the dialog: "row", "heading-row" or "totals-row".
    private ILocator HeightInput(string row) => Page.Locator($".qa-ren-row-heights-{row}-input");
    private ILocator HeightSlider(string row) => Page.Locator($".qa-ren-row-heights-{row}-slider");

    private Task DragSliderToAsync(string row, int height) => HeightSlider(row).EvaluateAsync(
        "(slider, height) => { slider.value = height; slider.dispatchEvent(new Event('input')); }", height);

    // The rowHeight, headingRowHeight and totalsRowHeight settings.
    private Task<string> HeightSettingsAsync() => Page.EvaluateAsync<string>(
        """
        () => {
            const grid = Ren.VisualisationCollection.getVisualisations("GridSet")[0];
            return JSON.stringify([grid.rowHeight, grid.headingRowHeight, grid.totalsRowHeight]);
        }
        """);

    [TestMethod("the Row heights dialog sets one height for all the rows, keeping the top row, and it is saved")]
    public async Task DialogSetsOneHeightForAllRows()
    {
        await Ren.OpenAsync(DefaultFixture);

        await Page.Locator(Viewport).First.EvaluateAsync("viewport => viewport.scrollTop = 220");
        await Poll(ScrollTopAsync).ToBe(220);

        // Row 13 is in view, below the heading row.
        await OpenRowHeightsAsync(13);

        await Expect(HeightInput("heading-row")).ToBeDisabledAsync();
        await Expect(HeightSlider("totals-row")).ToBeDisabledAsync();

        await HeightInput("row").FillAsync("33");

        await Poll(ScrollTopAsync).ToBe(330);
        Expect(await HeightSettingsAsync()).ToBe("[33,null,null]");

        // The sliders not in use follow the rows'.
        await Expect(HeightSlider("row")).ToHaveValueAsync("33");
        await Expect(HeightInput("heading-row")).ToHaveValueAsync("33");
        await Expect(HeightInput("totals-row")).ToHaveValueAsync("33");

        var settings = await Ren.SavedSettingsAsync();

        await Ren.OpenWithSettingsAsync(DefaultFixture, settings);

        await Poll(RowSpacingAsync).ToBe(33.0);
        await Poll(HeadingRowSpacingAsync).ToBe(33.0);
    }

    [TestMethod("enabling the dialog's section sets the three heights independently, and disabling it undoes that")]
    public async Task DialogSectionSetsHeightsIndependently()
    {
        await Ren.OpenAsync(DefaultFixture);
        await OpenRowHeightsAsync();
        await DragSliderToAsync("row", 30);

        var enable = Page.Locator(".qa-ren-row-heights-enable");

        await Expect(enable).Not.ToBeCheckedAsync();
        await enable.CheckAsync();
        await Expect(HeightInput("heading-row")).ToBeEnabledAsync();
        await Poll(HeightSettingsAsync).ToBe("[30,30,30]");

        await DragSliderToAsync("heading-row", 50);
        await DragSliderToAsync("totals-row", 44);
        await DragSliderToAsync("row", 26);

        await Poll(HeightSettingsAsync).ToBe("[26,50,44]");
        await Poll(HeadingRowSpacingAsync).ToBe(50.0);
        await Poll(RowSpacingAsync).ToBe(26.0);

        await Page.Locator(".qa-ren-row-heights-ok").ClickAsync();
        await Expect(enable).ToHaveCountAsync(0);
        await Poll(HeightSettingsAsync).ToBe("[26,50,44]");

        var settings = await Ren.SavedSettingsAsync();

        await Ren.OpenWithSettingsAsync(DefaultFixture, settings);
        await Poll(HeadingRowSpacingAsync).ToBe(50.0);

        await OpenRowHeightsAsync();

        await Expect(enable).ToBeCheckedAsync();
        await Expect(HeightInput("totals-row")).ToHaveValueAsync("44");

        await enable.UncheckAsync();

        await Poll(HeightSettingsAsync).ToBe("[26,null,null]");
        await Poll(HeadingRowSpacingAsync).ToBe(26.0);
        await Expect(HeightInput("heading-row")).ToHaveValueAsync("26");
    }

    [TestMethod("the dialog's Reset removes all three heights, and double-clicking a slider sets the default")]
    public async Task DialogResets()
    {
        // Rows 30 pixels high, the heading row 60 and the totals row 50.
        await Ren.OpenAsync(OverridesFixture);
        await OpenRowHeightsAsync();

        await Expect(Page.Locator(".qa-ren-row-heights-enable")).ToBeCheckedAsync();

        // On the slider's knob, which is as wide as the slider is high.
        var bounds = (await HeightSlider("heading-row").BoundingBoxAsync())!;
        var knobX = bounds.Height / 2 + (60 - 22) / 178.0 * (bounds.Width - bounds.Height);

        await HeightSlider("heading-row").DblClickAsync(new()
        {
            Position = new() { X = (float)knobX, Y = bounds.Height / 2 }
        });

        await Expect(HeightInput("heading-row")).ToHaveValueAsync("22");
        await Poll(HeadingRowSpacingAsync).ToBe(22.0);

        await Page.Locator(".qa-ren-row-heights-reset").ClickAsync();

        await Poll(HeightSettingsAsync).ToBe("[null,null,null]");
        await Poll(RowSpacingAsync).ToBe(22.0);
        await Expect(HeightInput("row")).ToHaveValueAsync("22");
        await Expect(Page.Locator(".qa-ren-row-heights-enable")).Not.ToBeCheckedAsync();
        await Expect(HeightInput("totals-row")).ToBeDisabledAsync();
    }

    // Rows 30 pixels high, the heading row 60 and the totals row 50.
    private const string OverridesFixture = "row-height-overrides.html";

    // The gaps between the tops of the visible rows' headings, from the heading row down, then the
    // height of the last of them, less the 2 pixels it overlaps its neighbours by.
    private Task<int[]> RowSpacingsAsync() => Page.EvaluateAsync<int[]>(
        """
        () => {
            const headings = Array.from(document.querySelectorAll(".ren-data-grid__row-heading"))
                // The scrolling section has a copy of the heading row's, beneath the frozen one.
                .filter(heading => !heading.matches(".ren-data-grid__frozen-left-section > .ren-r-0"))
                .map(heading => heading.getBoundingClientRect())
                .sort((a, b) => a.top - b.top);
            const spacings = headings.slice(1).map((rect, i) => Math.round(rect.top - headings[i].top));
            return spacings.concat(Math.round(headings.at(-1).height) - 2);
        }
        """);

    [TestMethod("heading-row-height and totals-row-height override row-height for those rows only")]
    public async Task OverridesForHeadingAndTotalsRows()
    {
        await Ren.OpenAsync(OverridesFixture);

        Expect((await RowSpacingsAsync()).Take(4).ToArray()).ToEqual(new[] { 60, 30, 30, 30 });

        await Page.Locator(Viewport).First.EvaluateAsync("viewport => { viewport.scrollTop = 1e6; }");
        await Task.Delay(300);

        var spacings = await RowSpacingsAsync();

        // The last row, then the totals row.
        Expect(spacings.TakeLast(2).ToArray()).ToEqual(new[] { 30, 50 });

        var offsets = await LastRowOffsetsAsync();

        Expect(offsets[0] > -3).ToBe(true);
        Expect(Math.Round(offsets[1])).ToBe(0.0);
    }

    [TestMethod("the overrides work without a row height, and with the totals row at the top")]
    public async Task OverridesWithTotalsRowAtTheTop()
    {
        await Ren.OpenAsync("row-height-overrides-top.html");

        Expect((await RowSpacingsAsync()).Take(4).ToArray()).ToEqual(new[] { 40, 50, 22, 22 });

        await Page.Locator(Viewport).First.EvaluateAsync("viewport => { viewport.scrollTop = 1e6; }");
        await Task.Delay(300);

        Expect((await LastRowOffsetsAsync())[0] > -3).ToBe(true);
    }

    [TestMethod("a fixed totals row with its own height stays at the bottom, clear of the last row")]
    public async Task OverrideForFixedTotalsRow()
    {
        await Ren.OpenAsync("row-height-overrides-bottom-fixed.html");

        async Task<double> TotalsRowGapAsync() => await Page.EvaluateAsync<double>(
            """
            () => {
                const viewport = document.querySelector(".ren-grid-set__viewport");
                const bottom = Math.max(...Array.from(viewport.querySelectorAll(".ren-data-grid__cell--group"))
                    .filter(cell => cell.offsetWidth)
                    .map(cell => cell.getBoundingClientRect().bottom));
                return viewport.getBoundingClientRect().top + viewport.clientHeight - bottom;
            }
            """);

        Expect((await RowSpacingsAsync()).Take(3).ToArray()).ToEqual(new[] { 22, 40, 40 });

        var gapAtTop = await TotalsRowGapAsync();

        await Page.Locator(Viewport).First.EvaluateAsync("viewport => { viewport.scrollTop = 1e6; }");
        await Task.Delay(300);

        Expect(Math.Round(await TotalsRowGapAsync())).ToBe(Math.Round(gapAtTop));
        Expect(Math.Abs(gapAtTop) < 3).ToBe(true);
        Expect((await RowSpacingsAsync()).TakeLast(2).ElementAt(0) >= 38).ToBe(true);
    }

    [TestMethod("changing a height keeps the same row at the top, beneath the heading row")]
    public async Task ChangingAnOverrideKeepsTheTopRow()
    {
        await Ren.OpenAsync(OverridesFixture);

        // 20 rows down.
        await Page.Locator(Viewport).First.EvaluateAsync("viewport => { viewport.scrollTop = 600; }");
        await Task.Delay(300);

        async Task SetHeightAsync(string setting, int height)
        {
            await Page.EvaluateAsync(
                """
                ([setting, height]) => {
                    const grid = Ren.VisualisationCollection.getVisualisations("GridSet")[0];
                    grid[setting] = Number(height);
                    Ren.VisualisationSettingsSynchroniser.commitChange(grid);
                }
                """,
                new[] { setting, height.ToString() });
            await Task.Delay(300);
        }

        await SetHeightAsync("headingRowHeight", 100);
        Expect(await ScrollTopAsync()).ToBe(600);

        await SetHeightAsync("rowHeight", 40);
        Expect(await ScrollTopAsync()).ToBe(800);
    }

    // The number of cells and row headings of other rows drawn over the first data row.
    private Task<int> OverlapsOfFirstRowAsync() => Page.EvaluateAsync<int>(
        """
        () => {
            const first = Array.from(document.querySelectorAll(".ren-data-grid__cell.ren-r-1"))
                .find(cell => cell.offsetWidth)
                .getBoundingClientRect();
            return Array.from(document.querySelectorAll(".ren-data-grid__cell, .ren-data-grid__row-heading"))
                .filter(element => !element.classList.contains("ren-r-1") && element.offsetWidth)
                .map(element => element.getBoundingClientRect())
                // Rows overlap their neighbours' borders by 2 pixels.
                .filter(rect => rect.bottom > first.top + 3 && rect.top < first.bottom - 3)
                .length;
        }
        """);

    [TestMethod("rows out of view don't show beneath a heading row shorter than them")]
    public async Task ShortHeadingRowHidesRowsOutOfView()
    {
        // Rows 44 pixels high, beneath a heading row of 22, without the strip of column headings,
        // which would cover some of the gap.
        await Ren.OpenAsync("row-height-short-heading.html");

        var viewport = Page.Locator(Viewport).First;

        // Leaves rows from further down in the page.
        await viewport.EvaluateAsync("viewport => { viewport.scrollTop = 1500; }");
        await Task.Delay(300);
        await viewport.EvaluateAsync("viewport => { viewport.scrollTop = 0; }");
        await Task.Delay(300);

        Expect(await OverlapsOfFirstRowAsync()).ToBe(0);
    }

    [TestMethod("a totals row that isn't shown doesn't show beneath a shorter heading row")]
    public async Task ShortHeadingRowHidesUnshownTotalsRow()
    {
        await Ren.OpenAsync("row-height-overrides-bottom-fixed.html");

        await Page.EvaluateAsync(
            """
            () => Ren.VisualisationCollection.getVisualisations("GridSet")[0]
                .instance.dataGrids[0].dataGroupingSettings.sortFilterGroup
                .setTotalsRowPosition(Ren.DataGridTotalsRowPositionEnum.None)
            """);
        await Task.Delay(300);

        Expect(await OverlapsOfFirstRowAsync()).ToBe(0);
    }
}
