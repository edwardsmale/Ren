namespace Ren.Client.Tests.Browser;

// A cell whose value is HTML on more than one line, such as an email, shows its text line by line
// as its tooltip, as the key/value grid a double-clicked row opens does.  The fixture's first row
// has an email's HTML, with a <style> and a <title>, as its Body, and a link as its Order.
[TestClass]
public class DataGridCellTooltipTests : BrowserTest
{
    private const string Fixture = "html-values.html";

    // The title a cell has once it's hovered.  The rows are given by their row headings, which
    // count the header row (see CellIndexesAsync).
    private async Task<string?> HoveredCellTitleAsync(string heading, int rowHeading)
    {
        await Ren.OpenAsync(Fixture);

        var cell = Page.Locator(await Ren.Report.CellSelectorAsync(heading, rowHeading));

        await cell.HoverAsync();

        return await cell.GetAttributeAsync("title");
    }

    [TestMethod("a cell of HTML on several lines shows its text, line by line, as its tooltip")]
    public async Task HtmlOnSeveralLinesShowsItsTextAsItsTooltip()
    {
        var title = await HoveredCellTitleAsync("Body", 2);

        Expect(title).ToBe(
            "Hello Sam.\n" +
            "\n" +
            "Thanks for your order.\n" +
            "It leaves the warehouse today.\n" +
            "\n" +
            "Track it here: track your order\n" +
            "\n" +
            "Kind regards,\n" +
            "Alex");
    }

    [TestMethod("a cell of HTML on one line that isn't truncated has no tooltip")]
    public async Task HtmlOnOneLineHasNoTooltip()
    {
        var title = await HoveredCellTitleAsync("Order", 2);

        Expect(title).ToBeNull();
    }
}
