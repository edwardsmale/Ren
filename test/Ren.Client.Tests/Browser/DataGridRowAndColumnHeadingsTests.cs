using System.Text.Json.Nodes;
using Microsoft.Playwright;

namespace Ren.Client.Tests.Browser;

// A grid's showRowAndColumnHeadings setting, from its markup, its Layout menu or the report settings,
// which used to have it in the grid state as well.
[TestClass]
public class DataGridRowAndColumnHeadingsTests : BrowserTest
{
    // The same grid, with and without the attribute.
    private const string WithFixture = "row-and-column-headings.html";
    private const string WithoutFixture = "no-row-and-column-headings.html";

    private const string SettingName = "showRowAndColumnHeadings";

    // Where everything that the headings move is, and whether they are shown.
    private Task<string> LayoutAsync() => Page.EvaluateAsync<string>(
        """
        () => {
            const describe = (selector) => Array.from(document.querySelectorAll(selector))
                .filter(element => element.offsetWidth > 0)
                .map(element => {
                    const { left, top, width, height } = element.getBoundingClientRect();
                    return [left, top, width, height].map(Math.round).join(",");
                })
                .sort()
                .join(" ");
            return [
                ".ren-data-grid__cell", ".ren-data-grid__column-heading", ".ren-data-grid__row-heading",
                ".ren-data-grid__heading-corner", ".ren-data-grid__column-resize-handle",
                ".ren-data-grid__frozen-top-section-viewport", ".ren-grid-set__viewport", "data-grid"
            ].map(selector => selector + ": " + describe(selector)).join("\n");
        }
        """);

    private Task ExpectLayoutAsync(string expected) => Poll(LayoutAsync).ToBe(expected);

    private ILocator ColumnHeading => Page.Locator(".ren-data-grid__column-heading[title='Name']");

    private static JsonNode? GridStateValue(JsonNode settings) =>
        settings["gridState"]!.AsObject().Single().Value![SettingName];

    private static JsonObject GridProperties(JsonNode settings) =>
        settings["visualisationProperties"]!.AsObject().Single().Value!.AsObject();

    // The layouts with and without the headings, as they are where only the markup says.
    private async Task<(string With, string Without)> GetLayoutsAsync()
    {
        await Ren.OpenAsync(WithFixture);
        await Expect(ColumnHeading).ToBeVisibleAsync();
        await Page.WaitForTimeoutAsync(700); // The grid's last follow-up pass.
        var with = await LayoutAsync();

        await Ren.OpenAsync(WithoutFixture);
        await Expect(ColumnHeading).ToBeHiddenAsync();
        await Page.WaitForTimeoutAsync(700);

        return (with, await LayoutAsync());
    }

    [TestMethod("the report settings override the markup, whichever place they have the setting in")]
    [DataRow(WithFixture, false, false)]
    [DataRow(WithFixture, false, true)]
    [DataRow(WithoutFixture, true, false)]
    [DataRow(WithoutFixture, true, true)]
    public async Task SettingsOverrideTheMarkup(string fixture, bool isShown, bool isInGridState)
    {
        var (with, without) = await GetLayoutsAsync();

        await Ren.OpenAsync(fixture);
        var settings = (await Ren.SavedSettingsAsync())!;

        if (isInGridState)
        {
            // As older settings were saved.
            GridProperties(settings).Remove(SettingName);
            settings["gridState"]!.AsObject().Single().Value![SettingName] = isShown;
        }
        else
        {
            GridProperties(settings)[SettingName] = isShown;
        }

        await Ren.OpenWithSettingsAsync(fixture, settings);
        await ExpectLayoutAsync(isShown ? with : without);

        // Saved in the one place from then on.
        var saved = (await Ren.SavedSettingsAsync())!;
        Expect(GridStateValue(saved) is null).ToBe(true);
        Expect(GridProperties(saved)[SettingName]!.GetValue<bool>()).ToBe(isShown);
    }

    [TestMethod("the grid's own setting is used where the grid state has one too")]
    public async Task GridSettingOverridesTheGridState()
    {
        await Ren.OpenAsync(WithoutFixture);
        var settings = (await Ren.SavedSettingsAsync())!;

        GridProperties(settings)[SettingName] = true;
        settings["gridState"]!.AsObject().Single().Value![SettingName] = false;

        await Ren.OpenWithSettingsAsync(WithoutFixture, settings);
        await Expect(ColumnHeading).ToBeVisibleAsync();
    }

    [TestMethod("the Layout menu shows and hides the headings, which is saved")]
    [DataRow(WithFixture)]
    [DataRow(WithoutFixture)]
    public async Task LayoutMenuTogglesTheHeadings(string fixture)
    {
        var (with, without) = await GetLayoutsAsync();
        var (original, toggled) = fixture == WithFixture ? (with, without) : (without, with);

        await Ren.OpenAsync(fixture);
        await ToggleAsync();
        await ExpectLayoutAsync(toggled);

        await ToggleAsync();
        await ExpectLayoutAsync(original);

        await ToggleAsync();
        await ExpectLayoutAsync(toggled);

        await Ren.OpenWithSettingsAsync(fixture, await Ren.SavedSettingsAsync());
        await ExpectLayoutAsync(toggled);
    }

    [TestMethod("hiding headings that an older grid state shows lasts when the grid is drawn again")]
    public async Task TogglingOutlastsAnOlderGridState()
    {
        await Ren.OpenAsync(WithoutFixture);
        var settings = (await Ren.SavedSettingsAsync())!;
        GridProperties(settings).Remove(SettingName);
        settings["gridState"]!.AsObject().Single().Value![SettingName] = true;

        await Ren.OpenWithSettingsAsync(WithoutFixture, settings);
        await Expect(ColumnHeading).ToBeVisibleAsync();

        await ToggleAsync();
        await Expect(ColumnHeading).ToBeHiddenAsync();

        await Page.EvaluateAsync(
            """
            () => window.Ren.VisualisationCollection.getVisualisations()
                .find(visualisation => visualisation.visualisationTypeName === "GridSet").recreate()
            """);
        await Page.WaitForTimeoutAsync(700);
        await Expect(ColumnHeading).ToBeHiddenAsync();
    }

    private Task ToggleAsync() =>
        Ren.Report.ChooseFromCellMenuAsync("Name", 2, "#layout-menu", "#layout-row-and-column-headings");
}
