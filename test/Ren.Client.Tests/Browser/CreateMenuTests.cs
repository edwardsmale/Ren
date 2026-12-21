using System.Text.RegularExpressions;
using Microsoft.Playwright;

namespace Ren.Client.Tests.Browser;

// These tests cover the Create menu on the page's own menu, which offers each type of
// visualisation that needs no data source (see standaloneCreation), and a filter module for the
// page's only grid.
[TestClass]
public class CreateMenuTests : BrowserTest
{
    // A grid, and a filter module in a popup.
    private const string Fixture = "relative-position-drag.html";

    private async Task OpenCreateMenuAsync()
    {
        await Ren.OpenAsync(Fixture);

        await Page.Mouse.ClickAsync(600, 600, new() { Button = MouseButton.Right });
        await Page.Locator(".ren-context-menu__item--submenu", new() { HasTextRegex = new Regex("^Create") }).HoverAsync();
        await Expect(Page.Locator("#create-mind-map")).ToBeVisibleAsync();
    }

    private Task<string[]> TypesSavedAsync() => Page.EvaluateAsync<string[]>("""
        () => window.Ren.ReportSerializer.getReportSettingsObject(false).visualisations
            .map(visualisation => visualisation.visualisationTypeName)
        """);

    [TestMethod("the Create menu lists every visualisation that needs no data source, in sentence case")]
    public async Task TheCreateMenuListsEveryStandaloneVisualisation()
    {
        await OpenCreateMenuAsync();

        var texts = await Page.Locator("[id^='create-']").AllInnerTextsAsync();

        Expect(string.Join(", ", texts.Select(text => text.Trim()))).ToBe(
            "Date range summary, Date selector, Filter module, HTML content, Link tile, Mind map, " +
            "Tabbed module, Task board, Tile group, Uploaded files module");
    }

    [TestMethod("a type registered with standaloneCreation is offered on the Create menu")]
    public async Task ATypeRegisteredWithStandaloneCreationIsOffered()
    {
        // Before the page's <ren-*> elements are read.
        await Page.AddInitScriptAsync("""
            document.addEventListener("DOMContentLoaded", () => {
                window.Ren.VisualisationTypes.getByTypeName("ExpandableModule")
                    .standaloneCreation = { text: "Expandable module", getOptions: () => ({ title: "Notes" }) };
            });
            """);

        await OpenCreateMenuAsync();
        await Page.Locator("#create-expandable-module").ClickAsync();

        await Expect(Page.Locator(".ren-report-popup-window .ren-expandable-module")).ToContainTextAsync("Notes");
    }

    [TestMethod("each visualisation on the Create menu is created in a popup, and saved")]
    [DataRow("create-date-range-summary", "DateRangeSummary")]
    [DataRow("create-date-selector", "DateSelector")]
    [DataRow("create-html-content", "HtmlContent")]
    [DataRow("create-link-tile", "LinkTile")]
    [DataRow("create-mind-map", "MindMap")]
    [DataRow("create-tabbed-module", "TabbedModule")]
    [DataRow("create-task-board", "TaskBoard")]
    [DataRow("create-tile-group", "TileGroup")]
    [DataRow("create-uploaded-files-module", "UploadedFilesModule")]
    public async Task EachVisualisationIsCreatedInAPopup(string id, string typeName)
    {
        var errors = new List<string>();
        Page.PageError += (_, error) => errors.Add(error);

        await OpenCreateMenuAsync();
        Expect(await TypesSavedAsync()).Not.ToContain(typeName);

        await Page.Locator("#" + id).ClickAsync();

        await Poll(TypesSavedAsync).ToContain(typeName);

        var isInAPopup = await Page.EvaluateAsync<bool>("""
            (typeName) => {
                const visualisation = Ren.VisualisationCollection.getVisualisations(typeName)[0];
                return visualisation.isPopup === true &&
                    !!visualisation.element.closest(".ren-report-popup-window");
            }
            """, typeName);
        Expect(isInAPopup).ToBe(true);
        Expect(errors.Count).ToBe(0);
    }
}
