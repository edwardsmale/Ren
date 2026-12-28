using Microsoft.Playwright;

namespace Ren.Client.Tests.Browser;

// A grid's gridlines, alternate row backgrounds and clicked row highlight, from their dialogs on the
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

    [TestMethod("the gridlines dialog hides the gridlines and sets their colour, which is saved")]
    public async Task GridlinesDialog()
    {
        await Ren.OpenAsync(Fixture);
        Task<string> BorderAsync() => CellStyleAsync("Name", 4, "borderLeftColor");
        Task<string> TopAsync() => CellStyleAsync("Name", 4, "borderTopColor");
        var original = await BorderAsync();

        await OpenDialogAsync("gridlines");
        await Expect(Input("grid-colours-enable")).ToBeCheckedAsync();
        await Input("gridline-colour").FillAsync("#010101");
        await Poll(BorderAsync).ToBe(First);
        await Poll(TopAsync).ToBe(First);

        await Input("grid-colours-enable").UncheckAsync();
        await Poll(BorderAsync).ToBe(Transparent);
        await Poll(TopAsync).ToBe(Transparent);
        await Expect(Input("gridline-colour")).ToBeDisabledAsync();
        await CloseDialogAsync();

        await Ren.OpenWithSettingsAsync(Fixture, await Ren.SavedSettingsAsync());
        await Poll(BorderAsync).ToBe(Transparent);

        await OpenDialogAsync("gridlines");
        await Input("grid-colours-enable").CheckAsync();
        await Poll(BorderAsync).ToBe(First);
        await Input("gridline-colour-clear").ClickAsync();
        await Poll(BorderAsync).ToBe(original);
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
