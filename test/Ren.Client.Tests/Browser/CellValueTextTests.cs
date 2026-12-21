namespace Ren.Client.Tests.Browser;

// These tests cover the text a grid's cells are turned into when they are opened in another
// visualisation, such as the key/value grid a double-clicked row opens.  The fixture's first row
// has an email's HTML as its Body, with a link part of the way through, and a cell that is only a
// link; its second row's Body is text on two lines.
[TestClass]
public class CellValueTextTests : BrowserTest
{
    private const string Fixture = "html-values.html";

    private const string KeyValueGridTable = ".ren-key-value-grid__table";

    // The text of each value cell of the key/value grid a row opens, by its key.  The rows are
    // given by their row headings, which count the header row (see CellIndexesAsync).
    private async Task<Dictionary<string, string>> OpenRowAsync(int rowHeading)
    {
        await Ren.OpenAsync(Fixture);
        await Page.Locator(await Ren.Report.CellSelectorAsync("Subject", rowHeading)).DblClickAsync();
        await Expect(Ren.Root.Locator(KeyValueGridTable + " .js-ren-value-cell").First).ToBeVisibleAsync();

        var pairs = await Ren.Root.Locator(KeyValueGridTable).EvaluateAsync<string[][]>("""
            table => [...table.querySelectorAll("tr")].map(row => [
                row.querySelector(".ren-key-value-grid__key-cell").innerText.trim(),
                row.querySelector(".js-ren-value-cell").innerText
            ])
            """);

        return pairs.ToDictionary(pair => pair[0], pair => pair[1]);
    }

    [TestMethod("a row's HTML is shown as its text, line by line, in the key/value grid it opens")]
    public async Task HtmlIsShownAsItsTextLineByLine()
    {
        var values = await OpenRowAsync(2);

        Expect(values["Body"]).ToBe(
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

    [TestMethod("a cell that is only a link is shown as where it goes, in the key/value grid its row opens")]
    public async Task ALinkIsShownAsWhereItGoes()
    {
        var values = await OpenRowAsync(2);

        Expect(values["Order"]).ToBe("https://example.com/orders/2");
    }

    [TestMethod("a row's text on several lines keeps its lines, in the key/value grid it opens")]
    public async Task TextOnSeveralLinesKeepsItsLines()
    {
        var values = await OpenRowAsync(3);

        Expect(values["Body"]).ToBe("Line one\nLine two");
    }
}
