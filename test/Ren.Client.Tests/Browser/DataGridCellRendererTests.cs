namespace Ren.Client.Tests.Browser;

// A column's cellRenderer setting names a renderer that returns an element for its cells, and the
// grid leaves mouse presses on controls in its cells alone.  The fixture's Id column has a
// checkbox, its Subject a button in the first row only, its Body a text box, and its first Order is
// a link from the data.
[TestClass]
public class DataGridCellRendererTests : BrowserTest
{
    private const string Fixture = "cell-renderer.html";

    private Task<string> ControlEventsAsync() =>
        Page.EvaluateAsync<string>("() => window.controlEvents.join(', ')");

    [TestMethod("a checkbox in a cell can be ticked, without selecting the cell")]
    public async Task CheckboxCanBeTicked()
    {
        await Ren.OpenAsync(Fixture);

        var checkbox = Page.Locator(".test-checkbox").First;

        await checkbox.ClickAsync();

        await Expect(checkbox).ToBeCheckedAsync();
        Expect(await ControlEventsAsync()).ToBe("1 true");
        Expect(await Ren.Report.SelectedTextAsync()).ToBe("");
    }

    [TestMethod("a button with an icon in a cell can be clicked, without selecting the cell")]
    public async Task ButtonCanBeClicked()
    {
        await Ren.OpenAsync(Fixture);

        await Page.Locator(".test-button svg").ClickAsync();

        Expect(await ControlEventsAsync()).ToBe("Clicked Your order");
        Expect(await Ren.Report.SelectedTextAsync()).ToBe("");
    }

    [TestMethod("double-clicking a button in a cell doesn't open its row")]
    public async Task DoubleClickingAButtonDoesNotOpenItsRow()
    {
        await Ren.OpenAsync(Fixture);

        await Page.Locator(".test-button").DblClickAsync();

        Expect(await ControlEventsAsync()).ToBe("Clicked Your order, Clicked Your order");
        Expect(await Ren.Report.SelectedTextAsync()).ToBe("");
    }

    [TestMethod("a cell whose renderer returns null shows its value, and can be selected")]
    public async Task RendererReturningNullShowsTheValue()
    {
        await Ren.OpenAsync(Fixture);

        Expect(await Ren.Report.CellTextAsync("Subject", 3)).ToBe("A note");

        await Page.Locator(await Ren.Report.CellSelectorAsync("Subject", 3)).ClickAsync();

        Expect(await Ren.Report.SelectedTextAsync()).ToBe("A note");
    }

    [TestMethod("a grouping's cell renderer draws its group rows' cells")]
    public async Task GroupRowsHaveTheirOwnRenderer()
    {
        await Ren.OpenAsync(Fixture);

        await Expect(Page.Locator(".test-checkbox")).ToHaveCountAsync(2);
        await Expect(Page.Locator(".test-group-checkbox")).ToHaveCountAsync(1);
    }

    [TestMethod("pressing a link in a cell doesn't select the cell")]
    public async Task PressingALinkDoesNotSelectTheCell()
    {
        await Ren.OpenAsync(Fixture);

        var cell = await Ren.Report.CellSelectorAsync("Order", 2);

        await Ren.PressAndReleaseAsync(cell + " a");
        Expect(await Ren.Report.SelectedTextAsync()).ToBe("");

        await Ren.PressAndReleaseAsync(cell);
        Expect(await Ren.Report.SelectedTextAsync()).Not.ToBe("");
    }

    [TestMethod("Home and End move the caret in a cell's text box")]
    public async Task HomeAndEndWorkInATextBox()
    {
        await Ren.OpenAsync(Fixture);

        var textBox = Page.Locator(".test-text-box").First;

        await textBox.ClickAsync();
        await Page.Keyboard.TypeAsync("b");
        await Page.Keyboard.PressAsync("Home");
        await Page.Keyboard.TypeAsync("a");
        await Page.Keyboard.PressAsync("End");
        await Page.Keyboard.TypeAsync("c");

        await Expect(textBox).ToHaveValueAsync("abc");
    }

    [TestMethod("the redrawColumn request draws a column's cells again, and no others")]
    public async Task RedrawColumn()
    {
        await Ren.OpenAsync(Fixture);

        await Page.Locator(".test-checkbox").First.ClickAsync();

        await Page.EvaluateAsync(
            """
            () => {
                window.buttonRowId = 2;
                Ren.Messages.Requests.redrawColumn.notify("No such column");
                Ren.Messages.Requests.redrawColumn.notify("Subject");
            }
            """);

        // The cell that had the button shows its value again.
        await Poll(() => Ren.Report.CellTextAsync("Subject", 2)).ToBe("Your order");

        var cell = Page.Locator(await Ren.Report.CellSelectorAsync("Subject", 3));

        await Expect(cell.Locator(".test-button")).ToHaveCountAsync(1);
        await Expect(Page.Locator(".test-button")).ToHaveCountAsync(1);
        await Expect(Page.Locator(".test-checkbox").First).ToBeCheckedAsync();

        await Page.Locator(".test-button").ClickAsync();

        Expect(await ControlEventsAsync()).ToBe("1 true, Clicked A note");
    }

    [TestMethod("the cellRenderer setting is saved with the report")]
    public async Task CellRendererIsSaved()
    {
        await Ren.OpenAsync(Fixture);

        var settings = await Ren.SavedSettingsAsync();

        Expect(settings!.ToJsonString().Contains("\"cellRenderer\":\"test-button\"")).ToBe(true);
    }
}
