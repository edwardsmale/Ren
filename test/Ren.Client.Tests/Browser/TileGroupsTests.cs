using System.Text.RegularExpressions;
using Microsoft.Playwright;

namespace Ren.Client.Tests.Browser;

// These tests cover a tile group, which lays out link tiles under a heading, and the link tiles in
// it: their links and images, editing and adding them from their menus, and dragging them about.
[TestClass]
public class TileGroupsTests : BrowserTest
{
    // Gets the titles of the tiles in the group, in order.
    private async Task<string[]> GetTitlesAsync() =>
        (await Page.Locator(".ren-tile-group__tiles .ren-link-tile__title").AllTextContentsAsync()).ToArray();

    // Gets each saved link tile as its title, order and, when set, URL.
    private Task<string[]> GetSavedTilesAsync() => Page.EvaluateAsync<string[]>("""
        () => window.Ren.ReportSerializer
            .getReportSettingsObject(false)
            .visualisations
            .filter(visualisation => visualisation.visualisationTypeName === "LinkTile")
            .map(visualisation => [visualisation.title, visualisation.containerOrder, visualisation.url]
                .filter(value => value !== undefined)
                .join(" "))
            .sort()
        """);

    private ILocator GetTile(string title) => Page.Locator(".ren-link-tile", new() { HasText = title });

    [TestMethod("a tile group shows its heading and its link tiles in order")]
    public async Task ATileGroupShowsItsHeadingAndItsLinkTilesInOrder()
    {
        await Ren.OpenAsync("tile-groups.html");

        await Expect(Page.Locator(".ren-tile-group__title")).ToHaveTextAsync("Merchandising");
        await Expect(Page.Locator(".ren-tile-group__subheading")).ToHaveTextAsync("reports");
        await Poll(GetTitlesAsync).ToEqual(new[] { "Category Sales", "Brand Sales" });

        var first = (await GetTile("Category Sales").BoundingBoxAsync())!;
        var second = (await GetTile("Brand Sales").BoundingBoxAsync())!;

        Expect((int)Math.Round(second.Width, MidpointRounding.AwayFromZero)).ToBe(12 * 16);
        Expect(second.Y).ToBe(first.Y);
        Expect(second.X).ToBeGreaterThan(first.X + first.Width);
    }

    [TestMethod("a link tile's link and image go through the host's URLs")]
    public async Task ALinkTilesLinkAndImageGoThroughTheHostsUrls()
    {
        await Ren.OpenAsync("tile-groups.html");

        var tile = GetTile("Category Sales");

        await Expect(tile.Locator(".ren-link-tile__link"))
            .ToHaveAttributeAsync("href", "https://reports.example/CategorySales");
        await Expect(tile.Locator(".ren-link-tile__image"))
            .ToHaveAttributeAsync("src", "https://images.example/category-sales.png");
        await Expect(tile.Locator(".ren-link-tile__image"))
            .ToHaveCSSAsync("filter", "hue-rotate(90deg)");

        await Expect(GetTile("Brand Sales").Locator(".ren-link-tile__image")).ToBeHiddenAsync();
    }

    [TestMethod("a link tile's parts are edited from its menu and saved")]
    public async Task ALinkTilesPartsAreEditedFromItsMenuAndSaved()
    {
        await Ren.OpenAsync("tile-groups.html");

        await GetTile("Brand Sales").ClickAsync(new() { Button = MouseButton.Right });
        await Page.Locator("#link-tile-edit-url").ClickAsync();

        var input = Page.Locator(".qa-ren-text-editor-input");

        await input.FillAsync("/BrandSalesByMonth");
        await input.PressAsync("Enter");

        await Expect(GetTile("Brand Sales").Locator(".ren-link-tile__link"))
            .ToHaveAttributeAsync("href", "https://reports.example/BrandSalesByMonth");
        await Poll(GetSavedTilesAsync).ToContain("Brand Sales 2 /BrandSalesByMonth");
    }

    [TestMethod("a link tile's image is chosen from those on the server, uploaded or typed")]
    public async Task ALinkTilesImageIsChosenUploadedOrTyped()
    {
        // A single pixel.
        var png = Convert.FromBase64String(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==");

        await Page.RouteAsync("https://images.example/**", route =>
            route.FulfillAsync(new() { ContentType = "image/png", BodyBytes = png }));
        await Page.RouteAsync("**/tile-images", route => route.FulfillAsync(new()
        {
            ContentType = "application/json",
            Body = """[{ "name": "category-sales.png", "url": "/tiles/1" }, { "name": "b.png", "url": "/tiles/2" }]"""
        }));
        await Page.RouteAsync("**/upload-tile-image", route => route.FulfillAsync(new()
        {
            ContentType = "application/json",
            Body = """{ "name": "c.png", "url": "/tiles/3" }"""
        }));

        await Ren.OpenAsync("tile-groups.html");
        await Page.EvaluateAsync(
            "() => Ren.configure({ endpoints: { tileImages: '/tile-images', uploadTileImage: '/upload-tile-image' } })");

        var image = GetTile("Category Sales").Locator(".ren-link-tile__image");
        var choices = Page.Locator(".qa-ren-image-picker-tile");
        var address = Page.Locator(".qa-ren-tile-image-address");

        async Task OpenWindowAsync()
        {
            await GetTile("Category Sales").ClickAsync(new() { Button = MouseButton.Right });
            await Page.Locator("#link-tile-edit-image-url").ClickAsync();
            await Expect(address).ToBeVisibleAsync();
        }

        await OpenWindowAsync();

        // The one it has, whose setting is just its name.
        await Expect(choices).ToHaveCountAsync(3);
        await Expect(choices.Nth(1)).ToHaveAttributeAsync("aria-pressed", "true");

        await choices.Nth(2).ClickAsync();
        await Expect(image).ToHaveAttributeAsync("src", "https://images.example/tiles/2");
        await Expect(address).ToHaveValueAsync("/tiles/2");

        await Page.Locator(".qa-ren-image-picker-file").SetInputFilesAsync(
            new FilePayload { Name = "c.png", MimeType = "image/png", Buffer = png });
        await Expect(image).ToHaveAttributeAsync("src", "https://images.example/tiles/3");
        await Expect(choices).ToHaveCountAsync(4);

        await Page.Locator(".qa-ren-tile-image-ok").ClickAsync();
        await Expect(address).ToHaveCountAsync(0);
        await OpenWindowAsync();

        // Escape drops an address that was only being typed, and Enter uses it.
        await address.FillAsync("/typed.png");
        await address.PressAsync("Escape");
        await Expect(address).ToHaveCountAsync(0);
        await Expect(image).ToHaveAttributeAsync("src", "https://images.example/tiles/3");

        await OpenWindowAsync();
        await address.FillAsync("/typed.png");
        await address.PressAsync("Enter");
        await Expect(image).ToHaveAttributeAsync("src", "https://images.example/typed.png");

        await OpenWindowAsync();
        await choices.First.ClickAsync();
        await Expect(image).ToBeHiddenAsync();
        await Expect(address).ToHaveValueAsync("");
    }

    // Gets a saved visualisation's property, or null where it's left out.
    private Task<string?> GetSavedPropertyAsync(string visualisationTypeName, string propertyName) =>
        Page.EvaluateAsync<string?>("""
            ([visualisationTypeName, propertyName]) => window.Ren.ReportSerializer
                .getReportSettingsObject(false)
                .visualisations
                .find(visualisation => visualisation.visualisationTypeName === visualisationTypeName)
                [propertyName] ?? null
            """, new[] { visualisationTypeName, propertyName });

    [TestMethod("a link tile's link is trimmed, and removed when it's cleared")]
    public async Task ALinkTilesLinkIsTrimmedAndRemovedWhenItsCleared()
    {
        await Ren.OpenAsync("tile-groups.html");

        var input = Page.Locator(".qa-ren-text-editor-input");

        await GetTile("Brand Sales").ClickAsync(new() { Button = MouseButton.Right });
        await Page.Locator("#link-tile-edit-url").ClickAsync();
        await Expect(input).ToHaveValueAsync("/BrandSales");
        await input.FillAsync("  /BrandSalesByMonth  ");
        await input.PressAsync("Enter");
        await Poll(GetSavedTilesAsync).ToContain("Brand Sales 2 /BrandSalesByMonth");

        await GetTile("Brand Sales").ClickAsync(new() { Button = MouseButton.Right });
        await Page.Locator("#link-tile-edit-url").ClickAsync();
        await input.FillAsync("   ");
        await input.PressAsync("Enter");
        await Poll(GetSavedTilesAsync).ToContain("Brand Sales 2");
        await Expect(GetTile("Brand Sales").Locator(".ren-link-tile__link"))
            .Not.ToHaveAttributeAsync("href", new Regex(".*"));
    }

    [TestMethod("a tile group's heading is edited from its menu, and removed when it's cleared")]
    public async Task ATileGroupsHeadingIsEditedFromItsMenuAndRemovedWhenItsCleared()
    {
        await Ren.OpenAsync("tile-groups.html");

        var heading = Page.Locator(".ren-tile-group__subheading");
        var input = Page.Locator(".qa-ren-text-editor-input");

        await heading.ClickAsync(new() { Button = MouseButton.Right });
        await Page.Locator("#tile-group-edit-subheading").ClickAsync();
        await Expect(input).ToHaveValueAsync("reports");
        await input.FillAsync("  links ");
        await input.PressAsync("Enter");
        await Expect(heading).ToHaveTextAsync("links");
        await Poll(() => GetSavedPropertyAsync("TileGroup", "subheading")).ToBe("links");

        await heading.ClickAsync(new() { Button = MouseButton.Right });
        await Page.Locator("#tile-group-edit-subheading").ClickAsync();
        await input.FillAsync(" ");
        await input.PressAsync("Enter");
        await Expect(heading).ToHaveTextAsync("");
        await Poll(() => GetSavedPropertyAsync("TileGroup", "subheading")).ToBe(null);
        await Expect(Page.Locator(".ren-tile-group__title")).ToHaveTextAsync("Merchandising");
    }

    // Gets the titles of the saved link tiles that open in a new tab.
    private Task<string[]> GetSavedNewTabTitlesAsync() => Page.EvaluateAsync<string[]>("""
        () => window.Ren.ReportSerializer
            .getReportSettingsObject(false)
            .visualisations
            .filter(visualisation => visualisation.visualisationTypeName === "LinkTile")
            .filter(visualisation => visualisation.openInNewTab)
            .map(visualisation => visualisation.title)
        """);

    [TestMethod("a link tile's opening in a new tab is toggled from its menu and saved")]
    public async Task ALinkTilesOpeningInANewTabIsToggledFromItsMenuAndSaved()
    {
        await Ren.OpenAsync("tile-groups.html");

        var link = GetTile("Brand Sales").Locator(".ren-link-tile__link");

        await Expect(link).Not.ToHaveAttributeAsync("target", "_blank");

        await GetTile("Brand Sales").ClickAsync(new() { Button = MouseButton.Right });
        await Expect(Page.Locator("#link-tile-open-in-new-tab")).Not.ToHaveClassAsync(new Regex("ren-is-checked"));
        await Page.Locator("#link-tile-open-in-new-tab").ClickAsync();

        await Expect(link).ToHaveAttributeAsync("target", "_blank");
        await Poll(GetSavedNewTabTitlesAsync).ToEqual(new[] { "Brand Sales" });

        await GetTile("Brand Sales").ClickAsync(new() { Button = MouseButton.Right });
        await Expect(Page.Locator("#link-tile-open-in-new-tab")).ToHaveClassAsync(new Regex("ren-is-checked"));
        await Page.Locator("#link-tile-open-in-new-tab").ClickAsync();

        await Expect(link).Not.ToHaveAttributeAsync("target", "_blank");
        await Poll(GetSavedNewTabTitlesAsync).ToEqual(Array.Empty<string>());
    }

    [TestMethod("a tile group adds link tiles from its menu")]
    public async Task ATileGroupAddsLinkTilesFromItsMenu()
    {
        await Ren.OpenAsync("tile-groups.html");
        await Poll(GetTitlesAsync).ToEqual(new[] { "Category Sales", "Brand Sales" });

        await Page.Locator(".ren-tile-group__tiles").ClickAsync(new() { Button = MouseButton.Right, Position = new() { X = 5, Y = 5 } });
        await Page.Locator("#container-add-link-tile").ClickAsync();

        await Poll(GetTitlesAsync).ToEqual(new[] { "Category Sales", "Brand Sales", "New link" });
        Expect(await GetSavedTilesAsync()).ToContain("New link 3");
    }

    // Gets the titles of the group's archived tiles, in order.
    private async Task<string[]> GetArchivedTitlesAsync() =>
        (await Page.Locator(".ren-tile-group__archived-tiles .ren-link-tile__title").AllTextContentsAsync()).ToArray();

    // Gets each saved link tile as its title and, when set, its slot.
    private Task<string[]> GetSavedSlotsAsync() => Page.EvaluateAsync<string[]>("""
        () => window.Ren.ReportSerializer
            .getReportSettingsObject(false)
            .visualisations
            .filter(visualisation => visualisation.visualisationTypeName === "LinkTile")
            .map(visualisation => [visualisation.title, visualisation.containerSlot]
                .filter(value => value !== undefined)
                .join(" "))
            .sort()
        """);

    private async Task ToggleArchivedAsync(string title)
    {
        await GetTile(title).ClickAsync(new() { Button = MouseButton.Right });
        await Page.Locator("#link-tile-archive").ClickAsync();
    }

    [TestMethod("a link tile is archived and restored from its menu")]
    public async Task ALinkTileIsArchivedAndRestoredFromItsMenu()
    {
        await Ren.OpenAsync("tile-groups.html");
        await Poll(GetTitlesAsync).ToEqual(new[] { "Category Sales", "Brand Sales" });

        var archived = Page.Locator(".ren-tile-group__archived");

        await Expect(archived).ToBeHiddenAsync();

        await ToggleArchivedAsync("Category Sales");

        await Poll(GetTitlesAsync).ToEqual(new[] { "Brand Sales" });
        await Poll(GetArchivedTitlesAsync).ToEqual(new[] { "Category Sales" });
        await Expect(archived).ToBeVisibleAsync();
        await Expect(GetTile("Category Sales")).Not.ToBeInViewportAsync();
        Expect(await GetSavedSlotsAsync()).ToEqual(new[] { "Brand Sales", "Category Sales archived" });

        await Page.Locator(".ren-tile-group__archived-title-row").ClickAsync();
        await Expect(GetTile("Category Sales")).ToBeInViewportAsync();

        await GetTile("Category Sales").ClickAsync(new() { Button = MouseButton.Right });
        await Expect(Page.Locator("#link-tile-archive")).ToHaveClassAsync(new Regex("ren-is-checked"));
        await Page.Locator("#link-tile-archive").ClickAsync();

        await Poll(GetTitlesAsync).ToEqual(new[] { "Brand Sales", "Category Sales" });
        await Expect(archived).ToBeHiddenAsync();
        Expect(await GetSavedSlotsAsync()).ToEqual(new[] { "Brand Sales", "Category Sales" });
    }

    // Takes the mouse down on the first tile and across to the far side of the second.
    private async Task<LocatorBoundingBoxResult> DragCategorySalesOverBrandSalesAsync()
    {
        var from = (await GetTile("Category Sales").BoundingBoxAsync())!;
        var to = (await GetTile("Brand Sales").BoundingBoxAsync())!;

        await Page.Mouse.MoveAsync(from.X + 10, from.Y + 10);
        await Page.Mouse.DownAsync();
        await Expect(Page.Locator(".ren-container-child--dragging")).ToHaveCountAsync(1);
        await Page.Mouse.MoveAsync(to.X + to.Width * 0.9f, to.Y + to.Height / 2, new() { Steps = 10 });

        return from;
    }

    [TestMethod("a link tile is dragged by its link without following it")]
    public async Task ALinkTileIsDraggedByItsLinkWithoutFollowingIt()
    {
        await Ren.OpenAsync("tile-groups.html");
        await Poll(GetTitlesAsync).ToEqual(new[] { "Category Sales", "Brand Sales" });

        await DragCategorySalesOverBrandSalesAsync();
        await Page.Mouse.UpAsync();

        await Poll(GetTitlesAsync).ToEqual(new[] { "Brand Sales", "Category Sales" });
        Expect(Page.Url).ToContain("tile-groups.html");
        Expect(await GetSavedTilesAsync())
            .ToEqual(new[] { "Brand Sales 1 /BrandSales", "Category Sales 2 /CategorySales" });
    }

    [TestMethod("tiles slide to their new places as a dragged tile moves")]
    public async Task TilesSlideToTheirNewPlacesAsADraggedTileMoves()
    {
        await Ren.OpenAsync("tile-groups.html");
        await Poll(GetTitlesAsync).ToEqual(new[] { "Category Sales", "Brand Sales" });

        var brandSales = Page.Locator(".ren-visualisation--link-tile", new() { HasText = "Brand Sales" });

        // The class is only there for the length of the slide, which can be over before a check made
        // once the mouse has finished moving, so its being added is recorded as it happens.
        await brandSales.EvaluateAsync("""
            element => {
                window.renTestShifted = false;
                new MutationObserver(() => {
                    if (element.classList.contains("ren-container-child--shifting")) {
                        window.renTestShifted = true;
                    }
                }).observe(element, { attributes: true, attributeFilter: ["class"] });
            }
            """);

        var from = await DragCategorySalesOverBrandSalesAsync();

        await Poll(() => Page.EvaluateAsync<bool>("() => window.renTestShifted")).ToBe(true);
        await Expect(brandSales).Not.ToHaveClassAsync(new Regex("ren-container-child--shifting"));

        var settled = (await GetTile("Brand Sales").BoundingBoxAsync())!;

        Expect(settled.X).ToBe(from.X);

        await Page.Mouse.UpAsync();
    }
}
