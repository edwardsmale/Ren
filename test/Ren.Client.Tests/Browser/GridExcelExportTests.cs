namespace Ren.Client.Tests.Browser;

// These tests cover a grid's Export Data link, which saves the grid's rows as an Excel file with
// Ren.XlsxWriter.  The file is caught as it's saved, and read back (see Xlsx).
[TestClass]
public class GridExcelExportTests : BrowserTest
{
    private const string ExportDataLink = ".qa-ren-export-data-link";
    private const string ExportDataRowsItem = "#export-data-rows";
    private const string ExportGroupedDataItem = "#export-grouped-data";

    private Task ClickExportDataLinkAsync() =>
        Ren.Root.Locator(ExportDataLink).First.ClickAsync(new() { Force = true });

    // Saves the workbook the given action exports.
    private async Task<Xlsx.Workbook> CatchExportAsync(Func<Task> export)
    {
        await Xlsx.CatchDownloadsAsync(Page);
        await export();

        return await Xlsx.CaughtWorkbookAsync(Page);
    }

    private Task<Xlsx.Workbook> ExportAsync() => CatchExportAsync(ClickExportDataLinkAsync);

    // Groups the grid by Category, totalling each category's revenue.
    private async Task GroupByCategoryAsync()
    {
        await Page.EvaluateAsync("""
            () => {
                const settings = Ren.VisualisationCollection.getVisualisations()
                    .find(visualisation => visualisation.instance?.dataGrids?.length)
                    .instance.dataGrids[0].dataGroupingSettings;

                settings.sortFilterGroup.applyGroupings({
                    entries: [
                        {
                            groupByColumns: ["Category"],
                            columns: { Revenue: { aggregationType: "Sum" } }
                        },
                        { groupByColumns: [] }
                    ]
                });

                settings.fireChangedEvent();
            }
            """);

        await Ren.WaitUntilLoadedAsync();
    }

    // Gets sales.tsv's data rows, as their tab-separated values.
    private static string[][] ReadSalesRows() =>
        File.ReadAllLines(Path.Combine(RepoFiles.Root, "examples", "data", "sales.tsv"))
            .Skip(1)
            .Where(line => line != "")
            .Select(line => line.Split('\t'))
            .ToArray();

    // Gets each category's total revenue in sales.tsv.
    private static Dictionary<string, double> ReadRevenueByCategory() =>
        ReadSalesRows()
            .GroupBy(values => values[2])
            .ToDictionary(
                group => group.Key,
                group => group.Sum(values => double.Parse(values[4], System.Globalization.CultureInfo.InvariantCulture)));

    // Checks the sheet has a row for each category, with its total revenue.
    private static void ExpectARowForEachCategory(Xlsx.Sheet sheet)
    {
        var revenueByCategory = ReadRevenueByCategory();
        var rows = sheet.Rows.Skip(1).ToArray();

        Expect(sheet.Headings).ToEqual(new[] { "Date", "Product", "Category", "Quantity", "Revenue" });
        Expect(Text.Sorted(rows.Select(row => row["C"].Value))).ToEqual(Text.Sorted(revenueByCategory.Keys));

        foreach (var row in rows)
        {
            Expect(Math.Round(row["E"].Number, 2)).ToBe(Math.Round(revenueByCategory[row["C"].Value], 2));
        }
    }

    [TestMethod("exports an ungrouped grid's data straight away, with no menu")]
    public async Task ExportsAnUngroupedGridsDataStraightAwayWithNoMenu()
    {
        await Ren.OpenAsync("grid.html");

        var sheet = (await ExportAsync()).Sheets.Single();

        Expect(sheet.Rows.Length - 1).ToBe(ReadSalesRows().Length);
        await Expect(Ren.Root.Locator(ExportGroupedDataItem)).ToHaveCountAsync(0);
    }

    [TestMethod("offers a grouped grid's data rows or its grouped data from the link")]
    public async Task OffersAGroupedGridsDataRowsOrItsGroupedDataFromTheLink()
    {
        await Ren.OpenAsync("grid.html");
        await GroupByCategoryAsync();

        await ClickExportDataLinkAsync();

        await Expect(Ren.Root.Locator(ExportDataRowsItem)).ToHaveTextAsync("Export data rows");
        await Expect(Ren.Root.Locator(ExportGroupedDataItem)).ToHaveTextAsync("Export grouped data");
    }

    [TestMethod("exports a row for each group, with its totals, as grouped data")]
    public async Task ExportsARowForEachGroupWithItsTotalsAsGroupedData()
    {
        await Ren.OpenAsync("grid.html");
        await GroupByCategoryAsync();

        var workbook = await CatchExportAsync(async () =>
        {
            await ClickExportDataLinkAsync();
            await Ren.Root.ClickAsync(ExportGroupedDataItem);
        });

        ExpectARowForEachCategory(workbook.Sheets.Single());
    }

    [TestMethod("exports every data row of a grouped grid as its data rows")]
    public async Task ExportsEveryDataRowOfAGroupedGridAsItsDataRows()
    {
        await Ren.OpenAsync("grid.html");
        await GroupByCategoryAsync();

        var workbook = await CatchExportAsync(async () =>
        {
            await ClickExportDataLinkAsync();
            await Ren.Root.ClickAsync(ExportDataRowsItem);
        });

        Expect(workbook.Sheets.Single().Rows.Length - 1).ToBe(ReadSalesRows().Length);
    }

    [TestMethod("offers grouped data in an Export data submenu of a grouped grid's menu")]
    public async Task OffersGroupedDataInAnExportDataSubmenuOfAGroupedGridsMenu()
    {
        await Ren.OpenAsync("grid.html");
        await GroupByCategoryAsync();

        var workbook = await CatchExportAsync(async () =>
        {
            await Ren.Root.RightClickAsync(".ren-data-grid__column-heading[title='Category']");
            await Ren.Root.MouseOverAsync("#export-data-choice");
            await Ren.Root.ClickAsync(ExportGroupedDataItem);
        });

        ExpectARowForEachCategory(workbook.Sheets.Single());
    }

    [TestMethod("writes the grid's columns and rows, each in its column's format")]
    public async Task WritesTheGridsColumnsAndRowsEachInItsColumnsFormat()
    {
        await Ren.OpenAsync("grid.html");

        var workbook = await ExportAsync();
        var sheet = workbook.Sheets.Single();
        var dataRowCount = File.ReadAllLines(Path.Combine(RepoFiles.Root, "examples", "data", "sales.tsv"))
            .Skip(1)
            .Count(line => line != "");

        Expect(workbook.FileName).ToBe("Sales.xlsx");
        Expect(sheet.Name).ToBe("Sales");
        Expect(sheet.Headings).ToEqual(new[] { "Date", "Product", "Category", "Quantity", "Revenue" });
        Expect(sheet.Rows.Length - 1).ToBe(dataRowCount);
        Expect(sheet.Filter).ToBe($"A1:E{dataRowCount + 1}");

        Expect(sheet["A2"]!.Date).ToEqual(new DateTime(2026, 7, 1));
        Expect(sheet["A2"]!.NumberFormat).ToBe("dd/mm/yyyy");
        Expect(sheet["B2"]!.Value).ToBe("Stapler");
        Expect(sheet["D2"]!.Number).ToBe(4.0);
        Expect(sheet["D2"]!.NumberFormat).ToBe("#,##0");
        Expect(sheet["E2"]!.Number).ToBe(14.0);
        Expect(sheet["E2"]!.NumberFormat).ToMatch(@"#,##0\.00");
    }

    [TestMethod("writes a Boolean column's values as the numbers 1 and 0")]
    public async Task WritesABooleanColumnsValuesAsTheNumbers1And0()
    {
        await Ren.OpenAsync("ported/DataGridColumnTest04.html");

        var sheet = (await ExportAsync()).Sheets.Single();
        var column = Array.IndexOf(sheet.Headings, "Active");

        Expect(column).ToBeGreaterThanOrEqual(0);

        var letters = Xlsx.ColumnLetters(column);
        var cells = sheet.Rows.Skip(1).Select(row => row[letters]).ToArray();

        Expect(cells.Length).ToBeGreaterThan(0);
        Expect(Text.Sorted(cells.Select(cell => cell.Value).Distinct())).ToEqual(new[] { "0", "1" });
        Expect(cells.All(cell => cell.IsNumber)).ToBe(true);
    }
}
