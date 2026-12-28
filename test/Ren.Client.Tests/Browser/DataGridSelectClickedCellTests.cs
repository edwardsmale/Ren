using Microsoft.Playwright;

namespace Ren.Client.Tests.Browser;

// A grid's "Select clicked cell" setting, without which clicking a cell only clears the selection.
[TestClass]
public class DataGridSelectClickedCellTests : BrowserTest
{
    private const string OnFixture = "ported/SortCalcFunctionTest01.html";
    private const string OffFixture = "select-clicked-cell-off.html";

    private async Task<ILocator> CellAsync(string heading, int row) =>
        Page.Locator(await Ren.Report.CellSelectorAsync(heading, row)).First;

    private async Task ClickAsync(string heading, int row, params KeyboardModifier[] modifiers) =>
        await (await CellAsync(heading, row)).ClickAsync(new() { Modifiers = modifiers });

    // How many cells are selected, once the mouse is off the grid and nothing more is to change.
    private async Task ExpectSelectedCountAsync(int expected)
    {
        await Page.Mouse.MoveAsync(1200, 700);
        await Page.WaitForTimeoutAsync(100);
        await Poll(SelectedCountAsync).ToBe(expected);
    }

    private Task<int> SelectedCountAsync() => Page.EvaluateAsync<int>(
        """
        () => Array.from(document.querySelectorAll(".ren-data-grid__cell"))
            .filter(cell => cell.offsetWidth > 0 &&
                getComputedStyle(cell).backgroundColor === "rgb(223, 223, 223)").length
        """);

    [TestMethod("clicking a cell clears the selection when it is off, and dragging still selects")]
    public async Task ClickingClearsTheSelection()
    {
        await Ren.OpenAsync(OffFixture);

        // Not even while the mouse is down.
        await (await CellAsync("Id", 3)).HoverAsync();
        await Page.Mouse.DownAsync();
        await Page.WaitForTimeoutAsync(100);
        Expect(await SelectedCountAsync()).ToBe(0);
        await Page.Mouse.UpAsync();
        await ExpectSelectedCountAsync(0);

        await (await CellAsync("Id", 3)).HoverAsync();
        await Page.Mouse.DownAsync();
        await (await CellAsync("Name", 5)).HoverAsync();
        await Page.Mouse.UpAsync();
        await ExpectSelectedCountAsync(6);

        // Inside the selection, then outside another.
        await ClickAsync("Id", 4);
        await ExpectSelectedCountAsync(0);

        await ClickAsync("Id", 5, KeyboardModifier.Shift);
        await ExpectSelectedCountAsync(2);
        await ClickAsync("Name", 7);
        await ExpectSelectedCountAsync(0);

        // Dragging away and back again is a click.
        await (await CellAsync("Id", 3)).HoverAsync();
        await Page.Mouse.DownAsync();
        await (await CellAsync("Id", 4)).HoverAsync();
        await (await CellAsync("Id", 3)).HoverAsync();
        await Page.Mouse.UpAsync();
        await ExpectSelectedCountAsync(0);

        // Moving over the grid after a click doesn't select.
        await ClickAsync("Id", 3);
        await (await CellAsync("Id", 5)).HoverAsync();
        await ExpectSelectedCountAsync(0);

        await ClickAsync("Id", 3, KeyboardModifier.Control);
        await ClickAsync("Id", 5, KeyboardModifier.Control);
        await ExpectSelectedCountAsync(2);
    }

    [TestMethod("the clicked row is still highlighted when it is off")]
    public async Task ClickedRowIsHighlighted()
    {
        await Ren.OpenAsync(OffFixture);
        await Page.EvaluateAsync(
            """
            () => window.Ren.DataGridRowColours.setSettings(
                window.Ren.VisualisationCollection.getVisualisations()
                    .find(visualisation => visualisation.visualisationTypeName === "GridSet"),
                { clickedRowBackground: "#030303" })
            """);

        await ClickAsync("Id", 3);
        await Expect(await CellAsync("Id", 3)).ToHaveCSSAsync("background-color", "rgb(3, 3, 3)");
        await Expect(await CellAsync("Name", 3)).ToHaveCSSAsync("background-color", "rgb(3, 3, 3)");
    }

    [TestMethod("the Layout menu turns it off and on, which is saved")]
    public async Task LayoutMenuToggles()
    {
        await Ren.OpenAsync(OnFixture);
        await ClickAsync("Id", 3);
        await ExpectSelectedCountAsync(1);

        await ToggleAsync();
        await ClickAsync("Id", 3);
        await ExpectSelectedCountAsync(0);

        await Ren.OpenWithSettingsAsync(OnFixture, await Ren.SavedSettingsAsync());
        await ClickAsync("Id", 3);
        await ExpectSelectedCountAsync(0);

        await ToggleAsync();
        await ClickAsync("Id", 3);
        await ExpectSelectedCountAsync(1);
    }

    private Task ToggleAsync() =>
        Ren.Report.ChooseFromCellMenuAsync("Name", 5, "#layout-menu", "#layout-select-clicked-cell");
}
