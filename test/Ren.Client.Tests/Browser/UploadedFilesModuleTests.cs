using Microsoft.Playwright;

namespace Ren.Client.Tests.Browser;

// These tests cover the spinner an uploaded files module shows beside its buttons while pasted
// data is saved and the grids using it are reloaded.
[TestClass]
public class UploadedFilesModuleTests : BrowserTest
{
    private const string Fixture = "uploaded-files-module.html";

    private ILocator Spinner => Page.Locator(".qa-ren-uploaded-files-module-busy-spinner");

    private ILocator PasteButton => Page.Locator(".qa-ren-uploaded-files-module-paste-button");

    private Task RouteSaveAsync(Task until, int status = 200) =>
        Page.RouteAsync("**/save-pasted-data", async route =>
        {
            await until;
            await route.FulfillAsync(new()
            {
                Status = status,
                ContentType = "application/json",
                Body = """{ "filePaths": ["C:\\uploads\\pasted-data.csv"] }"""
            });
        });

    private async Task PasteAsync()
    {
        await PasteButton.ClickAsync();
        await Page.Locator(".js-ren-uploaded-files-module-paste-data").FillAsync("ABC123");
        await Page.Locator(".js-ren-uploaded-files-module-paste-ok").ClickAsync();
    }

    [TestMethod("PasteData_Submitted_ShowsTheSpinnerUntilTheGridHasReloaded")]
    public async Task PasteData_Submitted_ShowsTheSpinnerUntilTheGridHasReloaded()
    {
        var save = new TaskCompletionSource();
        var load = new TaskCompletionSource();
        var loadRequested = new TaskCompletionSource();

        await Ren.OpenAsync(Fixture);
        await Expect(Spinner).ToBeHiddenAsync();

        await RouteSaveAsync(save.Task);
        await Page.RouteAsync(url => url.Contains("pasted-data.csv"), async route =>
        {
            loadRequested.TrySetResult();
            await load.Task;
            await route.ContinueAsync();
        });

        await PasteAsync();
        await Expect(Spinner).ToBeVisibleAsync();

        var button = (await PasteButton.BoundingBoxAsync())!;
        var spinner = (await Spinner.BoundingBoxAsync())!;
        Expect(spinner.X).ToBeGreaterThan(button.X + button.Width);

        save.SetResult();
        await loadRequested.Task.WaitAsync(TimeSpan.FromSeconds(10));
        await Expect(Spinner).ToBeVisibleAsync();

        load.SetResult();
        await Expect(Spinner).ToBeHiddenAsync();
        await Expect(Page.Locator(".ren-data-grid__cell").First).ToBeVisibleAsync();
    }

    [TestMethod("PasteData_SaveFails_HidesTheSpinner")]
    public async Task PasteData_SaveFails_HidesTheSpinner()
    {
        var save = new TaskCompletionSource();

        await Ren.OpenAsync(Fixture);
        await RouteSaveAsync(save.Task, status: 500);

        await PasteAsync();
        await Expect(Spinner).ToBeVisibleAsync();

        save.SetResult();
        await Expect(Spinner).ToBeHiddenAsync();
    }
}
