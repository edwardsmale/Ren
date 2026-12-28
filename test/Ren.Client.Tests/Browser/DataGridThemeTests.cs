using Microsoft.Playwright;

namespace Ren.Client.Tests.Browser;

// The --ren-data-grid-* theme properties, set around one grid, on another grid's own style, and not
// at all for the grid between them.
[TestClass]
public class DataGridThemeTests : BrowserTest
{
    private const string Fixture = "themed-grid/themed-grid.html";

    private const int ThemedGrid = 0;
    private const int PlainGrid = 1;
    private const int OwnStyleGrid = 2;

    private ILocator Cell(int gridIndex, int columnIndex, int rowIndex) =>
        Page.Locator("grid-set").Nth(gridIndex)
            .Locator($".ren-data-grid__cell.ren-c-{columnIndex}.ren-r-{rowIndex}");

    private static Task<string> StyleAsync(ILocator element, string property, string? pseudoElement = null) =>
        element.EvaluateAsync<string>(
            "(element, [property, pseudo]) => getComputedStyle(element, pseudo).getPropertyValue(property)",
            new[] { property, pseudoElement });

    private static Task<int> WidthAsync(ILocator element) =>
        element.EvaluateAsync<int>("element => element.offsetWidth");

    [TestMethod("properties set around a grid give it its font, padding, colours and borders")]
    public async Task PropertiesAroundAGrid()
    {
        await Ren.OpenAsync(Fixture);

        var cell = Cell(ThemedGrid, 1, 2);

        Expect(await StyleAsync(cell, "font-family")).ToContain("Segoe UI");
        Expect(await StyleAsync(cell, "font-size")).ToBe("14px");
        Expect(await StyleAsync(cell, "padding-left")).ToBe("8px");
        Expect(await StyleAsync(cell, "color")).ToBe("rgb(31, 41, 55)");
        Expect(await StyleAsync(cell, "border-left-width")).ToBe("0px");
        Expect(await StyleAsync(cell, "border-bottom-color")).ToBe("rgb(226, 228, 238)");

        var heading = Cell(ThemedGrid, 1, 0);

        Expect(await StyleAsync(heading, "background-color")).ToBe("rgb(255, 255, 255)");
        Expect(await StyleAsync(heading, "border-top-width")).ToBe("0px");
    }

    [TestMethod("properties can align numbers to the left and leave NULLs blank")]
    public async Task NumbersAndNulls()
    {
        await Ren.OpenAsync(Fixture);

        Expect(await StyleAsync(Cell(ThemedGrid, 3, 1), "text-align")).ToBe("start");
        Expect(await StyleAsync(Cell(ThemedGrid, 4, 1), "content", "::before")).ToBe("\"\"");

        Expect(await StyleAsync(Cell(PlainGrid, 3, 1), "text-align")).ToBe("right");
        Expect(await StyleAsync(Cell(PlainGrid, 4, 1), "content", "::before")).ToBe("\"NULL\"");
    }

    [TestMethod("a grid without the properties looks as it always has")]
    public async Task UnthemedGrid()
    {
        await Ren.OpenAsync(Fixture);

        var cell = Cell(PlainGrid, 1, 2);

        Expect(await StyleAsync(cell, "font-family")).ToBe("Arial, Helvetica, sans-serif");
        Expect(await StyleAsync(cell, "font-size")).ToBe("12px");
        Expect(await StyleAsync(cell, "padding")).ToBe("4px");
        Expect(await StyleAsync(cell, "border-left")).ToBe("1px solid rgb(232, 232, 232)");
        Expect(await StyleAsync(cell, "border-top")).ToBe("1px solid rgb(232, 232, 232)");
        Expect(await StyleAsync(cell, "background-color")).ToBe("rgb(255, 255, 255)");
        Expect(await StyleAsync(Cell(PlainGrid, 1, 0), "font-weight")).ToBe("700");
    }

    [TestMethod("a grid's own style themes its grouped rows, which keep their indentation")]
    public async Task OwnStyleOnGroupedRows()
    {
        await Ren.OpenAsync(Fixture);

        var groupCell = Page.Locator("grid-set").Nth(OwnStyleGrid)
            .Locator(".ren-data-grid__cell--group.ren-c-2").First;

        Expect(await StyleAsync(groupCell, "font-size")).ToBe("18px");
        Expect(await StyleAsync(groupCell, "color")).ToBe("rgb(170, 0, 0)");
        Expect(await StyleAsync(groupCell, "padding-left")).ToBe("10px");
    }

    [TestMethod("columns are fitted to the grid's font, and again when the theme changes, but not once resized")]
    public async Task ColumnsAreFittedToTheFont()
    {
        await Ren.OpenAsync(Fixture);

        const int ResultColumn = 5;
        const int ActionsColumn = 6;

        var before = await WidthAsync(Cell(ThemedGrid, ResultColumn, 0));

        await Page.EvaluateAsync(
            """
            () => {
                document.querySelector(".music-app").style.setProperty("--ren-data-grid-font-size", "28px");
                Ren.Messages.Events.themeChanged.notify();
            }
            """);

        await Expect(Cell(ThemedGrid, ResultColumn, 0)).Not.ToHaveCSSAsync("width", before + "px");

        var text = await Cell(ThemedGrid, ResultColumn, 0).EvaluateAsync<int>(
            """
            cell => {
                const range = document.createRange();
                range.selectNodeContents(cell.querySelector(".ren-data-grid__header-cell-value"));
                return Math.ceil(range.getBoundingClientRect().width);
            }
            """);

        // Polled, as a column's width changes gradually.
        await Poll(async () => await WidthAsync(Cell(ThemedGrid, ResultColumn, 0)) >= text + 16).ToBe(true);

        // Its saved width.
        Expect(await WidthAsync(Cell(ThemedGrid, ActionsColumn, 0))).ToBe(110);
    }

    [TestMethod("a grid's theme is passed on to the popup grids opened from it")]
    public async Task ThemeForPopupGrids()
    {
        await Ren.OpenAsync(Fixture);

        var styles = await Page.EvaluateAsync<string[]>(
            """
            () => Array.from(document.querySelectorAll("grid-set"))
                .map(element => Ren.DataGridTheme.getOwnThemeStyle({ element }) ?? "none")
            """);

        Expect(styles[ThemedGrid]).ToContain("--ren-data-grid-cell-padding: 8px;");
        Expect(styles[PlainGrid]).ToBe("none");
        Expect(styles[OwnStyleGrid]).ToContain("--ren-data-grid-font-size: 18px;");
    }
}
