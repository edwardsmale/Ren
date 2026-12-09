namespace Ren.Client.Tests.Browser;

// These tests cover <ren-report-settings src="...">, which a page uses to name the endpoint that
// gives its settings, in place of writing them into a settings script itself.
[TestClass]
public class ReportSettingsElementTests : BrowserTest
{
    private const string Folder = "report-settings-element/";

    [TestMethod("the settings the endpoint returns are applied")]
    public async Task TheSettingsTheEndpointReturnsAreApplied()
    {
        await Ren.OpenAsync(Folder + "loaded.html");

        await Expect(Page.Locator(".ren-tile-group__title")).ToHaveTextAsync("Garden");
        await Expect(Page.Locator(".ren-link-tile__title")).ToHaveTextAsync("Seed Trays");

        await Expect(Page.Locator("ren-report-settings")).ToHaveCountAsync(0);
    }

    // HTML5 has no self-closing custom tags, so what follows the element is parsed as inside it.
    [TestMethod("what follows a self-closing element is left after it")]
    public async Task WhatFollowsASelfClosingElementIsLeftAfterIt()
    {
        await Ren.OpenAsync(Folder + "loaded.html");

        var after = Page.Locator(".js-after-report-settings");

        await Expect(after).ToBeVisibleAsync();

        Expect(await after.EvaluateAsync<string>("p => p.parentElement.tagName")).Not.ToBe("REN-REPORT-SETTINGS");
    }

    // Gets the errors the loader logs, from the console, as Ren logs its errors there too.
    private List<string> CatchLoaderErrors()
    {
        var errors = new List<string>();

        Page.Console += (_, message) =>
        {
            if (message.Type == "error" && message.Text.Contains("[ReportSettingsElement]"))
            {
                errors.Add(message.Text);
            }
        };

        return errors;
    }

    // Not found is an endpoint with no settings to give, so it isn't an error.
    [TestMethod("an endpoint that isn't found adds no settings, and logs no error")]
    public async Task AnEndpointThatIsNotFoundAddsNoSettingsAndLogsNoError()
    {
        var errors = CatchLoaderErrors();

        await Ren.OpenAsync(Folder + "not-found.html");

        await Expect(Page.Locator(".qa-ren-visualisation--grid-set")).ToBeVisibleAsync();
        await Expect(Page.Locator("ren-report-settings")).ToHaveCountAsync(0);

        Expect(errors).ToEqual(new List<string>());
    }

    [TestMethod("an endpoint that returns null adds no settings, and logs no error")]
    public async Task AnEndpointThatReturnsNullAddsNoSettingsAndLogsNoError()
    {
        var errors = CatchLoaderErrors();

        await Ren.OpenAsync(Folder + "null-settings.html");

        await Expect(Page.Locator(".qa-ren-visualisation--grid-set")).ToBeVisibleAsync();
        await Expect(Page.Locator("ren-report-settings")).ToHaveCountAsync(0);

        Expect(errors).ToEqual(new List<string>());
    }

    [TestMethod("an element without a src logs an error, and the rest of the page renders")]
    public async Task AnElementWithoutASrcLogsAnErrorAndTheRestOfThePageRenders()
    {
        var errors = CatchLoaderErrors();

        await Ren.OpenAsync(Folder + "no-src.html");

        await Expect(Page.Locator(".qa-ren-visualisation--grid-set")).ToBeVisibleAsync();
        await Expect(Page.Locator("ren-report-settings")).ToHaveCountAsync(0);

        Expect(errors.Count).ToBe(1);
        Expect(errors[0]).ToContain("it has no src attribute");
    }

    // Answers the save fixtures' settings endpoint: a GET with no settings, and a POST with the
    // given status.  Gets the bodies POSTed to it.
    private async Task<List<string>> RouteSavedSettingsAsync(int postStatus = 200)
    {
        var posted = new List<string>();

        await Page.RouteAsync("**/report-settings-element/saved-settings", async route =>
        {
            if (route.Request.Method != "POST")
            {
                await route.FulfillAsync(new() { Status = 404 });
                return;
            }

            posted.Add(route.Request.PostData ?? "");
            await route.FulfillAsync(new() { Status = postStatus, Body = "" });
        });

        return posted;
    }

    private async Task RightClickBackgroundAsync()
    {
        await Page.Locator(".js-background").ClickAsync(new() { Button = Microsoft.Playwright.MouseButton.Right });
    }

    [TestMethod("with allow-save, the root menu POSTs the settings to the endpoint, outside edit mode too")]
    public async Task WithAllowSaveTheRootMenuPostsTheSettingsToTheEndpoint()
    {
        var posted = await RouteSavedSettingsAsync();

        await Ren.OpenAsync(Folder + "save.html");

        await RightClickBackgroundAsync();
        await Page.Locator("#report-settings-element-save").ClickAsync();

        await Expect(Page.GetByText("Report settings saved")).ToBeVisibleAsync();

        Expect(posted.Count).ToBe(1);

        var settings = System.Text.Json.Nodes.JsonNode.Parse(posted[0])!;
        Expect((string?)settings["settingsVersion"]).Not.ToBeNull();
    }

    [TestMethod("with allow-save, saving is offered in the root menu, not a visualisation's")]
    public async Task WithAllowSaveSavingIsNotOfferedInAVisualisationsMenu()
    {
        await RouteSavedSettingsAsync();

        await Ren.OpenAsync(Folder + "save.html");

        await Page.Locator(".qa-ren-visualisation--grid-set").ClickAsync(new() { Button = Microsoft.Playwright.MouseButton.Right });

        await Expect(Page.Locator(".ren-context-menu__item").First).ToBeVisibleAsync();
        await Expect(Page.Locator("#report-settings-element-save")).ToHaveCountAsync(0);
    }

    [TestMethod("without allow-save, saving isn't offered")]
    public async Task WithoutAllowSaveSavingIsNotOffered()
    {
        await RouteSavedSettingsAsync();

        await Ren.OpenAsync(Folder + "save-not-allowed.html");

        await RightClickBackgroundAsync();

        await Expect(Page.Locator("#report-edit-mode")).ToBeVisibleAsync();
        await Expect(Page.Locator("#report-settings-element-save")).ToHaveCountAsync(0);
    }

    [TestMethod("a save the endpoint refuses says it failed")]
    public async Task ASaveTheEndpointRefusesSaysItFailed()
    {
        await RouteSavedSettingsAsync(postStatus: 500);

        await Ren.OpenAsync(Folder + "save.html");

        await RightClickBackgroundAsync();
        await Page.Locator("#report-settings-element-save").ClickAsync();

        await Expect(Page.GetByText("Failed to save report settings.")).ToBeVisibleAsync();
    }

    // Opens the Product column's filter in a popup.  Filters.OpenColumnFilterAsync finds cells in a
    // report context, which an admin page doesn't have.
    private async Task OpenProductFilterAsync()
    {
        var headerCell = Page.Locator(".ren-data-grid__cell.ren-r-0")
            .Filter(new() { Has = Page.Locator(".ren-data-grid__header-cell-value", new() { HasTextString = "Product" }) })
            .First;

        await headerCell.HoverAsync();
        await headerCell.Locator(".qa-ren-down-arrow-button").ClickAsync();
        await Page.Locator("#more-filter-options-menu-item").HoverAsync();
        await Page.Locator("#more-filter-options-filter-data-rows-menu-item").ClickAsync();

        await Expect(Page.Locator(".ren-report-popup-window")).ToHaveCountAsync(1);
    }

    // Popups are offered to be added to the report only in edit mode, which an admin page, having
    // no Edit toggle, turns on from the page's root menu.
    private async Task TurnOnEditModeAsync()
    {
        await RightClickBackgroundAsync();
        await Page.Locator("#report-edit-mode").ClickAsync();
        await Poll(() => Page.EvaluateAsync<bool>("() => window.Ren.ReportEditModeModule.getIsEditMode()")).ToBe(true);
    }

    // An admin page has no web report page, where popups are otherwise offered to be added to the
    // report, but one that saves its settings to its <ren-report-settings> endpoint can keep them.
    [TestMethod("with allow-save, a floating popup's Add to report button pops it in")]
    public async Task WithAllowSaveTheAddToReportButtonPopsAPopupIn()
    {
        await RouteSavedSettingsAsync();

        await Ren.OpenAsync(Folder + "admin-save.html");
        await TurnOnEditModeAsync();
        await OpenProductFilterAsync();

        await Page.Locator(".qa-ren-popup-report-add-to-report-button").ClickAsync();

        await Expect(Page.Locator(".ren-report-popup-window--popped-in")).ToHaveCountAsync(1);
    }

    [TestMethod("with allow-save, a floating popup's Window menu pops it in")]
    public async Task WithAllowSaveTheWindowMenuPopsAPopupIn()
    {
        await RouteSavedSettingsAsync();

        await Ren.OpenAsync(Folder + "admin-save.html");
        await TurnOnEditModeAsync();
        await OpenProductFilterAsync();

        await Page.Locator(".ren-report-popup-window__title-bar-drag-handle").ClickAsync(new() { Button = Microsoft.Playwright.MouseButton.Right });
        await Page.Locator("#visualisation-window").HoverAsync();
        await Page.Locator("#visualisation-window-add-to-report").ClickAsync();

        await Expect(Page.Locator(".ren-report-popup-window--popped-in")).ToHaveCountAsync(1);
    }

    [TestMethod("without allow-save, a floating popup isn't offered to be added to the report")]
    public async Task WithoutAllowSaveAPopupIsNotOfferedToBeAdded()
    {
        await RouteSavedSettingsAsync();

        await Ren.OpenAsync(Folder + "admin-save-not-allowed.html");
        await TurnOnEditModeAsync();
        await OpenProductFilterAsync();

        await Expect(Page.Locator(".qa-ren-popup-report-add-to-report-button")).ToHaveCountAsync(0);
    }
}
