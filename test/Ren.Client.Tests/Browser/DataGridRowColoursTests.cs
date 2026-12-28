using Microsoft.Playwright;

namespace Ren.Client.Tests.Browser;

// A grid's gridlines, alternate row backgrounds and hovered and clicked rows' highlights, from their dialogs on the
// Layout menu, its markup and the report settings.
[TestClass]
public class DataGridRowColoursTests : BrowserTest
{
    private const string Fixture = "ported/SortCalcFunctionTest01.html";

    // The same data, grouped by Id.
    private const string GroupedFixture = "ported/SortCalcFunctionTest02.html";

    private const string MarkupFixture = "row-colours.html";

    private const string White = "rgb(255, 255, 255)";
    private const string First = "rgb(1, 1, 1)";
    private const string Second = "rgb(2, 2, 2)";
    private const string Clicked = "rgb(3, 3, 3)";
    private const string Transparent = "rgba(0, 0, 0, 0)";

    private ILocator Input(string name) => Page.Locator(".qa-ren-" + name);

    private Task OpenDialogAsync(string id) =>
        Ren.Report.ChooseFromCellMenuAsync("Name", 2, "#layout-menu", "#layout-" + id);

    private Task CloseDialogAsync() => Page.Locator(".qa-ren-grid-colours-ok").ClickAsync();

    // Moves the mouse off the grid, and the selection off the rows being looked at.
    private Task LeaveGridAsync() => Page.Mouse.MoveAsync(1200, 700);

    private async Task<string> CellStyleAsync(string heading, int row, string property) =>
        await Page.Locator(await Ren.Report.CellSelectorAsync(heading, row)).First
            .EvaluateAsync<string>("(element, property) => getComputedStyle(element)[property]", property);

    private Task ExpectBackgroundAsync(int row, string expected, string heading = "Name") =>
        Poll(() => CellStyleAsync(heading, row, "backgroundColor")).ToBe(expected);

    private async Task SetAlternateBackgroundsAsync()
    {
        await OpenDialogAsync("alternate-row-backgrounds");
        await Input("alternate-row-first").FillAsync("#010101");
        await Input("alternate-row-second").FillAsync("#020202");
        await Page.Keyboard.PressAsync("Enter");
        await Expect(Input("alternate-row-first")).ToHaveCountAsync(0);
        await LeaveGridAsync();
    }

    private Task SetSettingsAsync(string settings) => Page.EvaluateAsync(
        $$"""
        () => {
            const grid = window.Ren.VisualisationCollection.getVisualisations()
                .find(visualisation => visualisation.visualisationTypeName === "GridSet");
            window.Ren.DataGridRowColours.setSettings(grid, {{settings}});
        }
        """);

    // The colours of the borders of a cell, as "top right bottom left", with "-" for the hidden.
    private async Task<string> BordersAsync(string heading, int row) =>
        await Page.Locator(await Ren.Report.CellSelectorAsync(heading, row)).First.EvaluateAsync<string>(
            """
            element => ["Top", "Right", "Bottom", "Left"].map(side => {
                const style = getComputedStyle(element);
                const isHidden = parseFloat(style[`border${side}Width`]) === 0 ||
                    style[`border${side}Color`] === "rgba(0, 0, 0, 0)";
                return isHidden ? "-" : style[`border${side}Color`].replace(/rgb|[() ]/g, "");
            }).join(" ")
            """);

    private Task ExpectBordersAsync(string heading, int row, string expected) =>
        Poll(() => BordersAsync(heading, row)).ToBe(expected);

    [TestMethod("the gridlines dialog hides the lines in each direction and sets their colour, which is saved")]
    public async Task GridlinesDialog()
    {
        await Ren.OpenAsync(Fixture);
        var original = await BordersAsync("Id", 4);

        await OpenDialogAsync("gridlines");
        await Expect(Input("gridlines-vertical")).ToBeCheckedAsync();
        await Expect(Input("gridlines-horizontal")).ToBeCheckedAsync();
        await Expect(Input("gridlines-heading")).ToBeCheckedAsync();
        await Input("gridline-colour").FillAsync("#010101");
        await ExpectBordersAsync("Id", 4, "1,1,1 - 1,1,1 1,1,1");

        await Input("gridlines-vertical").UncheckAsync();
        await ExpectBordersAsync("Id", 4, "1,1,1 - 1,1,1 -");
        await Input("gridlines-horizontal").UncheckAsync();
        await ExpectBordersAsync("Id", 4, "- - - -");
        await Expect(Input("gridlines-heading")).Not.ToBeCheckedAsync();
        await Expect(Input("gridline-colour")).ToBeDisabledAsync();

        await Input("gridlines-vertical").CheckAsync();
        await ExpectBordersAsync("Id", 4, "- - - 1,1,1");
        await CloseDialogAsync();

        await Ren.OpenWithSettingsAsync(Fixture, await Ren.SavedSettingsAsync());
        await ExpectBordersAsync("Id", 4, "- - - 1,1,1");

        await OpenDialogAsync("gridlines");
        await Page.Locator(".qa-ren-grid-colours-reset").ClickAsync();
        await ExpectBordersAsync("Id", 4, original);
    }

    // With and without the strips of headings, and with simple column headings.
    [TestMethod("with no gridlines the grid has no edges, and can have a line under its headings only")]
    [DataRow(Fixture, "{}")]
    [DataRow(Fixture, "{ showRowAndColumnHeadings: false }")]
    [DataRow("simple-column-headings.html", "{}")]
    [DataRow(GroupedFixture, "{ showRowAndColumnHeadings: false }")]
    public async Task HeadingGridline(string fixture, string settings)
    {
        await Ren.OpenAsync(fixture);
        await SetSettingsAsync(settings);
        await SetSettingsAsync("{ showGridlines: false, showHeadingGridline: false }");
        await LeaveGridAsync();

        async Task ExpectNoneAsync(int firstRow)
        {
            // Every cell shown, by row, but for the line above the totals.
            await Poll(() => Page.EvaluateAsync<string>(
                """
                firstRow => Array.from(document.querySelectorAll(
                    ".ren-data-grid__cell, .ren-data-grid__group-ctrls"))
                    .filter(cell => cell.offsetWidth && cell.offsetTop >= 0)
                    .filter(cell => firstRow === 0 || !cell.classList.contains("ren-r-0"))
                    .flatMap(cell => ["Top", "Right", "Bottom", "Left"].filter(side => {
                        const style = getComputedStyle(cell);
                        return parseFloat(style[`border${side}Width`]) &&
                            style[`border${side}Color`] !== "rgba(0, 0, 0, 0)" &&
                            !(side === "Top" && style[`border${side}Color`] === "rgb(187, 187, 187)");
                    }).map(side => cell.className + " " + side)).join("; ")
                """, firstRow)).ToBe("");
        }

        // Whether the bottom pixel of a heading is its own, rather than the row's beneath it.
        async Task ExpectHeadingOnTopAsync() => Expect(
            await Page.Locator(await Ren.Report.CellSelectorAsync("Name", 1)).First.EvaluateAsync<bool>(
                """
                heading => {
                    const { left, bottom } = heading.getBoundingClientRect();
                    return heading.contains(document.elementFromPoint(left + 20, bottom - 0.5));
                }
                """)).ToBe(true);

        await ExpectNoneAsync(0);
        await ExpectHeadingOnTopAsync();

        await SetSettingsAsync("{ showHeadingGridline: true, gridlineColour: '#010101' }");
        await ExpectBordersAsync("Id", 1, "- - 1,1,1 -");
        await ExpectBordersAsync("Name", 1, "- - 1,1,1 -");
        await ExpectNoneAsync(1);
        await ExpectHeadingOnTopAsync();

        // Even a see-through border between the columns would leave gaps in the line.
        Expect(await CellStyleAsync("Name", 1, "borderLeftWidth")).ToBe("0px");
        Expect(await CellStyleAsync("Name", 1, "borderRightWidth")).ToBe("0px");

        // Simple column headings have a line unless it is turned off.
        await SetSettingsAsync("{ showHeadingGridline: null, gridlineColour: null }");
        var isSimple = fixture.StartsWith("simple");
        await ExpectBordersAsync("Name", 1, isSimple ? "- - 227,230,238 -" : "- - - -");
        if (isSimple) await ExpectHeadingOnTopAsync();
    }

    [TestMethod("the line under the headings goes across the top of the groups' expand buttons too")]
    [DataRow("true", "rgb(1, 1, 1)")]
    [DataRow("false", Transparent)]
    public async Task HeadingGridlineBesideGroups(string isShown, string expected)
    {
        await Ren.OpenAsync(GroupedFixture);

        foreach (var isHorizontalShown in new[] { "true", "false" })
        {
            await SetSettingsAsync(
                "{ showRowAndColumnHeadings: false, showVerticalGridlines: false, gridlineColour: '#010101', " +
                $"showHorizontalGridlines: {isHorizontalShown}, showHeadingGridline: {isShown} }}");

            // The bottom border of what is on top above the first group's button, level with the
            // bottom of the headings.
            await Poll(() => Page.EvaluateAsync<string>(
                """
                () => {
                    const { bottom } = Array.from(document.querySelectorAll(".ren-data-grid__cell.ren-h.ren-r-0"))
                        .find(heading => heading.offsetWidth)
                        .getBoundingClientRect();
                    const { left } = document.querySelector(".ren-data-grid__group-ctrls")
                        .getBoundingClientRect();
                    const element = document.elementFromPoint(left + 5, bottom - 0.5);
                    return element.className + " " + getComputedStyle(element).borderBottomColor;
                }
                """)).ToBe("ren-data-grid__frozen-top-left-section " + expected);
        }
    }

    [TestMethod("columns can still be resized with their gridlines hidden")]
    public async Task ResizeWithoutGridlines()
    {
        await Ren.OpenAsync(Fixture);
        await SetSettingsAsync("{ showVerticalGridlines: false }");
        await ExpectBordersAsync("Id", 4, "232,232,232 - 232,232,232 -");

        var cell = Page.Locator(await Ren.Report.CellSelectorAsync("Id", 4)).First;
        var box = (await cell.BoundingBoxAsync())!;
        await Page.Mouse.MoveAsync(box.X + box.Width, box.Y + 5);
        await Page.Mouse.DownAsync();
        await Page.Mouse.MoveAsync(box.X + box.Width + 3, box.Y + 5);
        await Page.Mouse.MoveAsync(box.X + box.Width + 40, box.Y + 5, new() { Steps = 10 });
        await Page.Mouse.UpAsync();
        await Poll(async () => (await cell.BoundingBoxAsync())!.Width > box.Width + 30).ToBe(true);
    }

    [TestMethod("the hovered row's dialog sets its colour, or turns it off, which is saved")]
    public async Task HoveredRowDialog()
    {
        await Ren.OpenAsync(Fixture);
        async Task HoverAsync()
        {
            await LeaveGridAsync();
            await Page.Locator(await Ren.Report.CellSelectorAsync("Name", 4)).HoverAsync();
        }

        await Ren.Report.ChooseFromCellMenuAsync(
            "Name", 2, "#layout-menu", "#layout-highlight", "#layout-highlight-hovered-row");
        await Input("hovered-row").FillAsync("#030303");
        await Page.Keyboard.PressAsync("Enter");
        await Expect(Input("hovered-row")).ToHaveCountAsync(0);
        await HoverAsync();
        await ExpectBackgroundAsync(4, Clicked);

        // So that it can be read.
        Expect(await CellStyleAsync("Name", 4, "color")).ToBe(White);

        await Ren.OpenWithSettingsAsync(Fixture, await Ren.SavedSettingsAsync());
        await HoverAsync();
        await ExpectBackgroundAsync(4, Clicked);

        await SetSettingsAsync("{ highlightHoveredRow: false }");
        await HoverAsync();
        await ExpectBackgroundAsync(4, White);
    }

    [TestMethod("data rows alternate where there are no groupings, and either colour can be unset")]
    public async Task AlternateDataRows()
    {
        await Ren.OpenAsync(Fixture);
        await SetAlternateBackgroundsAsync();
        await ExpectBackgroundAsync(3, Second);
        await ExpectBackgroundAsync(4, First);
        await ExpectBackgroundAsync(5, Second);

        await Ren.OpenWithSettingsAsync(Fixture, await Ren.SavedSettingsAsync());
        await ExpectBackgroundAsync(3, Second);

        await OpenDialogAsync("alternate-row-backgrounds");
        await Input("alternate-row-first-clear").ClickAsync();
        await ExpectBackgroundAsync(4, White);
        await ExpectBackgroundAsync(3, Second);

        await Page.Locator(".qa-ren-grid-colours-reset").ClickAsync();
        await ExpectBackgroundAsync(3, White);
    }

    // The headings are row 1, and each of the two groups has three data rows.
    [TestMethod("only the second-to-outermost grouping's rows alternate, whatever is expanded")]
    public async Task InnerRowsDontAlternate()
    {
        await Ren.OpenAsync(GroupedFixture);
        await Ren.Report.ExpandCollapseGroupAsync(2);
        var inner = await CellStyleAsync("Name", 3, "backgroundColor");
        await Ren.Report.ExpandCollapseGroupAsync(2);

        await SetSettingsAsync("{ alternateRowBackgrounds: { first: '#010101', second: '#020202' } }");
        await ExpectBackgroundAsync(2, First);
        await ExpectBackgroundAsync(3, Second);

        await Ren.Report.ExpandCollapseGroupAsync(2);
        await LeaveGridAsync();
        await ExpectBackgroundAsync(2, First);
        await ExpectBackgroundAsync(3, inner);
        await ExpectBackgroundAsync(5, inner);
        await ExpectBackgroundAsync(6, Second);
    }

    [TestMethod("the last row clicked is highlighted, inside a group or not, and stays so when sorted")]
    public async Task ClickedRow()
    {
        await Ren.OpenAsync(GroupedFixture);
        await Ren.Report.ExpandCollapseGroupAsync(2);
        await SetSettingsAsync(
            "{ alternateRowBackgrounds: { first: '#010101', second: '#020202' }, clickedRowBackground: '#030303' }");
        var inner = await CellStyleAsync("Name", 3, "backgroundColor");

        // The clicked cell itself is selected, so another in its row is looked at.
        await Page.Locator(await Ren.Report.CellSelectorAsync("Id", 3)).ClickAsync();
        await LeaveGridAsync();
        await ExpectBackgroundAsync(3, Clicked);
        await ExpectBackgroundAsync(2, First);

        var clickedRow = await Ren.Report.CellSelectorAsync("Name", 6);
        await Page.Locator(await Ren.Report.CellSelectorAsync("Id", 6)).ClickAsync();
        await LeaveGridAsync();
        await ExpectBackgroundAsync(6, Clicked);
        await ExpectBackgroundAsync(3, inner);

        // The same group's row, wherever it now is.
        var top = (await Page.Locator(clickedRow).BoundingBoxAsync())!.Y;
        await Page.EvaluateAsync(
            """
            () => {
                const grid = window.Ren.DataGroupingSettingsCollection.entries[0];
                grid.sortFilterGroup.sort(1, -1, true);
            }
            """);
        await Poll(async () => (await Page.Locator(clickedRow).BoundingBoxAsync())!.Y == top).ToBe(false);
        await LeaveGridAsync();
        await Poll(() => Page.Locator(clickedRow).EvaluateAsync<string>("cell => getComputedStyle(cell).backgroundColor"))
            .ToBe(Clicked);
        await ExpectBackgroundAsync(3, Second);
    }

    [TestMethod("the clicked row's dialog highlights the row it was opened from, which can be unset")]
    public async Task ClickedRowDialog()
    {
        await Ren.OpenAsync(Fixture);

        // With the mouse, as the menu helper's right-click has no press.
        await Page.Locator(await Ren.Report.CellSelectorAsync("Name", 2))
            .ClickAsync(new() { Button = MouseButton.Right });
        await Page.Locator("#layout-menu").HoverAsync();
        await Page.Locator("#layout-highlight").HoverAsync();
        await Page.Locator("#layout-highlight-clicked-row").ClickAsync();
        await Input("clicked-row").FillAsync("#030303");
        await LeaveGridAsync();
        await ExpectBackgroundAsync(2, Clicked, "Id");

        await Input("clicked-row-clear").ClickAsync();
        await ExpectBackgroundAsync(2, White, "Id");
        await Input("clicked-row").FillAsync("#030303");
        await CloseDialogAsync();

        await Ren.OpenWithSettingsAsync(Fixture, await Ren.SavedSettingsAsync());
        await Page.Locator(await Ren.Report.CellSelectorAsync("Name", 3)).ClickAsync();
        await LeaveGridAsync();
        await ExpectBackgroundAsync(3, Clicked, "Id");
    }

    [TestMethod("selecting more than one cell unhighlights the clicked row, until one is clicked again")]
    public async Task SelectingSeveralCellsUnhighlightsTheClickedRow()
    {
        await Ren.OpenAsync(Fixture);
        await SetSettingsAsync("{ clickedRowBackground: '#030303' }");

        async Task<ILocator> CellAsync(string heading, int row) =>
            Page.Locator(await Ren.Report.CellSelectorAsync(heading, row)).First;

        // Only the Id column is selected in, so the Name column shows the rows' own backgrounds.
        async Task ExpectHighlightedAsync(int? expected)
        {
            await LeaveGridAsync();
            await Page.WaitForTimeoutAsync(100); // For a highlight that shouldn't be there to show.

            for (var row = 2; row <= 6; row++)
            {
                await ExpectBackgroundAsync(row, row == expected ? Clicked : White);
            }
        }

        async Task ClickAsync(int row, params KeyboardModifier[] modifiers) =>
            await (await CellAsync("Id", row)).ClickAsync(new() { Modifiers = modifiers });

        await ClickAsync(3);
        await ExpectHighlightedAsync(3);

        // By dragging.
        await (await CellAsync("Id", 3)).HoverAsync();
        await Page.Mouse.DownAsync();
        await (await CellAsync("Id", 5)).HoverAsync();
        await ExpectBackgroundAsync(3, White);
        await Page.Mouse.UpAsync();
        await ExpectHighlightedAsync(null);

        // Right-clicking one of them leaves them selected.
        await (await CellAsync("Id", 4)).ClickAsync(new() { Button = MouseButton.Right });
        await Page.Keyboard.PressAsync("Escape");
        await ExpectHighlightedAsync(null);

        // Right-clicking another cell selects it alone.
        await (await CellAsync("Id", 6)).ClickAsync(new() { Button = MouseButton.Right });
        await Page.Keyboard.PressAsync("Escape");
        await ExpectHighlightedAsync(6);

        await ClickAsync(3);
        await ExpectHighlightedAsync(3);
        await ClickAsync(5, KeyboardModifier.Control);
        await ExpectHighlightedAsync(null);

        await ClickAsync(3);
        await ExpectHighlightedAsync(3);
        await ClickAsync(5, KeyboardModifier.Shift);
        await ExpectHighlightedAsync(null);

        await ClickAsync(3);
        await ExpectHighlightedAsync(3);
        await Page.Locator(".ren-data-grid__column-heading[title='Id']").ClickAsync();
        await ExpectHighlightedAsync(null);

        await ClickAsync(3);
        await ExpectHighlightedAsync(3);
    }

    [TestMethod("the clicked row's highlight shows over the hovered row's, until it is unset")]
    public async Task ClickedRowOutranksHoveredRow()
    {
        const string hovered = "rgb(255, 239, 254)";

        await Ren.OpenAsync(Fixture);
        await SetSettingsAsync("{ clickedRowBackground: '#030303' }");

        await Page.Locator(await Ren.Report.CellSelectorAsync("Id", 3)).HoverAsync();
        await ExpectBackgroundAsync(3, hovered);

        // Without the mouse moving off the row.
        await Page.Mouse.DownAsync();
        await Page.Mouse.UpAsync();
        await ExpectBackgroundAsync(3, Clicked);
        await ExpectBackgroundAsync(3, "rgb(223, 223, 223)", "Id");

        await Page.Locator(await Ren.Report.CellSelectorAsync("Name", 4)).HoverAsync();
        await ExpectBackgroundAsync(4, hovered);
        await ExpectBackgroundAsync(3, Clicked);

        await Page.Locator(await Ren.Report.CellSelectorAsync("Name", 3)).HoverAsync();
        await ExpectBackgroundAsync(4, White);
        await ExpectBackgroundAsync(3, Clicked);

        await SetSettingsAsync("{ clickedRowBackground: null }");
        await ExpectBackgroundAsync(3, hovered);
    }

    [TestMethod("cells coloured by style functions keep their colours")]
    public async Task StyledCells()
    {
        // Group B's Sales cell is half red.
        await Ren.OpenAsync("ported/StyleFunctionTest01.html");
        await SetSettingsAsync(
            "{ alternateRowBackgrounds: { first: '#010101', second: '#020202' }, clickedRowBackground: '#030303' }");
        await ExpectBackgroundAsync(3, Second, "Category");
        await ExpectBackgroundAsync(3, "rgba(255, 0, 0, 0.5)", "Sales");

        await Page.Locator(await Ren.Report.CellSelectorAsync("Category", 3)).ClickAsync();
        await Page.Locator(await Ren.Report.CellSelectorAsync("Category", 4)).ClickAsync();
        await LeaveGridAsync();
        await ExpectBackgroundAsync(4, "rgb(255, 255, 0)", "Sales");
    }

    [TestMethod("the hovered row and the selection show over the row backgrounds")]
    public async Task OtherColoursTakePrecedence()
    {
        await Ren.OpenAsync(Fixture);
        await SetSettingsAsync(
            "{ alternateRowBackgrounds: { first: '#010101', second: '#020202' }, clickedRowBackground: '#030303' }");
        await LeaveGridAsync();
        await ExpectBackgroundAsync(4, First);

        await Page.Locator(await Ren.Report.CellSelectorAsync("Id", 4)).HoverAsync();
        await ExpectBackgroundAsync(4, "rgb(255, 239, 254)");

        await Page.Locator(await Ren.Report.CellSelectorAsync("Id", 4)).ClickAsync();
        await LeaveGridAsync();
        await ExpectBackgroundAsync(4, Clicked);
        await ExpectBackgroundAsync(4, "rgb(223, 223, 223)", "Id");

        // The whole row and the whole column.
        await Page.Locator(".ren-data-grid__row-heading").Filter(new() { Visible = true }).Nth(4).ClickAsync();
        await LeaveGridAsync();
        await Page.Locator(".ren-data-grid__column-heading[title='Name']").ClickAsync();
        await LeaveGridAsync();
        await ExpectBackgroundAsync(3, "rgb(223, 223, 223)");
        await ExpectBackgroundAsync(4, "rgb(223, 223, 223)");
    }

    [TestMethod("the markup's settings are used")]
    public async Task Markup()
    {
        await Ren.OpenAsync(MarkupFixture);
        await LeaveGridAsync();
        await ExpectBackgroundAsync(2, White);
        await ExpectBackgroundAsync(3, "rgb(1, 2, 3)");
        await Poll(() => CellStyleAsync("Name", 3, "borderLeftColor")).ToBe(Transparent);

        await Page.Locator(await Ren.Report.CellSelectorAsync("Id", 3)).ClickAsync();
        await LeaveGridAsync();
        await ExpectBackgroundAsync(3, "rgb(4, 5, 6)");
    }
}
