using System.Text.Json.Nodes;
using Microsoft.Playwright;

namespace Ren.Client.Tests.Browser;

// These tests cover the page's background, from the pageBackground report setting and the "Page
// background..." window that sets it.
[TestClass]
public class PageBackgroundTests : BrowserTest
{
    private const string Fixture = "page-background.html";

    private const string HillsUrl = "/images/hills.png";
    private const string WavesUrl = "/images/waves.png?size=\"big\"";

    // A single pixel.
    private static readonly byte[] png = Convert.FromBase64String(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==");

    private ILocator Colour => Page.Locator(".qa-ren-page-background-colour");
    private ILocator Tiles => Page.Locator(".qa-ren-image-picker-tile");
    private ILocator Scaling => Page.Locator(".qa-ren-page-background-scaling");
    private ILocator Position => Page.Locator(".qa-ren-page-background-position");

    private static ILocator EditButton(ILocator choice) => choice.Locator(".qa-ren-page-background-edit");

    private ILocator MenuItem(string text) =>
        Page.Locator(".ren-context-menu__item", new() { HasTextString = text }).First;

    private async Task ChooseAsync(ILocator choice, string text)
    {
        await EditButton(choice).ClickAsync();
        await MenuItem(text).ClickAsync();
        await Expect(choice).ToContainTextAsync(text);
    }

    private async Task RouteImagesAsync(int uploadStatus = 200)
    {
        await Page.RouteAsync("**/images/*.png*", route =>
            route.FulfillAsync(new() { ContentType = "image/png", BodyBytes = png }));

        await Page.RouteAsync("**/background-images", route => route.FulfillAsync(new()
        {
            ContentType = "application/json",
            Body = $$"""[{ "name": "hills.png", "url": "{{HillsUrl}}" }]"""
        }));

        await Page.RouteAsync("**/upload-background-image", route => route.FulfillAsync(new()
        {
            Status = uploadStatus,
            ContentType = "application/json",
            Body = new JsonObject { ["name"] = "waves.png", ["url"] = WavesUrl }.ToJsonString()
        }));
    }

    private async Task OpenWindowAsync()
    {
        // Empty page, below the grid.
        await Page.Mouse.ClickAsync(600, 600, new() { Button = MouseButton.Right });
        await Page.Locator("#page-background").ClickAsync();
        await Expect(Colour).ToBeVisibleAsync();
    }

    private Task<string> BodyStyleAsync(string property) => Page.EvaluateAsync<string>(
        "property => getComputedStyle(document.body).getPropertyValue(property)", property);

    private async Task<string?> SavedBackgroundAsync() =>
        (await Ren.SavedSettingsAsync())?["pageBackground"]?.ToJsonString();

    private Task UploadAsync() => Page.Locator(".qa-ren-image-picker-file").SetInputFilesAsync(
        new FilePayload { Name = "waves.png", MimeType = "image/png", Buffer = png });

    [TestMethod("a colour typed or picked colours the page, is saved, and Reset removes it")]
    public async Task ColourIsAppliedAndSaved()
    {
        await RouteImagesAsync();
        await Ren.OpenAsync(Fixture);
        await OpenWindowAsync();

        await Colour.FillAsync("#336699");
        await Poll(() => BodyStyleAsync("background-color")).ToBe("rgb(51, 102, 153)");

        // Half typed.
        await Colour.FillAsync("#3366");
        Expect(await BodyStyleAsync("background-color")).ToBe("rgb(51, 102, 153)");

        await Page.Locator(".qa-ren-page-background-swatch").ClickAsync();
        await Page.Locator(".js-ren-colour-picker-swatch[data-colour='#d1e5f0']").ClickAsync();
        await Expect(Colour).ToHaveValueAsync("#d1e5f0");
        await Poll(() => BodyStyleAsync("background-color")).ToBe("rgb(209, 229, 240)");

        // The colour picker closes with it.
        await Page.Locator(".qa-ren-page-background-ok").ClickAsync();
        await Expect(Colour).ToHaveCountAsync(0);
        await Expect(Page.Locator(".js-ren-colour-picker-square")).ToHaveCountAsync(0);

        Expect(await SavedBackgroundAsync()).ToBe("""{"colour":"#d1e5f0"}""");

        await Ren.OpenWithSettingsAsync(Fixture, await Ren.SavedSettingsAsync());
        await Poll(() => BodyStyleAsync("background-color")).ToBe("rgb(209, 229, 240)");

        await OpenWindowAsync();
        await Expect(Colour).ToHaveValueAsync("#d1e5f0");
        await Page.Locator(".qa-ren-page-background-reset").ClickAsync();

        await Poll(() => BodyStyleAsync("background-color")).ToBe("rgba(0, 0, 0, 0)");
        Expect(await SavedBackgroundAsync()).ToBe(null);
    }

    [TestMethod("clicking the colour box opens the colour picker, and a colour can still be typed")]
    public async Task ColourBoxOpensThePicker()
    {
        await RouteImagesAsync();
        await Ren.OpenAsync(Fixture);
        await OpenWindowAsync();

        await Colour.ClickAsync();
        await Expect(Page.Locator(".js-ren-colour-picker-square")).ToHaveCountAsync(1);

        await Page.Keyboard.TypeAsync("#336699");
        await Expect(Colour).ToHaveValueAsync("#336699");
        await Poll(() => BodyStyleAsync("background-color")).ToBe("rgb(51, 102, 153)");

        await Page.Locator(".js-ren-colour-picker-swatch[data-colour='#d1e5f0']").ClickAsync();
        await Expect(Colour).ToHaveValueAsync("#d1e5f0");

        await Colour.ClickAsync();
        await Expect(Page.Locator(".js-ren-colour-picker-square")).ToHaveCountAsync(1);
    }

    [TestMethod("an image already on the server can be chosen, and how it is scaled and laid out")]
    public async Task ImageIsChosenAndLaidOut()
    {
        await RouteImagesAsync();
        await Ren.OpenAsync(Fixture);
        await OpenWindowAsync();

        await Expect(Tiles).ToHaveCountAsync(2);

        // Chosen before there is an image, for the one picked next.
        await ChooseAsync(Scaling, "Fit within the page");
        Expect(await SavedBackgroundAsync()).ToBe(null);

        await Tiles.Nth(1).ClickAsync();
        await Expect(Tiles.Nth(1)).ToHaveAttributeAsync("aria-pressed", "true");
        await Poll(async () => (await BodyStyleAsync("background-image")).EndsWith("/images/hills.png\")")).ToBe(true);
        Expect(await BodyStyleAsync("background-size")).ToBe("contain");
        await ChooseAsync(Scaling, "Fill the page");
        await Poll(() => BodyStyleAsync("background-size")).ToBe("cover");
        Expect(await BodyStyleAsync("background-attachment")).ToBe("fixed");
        Expect(await SavedBackgroundAsync()).ToBe($$"""{"imageUrl":"{{HillsUrl}}"}""");

        await ChooseAsync(Scaling, "Original size");
        await ChooseAsync(Position, "Top left");
        await Page.Locator(".qa-ren-page-background-repeat").CheckAsync();
        await Page.Locator(".qa-ren-page-background-scroll").CheckAsync();

        await Poll(() => BodyStyleAsync("background-attachment")).ToBe("scroll");
        Expect(await BodyStyleAsync("background-size")).ToBe("auto");
        Expect(await BodyStyleAsync("background-repeat")).ToBe("repeat");
        Expect(await BodyStyleAsync("background-position")).ToBe("0% 0%");

        await Ren.OpenWithSettingsAsync(Fixture, await Ren.SavedSettingsAsync());
        await Poll(() => BodyStyleAsync("background-repeat")).ToBe("repeat");
        await OpenWindowAsync();
        await Expect(Scaling).ToContainTextAsync("Original size");
        await Expect(Tiles.Nth(1)).ToHaveAttributeAsync("aria-pressed", "true");

        await Tiles.First.ClickAsync();
        await Poll(() => BodyStyleAsync("background-image")).ToBe("none");
        await Expect(EditButton(Scaling)).ToBeVisibleAsync();
    }

    [TestMethod("hovering over a choice shows it, without saving it, until the pointer leaves the menu")]
    public async Task HoveringPreviewsChoices()
    {
        await RouteImagesAsync();
        await Ren.OpenAsync(Fixture);
        await OpenWindowAsync();
        await Tiles.Nth(1).ClickAsync();
        await Poll(() => BodyStyleAsync("background-size")).ToBe("cover");

        await EditButton(Scaling).ClickAsync();
        await MenuItem("Fit within").HoverAsync();
        await Poll(() => BodyStyleAsync("background-size")).ToBe("contain");
        await Expect(Scaling).ToContainTextAsync("Fit within the page");

        await MenuItem("Stretch").HoverAsync();
        await Poll(() => BodyStyleAsync("background-size")).ToBe("100% 100%");
        Expect(await SavedBackgroundAsync()).ToBe($$"""{"imageUrl":"{{HillsUrl}}"}""");

        // Off the menu, which stays open.
        await Page.Mouse.MoveAsync(5, 700);
        await Poll(() => BodyStyleAsync("background-size")).ToBe("cover");
        await Expect(Scaling).ToContainTextAsync("Fill the page");
        await Expect(MenuItem("Stretch")).ToBeVisibleAsync();

        // Chosen, it stays as the menu closes.
        await MenuItem("Stretch").ClickAsync();
        await Expect(MenuItem("Stretch")).ToHaveCountAsync(0);
        await Task.Delay(300);
        Expect(await BodyStyleAsync("background-size")).ToBe("100% 100%");
        Expect(await SavedBackgroundAsync()).ToBe($$"""{"imageUrl":"{{HillsUrl}}","scaling":"stretch"}""");

        // Closing the window mid-hover puts back what was chosen.
        await EditButton(Position).ClickAsync();
        await MenuItem("Bottom right").HoverAsync();
        await Poll(() => BodyStyleAsync("background-position")).ToBe("100% 100%");
        await Page.Locator(".qa-ren-page-background-colour").PressAsync("Escape");
        await Expect(Colour).ToHaveCountAsync(0);
        await Poll(() => BodyStyleAsync("background-position")).ToBe("50% 50%");
        await Expect(Page.Locator(".ren-context-menu")).ToHaveCountAsync(0);
    }

    [TestMethod("the window's buttons stay in it however many images there are")]
    public async Task ManyImagesScroll()
    {
        await RouteImagesAsync();
        await Page.RouteAsync("**/background-images", route => route.FulfillAsync(new()
        {
            ContentType = "application/json",
            Body = "[" + string.Join(",", Enumerable.Range(1, 30)
                .Select(i => $$"""{ "name": "{{i}}.png", "url": "/images/{{i}}.png" }""")) + "]"
        }));
        await Ren.OpenAsync(Fixture);
        await OpenWindowAsync();
        await Expect(Tiles).ToHaveCountAsync(31);

        var window = (await Page.Locator(".ren-report-popup-window").Last.BoundingBoxAsync())!;
        var ok = (await Page.Locator(".qa-ren-page-background-ok").BoundingBoxAsync())!;
        Expect(window.Y + window.Height - (ok.Y + ok.Height)).ToBeGreaterThan(0);

        await Tiles.Last.ClickAsync();
        await Poll(async () => (await BodyStyleAsync("background-image")).Contains("/images/30.png")).ToBe(true);
    }

    [TestMethod("an uploaded image is listed and used, and its URL can't break out of the CSS")]
    public async Task ImageIsUploaded()
    {
        await RouteImagesAsync();
        await Ren.OpenAsync(Fixture);
        await OpenWindowAsync();
        await Expect(Tiles).ToHaveCountAsync(2);

        await UploadAsync();

        await Expect(Tiles).ToHaveCountAsync(3);
        await Expect(Tiles.Nth(2)).ToHaveAttributeAsync("aria-pressed", "true");
        await Poll(async () => (await BodyStyleAsync("background-image")).Contains("waves.png?size=%22big%22"))
            .ToBe(true);
    }

    [TestMethod("a failed upload says so, and leaves the background as it was")]
    public async Task UploadFails()
    {
        await RouteImagesAsync(uploadStatus: 400);
        await Ren.OpenAsync(Fixture);
        await OpenWindowAsync();

        await UploadAsync();

        await Expect(Page.Locator(".qa-ren-image-picker-message")).ToContainTextAsync("Couldn't upload");
        await Expect(Page.Locator(".qa-ren-image-picker-upload")).ToBeEnabledAsync();
        Expect(await SavedBackgroundAsync()).ToBe(null);
    }

    [TestMethod("without the endpoints only a colour is offered")]
    public async Task ColourOnlyWithoutEndpoints()
    {
        await Ren.OpenAsync("row-height-short.html");
        await OpenWindowAsync();

        await Expect(Page.Locator(".qa-ren-page-background-image-section")).ToBeHiddenAsync();
        await Colour.FillAsync("#eee");
        await Poll(() => BodyStyleAsync("background-color")).ToBe("rgb(238, 238, 238)");
    }

    [TestMethod("loading settings replaces the background, but a popup report's settings don't")]
    public async Task OnlyThePagesSettingsApply()
    {
        await RouteImagesAsync();
        await Ren.OpenAsync(Fixture);

        Task LoadAsync(string settings, bool isForPage) => Page.EvaluateAsync(
            $"() => Ren.ReportSettingsLoader_Applyer.applyReportSettings({settings}, false, {(isForPage ? "true" : "false")})");

        await LoadAsync("""{ pageBackground: { colour: "#ff0000" } }""", true);
        await Poll(() => BodyStyleAsync("background-color")).ToBe("rgb(255, 0, 0)");

        await LoadAsync("""{ pageBackground: { colour: "#0000ff" } }""", false);
        await Task.Delay(300);
        Expect(await BodyStyleAsync("background-color")).ToBe("rgb(255, 0, 0)");

        await LoadAsync("{}", true);
        await Poll(() => BodyStyleAsync("background-color")).ToBe("rgba(0, 0, 0, 0)");
    }

    [TestMethod("a downloaded report shows the copy of its image it carries")]
    public async Task DownloadedReportShowsItsOwnImage()
    {
        var dataUri = "data:image/png;base64," + Convert.ToBase64String(png);
        var dist = new Uri(Path.Combine(RepoFiles.Root, "dist") + Path.DirectorySeparatorChar);
        var path = Path.Combine(Path.GetTempPath(), Guid.NewGuid().ToString("N") + ".html");

        await File.WriteAllTextAsync(path, $$"""
            <!doctype html>
            <html>
            <head><script src="{{dist}}ren.js"></script></head>
            <body>
                <script type="application/json" class="js-ren-report-settings">
                { "pageBackground": { "imageUrl": "{{HillsUrl}}" } }
                </script>
                <script type="application/json" class="ren-inlined-images">
                { "{{HillsUrl}}": "{{dataUri}}" }
                </script>
            </body>
            </html>
            """);

        try
        {
            await Page.GotoAsync(new Uri(path).AbsoluteUri);
            await Poll(() => BodyStyleAsync("background-image")).ToBe($"url(\"{dataUri}\")");
        }
        finally
        {
            File.Delete(path);
        }
    }

    [TestMethod("a download carries a copy of the page's background image")]
    public async Task DownloadCarriesTheImage()
    {
        await RouteImagesAsync();
        await Ren.OpenAsync(Fixture);

        var inlinedImages = await Page.EvaluateAsync<string>(
            """
            async imageUrl => {
                Ren.GlobalReportSettingsCollection.changePageBackground({ imageUrl });
                const download = document.implementation.createHTMLDocument();
                await Ren.ReportImageInliner.inlineImages(download);
                return JSON.parse(download.querySelector(".ren-inlined-images").textContent)[imageUrl];
            }
            """,
            HillsUrl);

        Expect(inlinedImages).ToBe("data:image/png;base64," + Convert.ToBase64String(png));
    }
}
