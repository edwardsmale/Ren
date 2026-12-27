using Microsoft.Playwright;

namespace Ren.Client.Tests.Browser;

// The "Cell alignment..." and "Heading alignment..." dialogs, which align a grid's cells and column
// headings, and pad them on the side they're aligned to, as their settings are changed.
[TestClass]
public class DataGridAlignmentTests : BrowserTest
{
    private const string Fixture = "ported/SortCalcFunctionTest01.html";

    // The same data, grouped by Id.
    private const string GroupedFixture = "ported/SortCalcFunctionTest02.html";

    private const string SortByHeadingClickFixture = "sort-by-heading-click.html";

    private ILocator Button(string name) => Page.Locator(".qa-ren-alignment-" + name);

    private ILocator PaddingInput => Page.Locator(".qa-ren-alignment-padding-input");

    private ILocator PaddingSlider => Page.Locator(".qa-ren-alignment-padding-slider");

    private ILocator HeaderCell(string heading) =>
        Page.Locator(".ren-data-grid__cell.ren-h.ren-r-0").Filter(new() { HasText = heading }).First;

    private async Task<ILocator> CellAsync(string heading, int row) =>
        Page.Locator(await Ren.Report.CellSelectorAsync(heading, row)).First;

    private static Task<string> StyleAsync(ILocator element) => element.EvaluateAsync<string>(
        """
        element => {
            const { textAlign, paddingLeft, paddingRight } = getComputedStyle(element);
            return [textAlign, paddingLeft, paddingRight].join(" ");
        }
        """);

    // An element's alignment, and its left and right padding.
    private static Task ExpectStyleAsync(ILocator element, string expected) =>
        Poll(() => StyleAsync(element)).ToBe(expected);

    private Task OpenCellAlignmentAsync(string heading, int row) =>
        Ren.Report.ChooseFromCellMenuAsync(heading, row, "#cell-alignment");

    private Task DragPaddingToAsync(int padding) => PaddingSlider.EvaluateAsync(
        "(slider, padding) => { slider.value = padding; slider.dispatchEvent(new Event('input')); }", padding);

    [TestMethod("the cell dialog aligns and pads a column's cells as it is changed, which is saved")]
    public async Task CellDialogUpdatesTheGridLive()
    {
        await Ren.OpenAsync(Fixture);

        var cell = await CellAsync("Name", 2);
        var original = await StyleAsync(cell);
        var width = (await cell.BoundingBoxAsync())!.Width;

        Expect(original).ToBe("start 4px 4px");

        await OpenCellAlignmentAsync("Name", 2);
        await Expect(Button("left")).ToHaveAttributeAsync("aria-pressed", "true");

        await DragPaddingToAsync(10);
        await ExpectStyleAsync(cell, "left 14px 4px");
        await Expect(PaddingInput).ToHaveValueAsync("10");

        await Button("right").ClickAsync();
        await ExpectStyleAsync(cell, "right 4px 14px");
        await ExpectStyleAsync(await CellAsync("Name", 3), "right 4px 14px");

        await Button("centre").ClickAsync();
        await ExpectStyleAsync(cell, "center 4px 4px");
        await Expect(PaddingSlider).ToBeDisabledAsync();

        await Button("right").ClickAsync();
        await PaddingInput.FillAsync("20");
        await ExpectStyleAsync(cell, "right 4px 24px");

        // The other column, the heading and the column's width are left alone.
        await ExpectStyleAsync(await CellAsync("Id", 2), "start 4px 4px");
        Expect((await StyleAsync(HeaderCell("Name"))).StartsWith("start")).ToBe(true);
        Expect((await cell.BoundingBoxAsync())!.Width).ToBe(width);

        await Page.Locator(".qa-ren-alignment-ok").ClickAsync();
        await Expect(PaddingInput).ToHaveCountAsync(0);

        await Ren.OpenWithSettingsAsync(Fixture, await Ren.SavedSettingsAsync());

        cell = await CellAsync("Name", 2);
        await ExpectStyleAsync(cell, "right 4px 24px");

        await OpenCellAlignmentAsync("Name", 2);
        await Expect(Button("right")).ToHaveAttributeAsync("aria-pressed", "true");
        await Expect(PaddingInput).ToHaveValueAsync("20");

        await Button("reset").ClickAsync();
        await ExpectStyleAsync(cell, original);
        await Expect(Button("left")).ToHaveAttributeAsync("aria-pressed", "true");
    }

    [TestMethod("the cell dialog applies to every column with a selected cell")]
    public async Task CellDialogAppliesToAllSelectedColumns()
    {
        await Ren.OpenAsync(Fixture);

        await Ren.Report.SelectCellsAsync("Id", 2, "Name", 3);
        await OpenCellAlignmentAsync("Name", 2);
        await Button("right").ClickAsync();
        await PaddingInput.FillAsync("6");

        await ExpectStyleAsync(await CellAsync("Id", 5), "right 4px 10px");
        await ExpectStyleAsync(await CellAsync("Name", 5), "right 4px 10px");
    }

    [TestMethod("the cell dialog on a group row applies to its groups alone, and adds to their indentation")]
    public async Task CellDialogAppliesToTheRowsLevel()
    {
        await Ren.OpenAsync(GroupedFixture);
        await Ren.Report.ExpandCollapseGroupAsync(2);

        var groupCell = await CellAsync("Name", 2);
        var dataCell = await CellAsync("Name", 3);
        var dataStyle = await StyleAsync(dataCell);

        var paddingLeft = await groupCell.EvaluateAsync<double>("cell => parseFloat(getComputedStyle(cell).paddingLeft)");

        await OpenCellAlignmentAsync("Name", 2);
        await PaddingInput.FillAsync("15");
        await ExpectStyleAsync(groupCell, $"left {paddingLeft + 15}px 4px");

        await Button("right").ClickAsync();
        await ExpectStyleAsync(groupCell, $"right {paddingLeft}px 19px");
        await ExpectStyleAsync(dataCell, dataStyle);

        await Ren.OpenWithSettingsAsync(GroupedFixture, await Ren.SavedSettingsAsync());
        await ExpectStyleAsync(await CellAsync("Name", 2), $"right {paddingLeft}px 19px");
    }

    [TestMethod("the heading dialog's padding is added to that for the down arrow button, for all selected columns")]
    public async Task HeadingDialogAlignsHeadings()
    {
        await Ren.OpenAsync(Fixture);

        await ExpectStyleAsync(HeaderCell("Name"), "start 4px 24px");

        await Page.Locator(".ren-data-grid__column-heading[title='Id']").ClickAsync();
        await Page.Locator(".ren-data-grid__column-heading[title='Name']")
            .ClickAsync(new() { Modifiers = [KeyboardModifier.Control] });
        await Ren.Report.RightClickAsync(".ren-data-grid__column-heading[title='Name']");
        await Ren.Root.ClickAsync("#heading-alignment");

        await PaddingInput.FillAsync("9");
        await ExpectStyleAsync(HeaderCell("Name"), "left 13px 24px");

        await Button("right").ClickAsync();
        await ExpectStyleAsync(HeaderCell("Name"), "right 4px 33px");
        await ExpectStyleAsync(HeaderCell("Id"), "right 4px 33px");
        await ExpectStyleAsync(await CellAsync("Name", 2), "start 4px 4px");

        await Ren.OpenWithSettingsAsync(Fixture, await Ren.SavedSettingsAsync());
        await ExpectStyleAsync(HeaderCell("Id"), "right 4px 33px");
    }

    [TestMethod("headings that sort when clicked can be aligned from their menu, and are centred until then")]
    public async Task SortingHeadingsCanBeAligned()
    {
        await Ren.OpenAsync(SortByHeadingClickFixture);

        await HeaderCell("Name").ClickAsync(new() { Button = MouseButton.Right });
        await Page.Locator("#heading-alignment").ClickAsync();
        await Expect(Button("centre")).ToHaveAttributeAsync("aria-pressed", "true");

        await Button("left").ClickAsync();
        await PaddingInput.FillAsync("5");
        await ExpectStyleAsync(HeaderCell("Name"), "left 9px 4px");
        await ExpectStyleAsync(HeaderCell("Id"), "center 4px 4px");
    }

    [TestMethod("number columns, right-aligned unless set otherwise, can be aligned and padded")]
    public async Task NumberColumnsCanBeAligned()
    {
        await Ren.OpenAsync("ported/StyleFunctionTest01.html");

        var groupCell = await CellAsync("Sales", 2);

        await Ren.Report.RightClickAsync(".ren-data-grid__column-heading[title='Sales']");
        await Ren.Root.ClickAsync("#cell-alignment");
        await Expect(Button("right")).ToHaveAttributeAsync("aria-pressed", "true");

        // Padding alone goes on the side the numbers are already aligned to.
        await PaddingInput.FillAsync("7");
        await Poll(async () => (await StyleAsync(groupCell)).EndsWith("11px")).ToBe(true);

        // From the heading's menu, it applies to every level's cells.
        await Button("left").ClickAsync();
        await Poll(() => Page.EvaluateAsync<string>(
            """
            () => {
                const heading = Array.from(document.querySelectorAll(".ren-h.ren-r-0"))
                    .find(cell => cell.textContent.includes("Sales"));
                const column = Array.from(heading.classList).find(name => name.startsWith("ren-c-"));
                const cells = document.querySelectorAll(`.ren-data-grid__cell.${column}:not(.ren-h)`);
                return Array.from(new Set(Array.from(cells, cell => getComputedStyle(cell).textAlign))).join();
            }
            """)).ToBe("left");

        await Expect(HeaderCell("Sales")).ToHaveCSSAsync("text-align", "right");
    }
}
