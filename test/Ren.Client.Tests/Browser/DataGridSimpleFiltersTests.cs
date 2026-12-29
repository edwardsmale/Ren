using Microsoft.Playwright;

namespace Ren.Client.Tests.Browser;

// The simple search box and simple filters above a grid, and the Layout menu's windows for choosing
// their columns.
[TestClass]
public class DataGridSimpleFiltersTests : BrowserTest
{
    private const string Fixture = "simple-filters.html";

    private const string OffFixture = "simple-filters-off.html";

    private ILocator Bar => Page.Locator(".qa-ren-simple-filter-bar");

    private ILocator SearchBox => Page.Locator(".qa-ren-simple-search-box");

    private ILocator Filter(string column) => Page.Locator($".qa-ren-simple-filter[data-column='{column}']");

    private ILocator Popup => Page.Locator(".qa-ren-simple-filter-popup");

    private ILocator Items => Page.Locator(".ren-checkbox-list-popup .ren-checkbox-list__item");

    private Task ExpectCheckedAsync(string labels) => Poll(() => Items.EvaluateAllAsync<string>(
        "items => items.filter(i => i.querySelector('input').checked).map(i => i.textContent.trim()).join('|')")).ToBe(labels);

    // The titles of the rows shown, in order.
    private async Task<string> TitlesAsync() => string.Join("|", (await Ren.Root.ColumnTextAsync("Title"))
        .Split('\n', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries)
        .Where(title => title != "Title"));

    private Task ExpectTitlesAsync(string expected) => Poll(TitlesAsync).ToBe(expected);

    private Task ExpectRowCountAsync(int count) => Poll(async () => (await TitlesAsync()).Split('|').Length).ToBe(count);

    private async Task OpenFromMenuAsync(string itemSelector)
    {
        await Ren.Root.RightClickAsync(".ren-data-grid__cell.ren-c-1:not(.ren-h):visible");
        await Page.Locator("#layout-menu").HoverAsync();
        await Page.Locator("#layout-show-features").HoverAsync();
        await Page.Locator(itemSelector).ClickAsync();
    }

    private Task SetArtistFilterAsync(string values) => Page.EvaluateAsync(
        $$"""
        () => {
            const [grid] = Ren.VisualisationCollection.getVisualisations("GridSet");
            const { sortFilterGroup } = grid.instance.getActiveDataGroupingSettings();
            const values = {{values}};
            if (values) sortFilterGroup.filter("Artist", values);
            else sortFilterGroup.removeColumnFilter("Artist");
        }
        """);

    [TestMethod("the search box filters the grid by any of its columns as text is typed")]
    public async Task Search()
    {
        await Ren.OpenAsync(Fixture);

        // The column the data doesn't have is left out.
        await Expect(SearchBox).ToHaveAttributeAsync("placeholder", "Search: title, artist, album or genre");

        await SearchBox.ClickAsync();
        await Page.Keyboard.TypeAsync("RAIN", new() { Delay = 30 });
        await ExpectTitlesAsync("Copper Rain|Indigo Rain");
        await Expect(SearchBox).ToBeFocusedAsync();

        // A search of another column.
        await SearchBox.FillAsync("kitchen");
        await ExpectTitlesAsync("Blue Kettle|Evening Tram");

        // The tempo isn't one of the columns.
        await SearchBox.FillAsync("120");
        await Poll(TitlesAsync).ToBe("");

        await SearchBox.FillAsync("");
        await ExpectRowCountAsync(10);
    }

    [TestMethod("Home, End and Ctrl+C are left to the search box, and what is typed isn't saved")]
    public async Task SearchBoxKeys()
    {
        await Ren.OpenAsync(Fixture);
        await SearchBox.ClickAsync();
        await Page.Keyboard.TypeAsync("ain");
        await Page.Keyboard.PressAsync("Home");
        await Page.Keyboard.TypeAsync("r");
        await Expect(SearchBox).ToHaveValueAsync("rain");
        await ExpectTitlesAsync("Copper Rain|Indigo Rain");

        Expect((await Ren.SavedSettingsAsync())!.ToJsonString().Contains("containsText")).ToBe(false);
    }

    [TestMethod("a filter lists its column's values alphabetically, and shows those ticked")]
    public async Task FilterByValues()
    {
        await Ren.OpenAsync(Fixture);
        await Expect(Filter("Genre")).ToHaveTextAsync("Genre");
        await Expect(Filter("Genre").Locator("svg")).ToBeVisibleAsync();
        await Expect(Filter("Artist")).ToHaveTextAsync("Artist");

        await Filter("Genre").ClickAsync();
        await Expect(Items).ToHaveTextAsync(new[] { "(All)", "ambient", "Electronic", "Folk", "Indie", "Jazz", "NULL" });
        await ExpectCheckedAsync("(All)");

        // Anywhere in the row toggles it.
        var box = (await Items.Nth(3).BoundingBoxAsync())!;
        await Page.Mouse.ClickAsync(box.X + box.Width - 5, box.Y + box.Height / 2);
        await ExpectTitlesAsync("Blue Kettle|Evening Tram");
        await ExpectCheckedAsync("Folk");
        await Expect(Filter("Genre")).ToHaveTextAsync("Folk");

        // As does its checkbox, once.
        box = (await Items.Nth(6).Locator("input").BoundingBoxAsync())!;
        await Page.Mouse.ClickAsync(box.X + box.Width / 2, box.Y + box.Height / 2);
        await ExpectTitlesAsync("Blue Kettle|Evening Tram|Juniper Lane");
        await ExpectCheckedAsync("Folk|NULL");

        // The same with another column filtered too.
        await SetArtistFilterAsync("[\"Mirela Voss\", \"Otis Marrow\"]");
        await Expect(Filter("Artist")).ToHaveTextAsync("Mirela Voss, Otis Marrow");
        await ExpectTitlesAsync("Blue Kettle|Evening Tram|Juniper Lane");
        await SetArtistFilterAsync("null");

        await Items.Nth(4).ClickAsync();
        await Expect(Filter("Genre")).ToHaveTextAsync("Genre (3)");

        await Items.Nth(0).ClickAsync();
        await ExpectRowCountAsync(10);
        await ExpectCheckedAsync("(All)");

        // Unticking the last value shows them all.
        await Items.Nth(5).ClickAsync();
        await ExpectTitlesAsync("Glass Harbour|Hollow Moon");
        await Items.Nth(5).ClickAsync();
        await ExpectRowCountAsync(10);
    }

    [TestMethod("right-clicking a value in a filter's window ticks it alone")]
    public async Task RightClickTicksOneValue()
    {
        await Ren.OpenAsync(Fixture);
        await Filter("Genre").ClickAsync();

        // With none ticked, several, and only the one right-clicked, on the row or its checkbox.
        await Items.Nth(3).ClickAsync(new() { Button = MouseButton.Right });
        await ExpectCheckedAsync("Folk");
        await ExpectTitlesAsync("Blue Kettle|Evening Tram");

        await Items.Nth(4).ClickAsync();
        await ExpectCheckedAsync("Folk|Indie");

        var box = (await Items.Nth(6).Locator("input").BoundingBoxAsync())!;
        await Page.Mouse.ClickAsync(box.X + box.Width / 2, box.Y + box.Height / 2, new() { Button = MouseButton.Right });
        await ExpectCheckedAsync("NULL");
        await ExpectTitlesAsync("Juniper Lane");

        await Items.Nth(6).ClickAsync(new() { Button = MouseButton.Right });
        await ExpectCheckedAsync("NULL");

        await Items.Nth(0).ClickAsync(new() { Button = MouseButton.Right });
        await ExpectCheckedAsync("(All)");
        await ExpectRowCountAsync(10);

        await Expect(Popup).ToBeVisibleAsync();
        await Expect(Page.Locator(".ren-context-menu:visible")).ToHaveCountAsync(0);
    }

    [TestMethod("a filter's window is closed by its button, a click outside or Escape")]
    public async Task PopupCloses()
    {
        await Ren.OpenAsync(Fixture);

        await Filter("Genre").ClickAsync();
        await Expect(Popup).ToBeVisibleAsync();

        var buttonBox = (await Filter("Genre").BoundingBoxAsync())!;
        Expect((await Popup.BoundingBoxAsync())!.Y >= buttonBox.Y + buttonBox.Height).ToBe(true);

        await Filter("Genre").ClickAsync(new() { Delay = 100 });
        await Expect(Popup).ToHaveCountAsync(0);

        await Filter("Genre").ClickAsync(new() { Delay = 100 });
        await Expect(Popup).ToBeVisibleAsync();
        await Page.Mouse.ClickAsync(20, 600);
        await Expect(Popup).ToHaveCountAsync(0);

        await Filter("Genre").ClickAsync();
        await Expect(Popup).ToBeVisibleAsync();
        await Page.Keyboard.PressAsync("Escape");
        await Expect(Popup).ToHaveCountAsync(0);
    }

    [TestMethod("the search box and filters apply together, and follow filters changed elsewhere")]
    public async Task FiltersTogether()
    {
        await Ren.OpenAsync(Fixture);
        await SearchBox.FillAsync("rain");
        await Filter("Artist").ClickAsync();
        await Items.Filter(new() { HasText = "Halcyon Grid" }).ClickAsync();
        await ExpectTitlesAsync("Indigo Rain");

        await Page.EvaluateAsync(
            """
            () => {
                const [grid] = Ren.VisualisationCollection.getVisualisations("GridSet");
                const { sortFilterGroup } = grid.instance.getActiveDataGroupingSettings();
                sortFilterGroup.setRowFilterPredicates([]);
                sortFilterGroup.filter("Artist", ["Otis Marrow", "Mirela Voss"]);
            }
            """);

        await Expect(SearchBox).ToHaveValueAsync("");
        await Expect(Filter("Artist")).ToHaveTextAsync("Mirela Voss, Otis Marrow");
        await ExpectCheckedAsync("Mirela Voss|Otis Marrow");
    }

    [TestMethod("the bar sits above the grid's links, and is as wide as the grid")]
    public async Task BarPlacement()
    {
        await Ren.OpenAsync(Fixture);

        var bar = (await Bar.BoundingBoxAsync())!;
        var links = (await Page.Locator(".ren-data-grid__export-link").BoundingBoxAsync())!;
        var statBar = (await Page.Locator(".ren-visualisation--stat-bar").BoundingBoxAsync())!;
        var totals = (await Page.Locator(".ren-data-grid").BoundingBoxAsync())!;

        Expect(bar.Y + bar.Height <= links.Y + 1).ToBe(true);
        Expect(statBar.Y >= totals.Y + totals.Height).ToBe(true);
        Expect(Math.Abs(bar.X + bar.Width - (links.X + links.Width)) < 6).ToBe(true);
    }

    [TestMethod("the Layout menu chooses the search box's columns and placeholder, which are saved")]
    public async Task SearchBoxMenu()
    {
        await Ren.OpenAsync(OffFixture);
        await Expect(Bar).ToBeHiddenAsync();

        await OpenFromMenuAsync("#layout-simple-search-box");
        await Items.Filter(new() { HasText = "Title" }).ClickAsync();
        await Items.Filter(new() { HasText = "BPM" }).ClickAsync();
        await Expect(SearchBox).ToHaveAttributeAsync("placeholder", "Search: title or BPM");

        await Page.Locator(".qa-ren-simple-search-placeholder").FillAsync("Find a track");
        await Expect(SearchBox).ToHaveAttributeAsync("placeholder", "Find a track");

        var saved = (await Ren.SavedSettingsAsync())!.ToJsonString();
        Expect(saved.Contains("\"simpleSearchColumns\":[\"Title\",\"BPM\"]")).ToBe(true);
        Expect(saved.Contains("\"simpleSearchPlaceholder\":\"Find a track\"")).ToBe(true);

        // Turning it off takes its search off too.
        await SearchBox.FillAsync("120");
        await ExpectTitlesAsync("Amber Static");
        await OpenFromMenuAsync("#layout-simple-search-box");
        await Items.Filter(new() { HasText = "Title" }).ClickAsync();
        await Items.Filter(new() { HasText = "BPM" }).ClickAsync();
        await Expect(Bar).ToBeHiddenAsync();
        await ExpectRowCountAsync(10);
    }

    [TestMethod("the Layout menu chooses the simple filters' columns, which are saved")]
    public async Task FiltersMenu()
    {
        await Ren.OpenAsync(OffFixture);
        await OpenFromMenuAsync("#layout-simple-filters");
        await Items.Filter(new() { HasText = "Genre" }).ClickAsync();
        await Expect(Filter("Genre")).ToHaveTextAsync("Genre");
        await Expect(SearchBox).ToBeHiddenAsync();

        Expect((await Ren.SavedSettingsAsync())!.ToJsonString().Contains("\"simpleFilterColumns\":[\"Genre\"]")).ToBe(true);

        await Items.Filter(new() { HasText = "Genre" }).ClickAsync();
        await Expect(Bar).ToBeHiddenAsync();
    }

    [TestMethod("a cross clears the search box, and shows only while the mouse is over it")]
    public async Task ClearButton()
    {
        var clearButton = Page.Locator(".qa-ren-simple-search-clear");

        await Ren.OpenAsync(Fixture);
        await SearchBox.HoverAsync();
        await Expect(clearButton).ToBeHiddenAsync();

        await SearchBox.FillAsync("rain");
        await ExpectTitlesAsync("Copper Rain|Indigo Rain");
        await Expect(clearButton).ToBeVisibleAsync();

        await Page.Mouse.MoveAsync(20, 600);
        await Expect(clearButton).ToBeHiddenAsync();

        await SearchBox.HoverAsync();
        await clearButton.ClickAsync();
        await Expect(SearchBox).ToHaveValueAsync("");
        await Expect(SearchBox).ToBeFocusedAsync();
        await ExpectRowCountAsync(10);
    }

    [TestMethod("the right-click menus hide the search box and the filter clicked, with what they filter")]
    public async Task HideFromMenus()
    {
        await Ren.OpenAsync(Fixture);
        await SearchBox.FillAsync("rain");
        await Filter("Artist").ClickAsync();
        await Items.Filter(new() { HasText = "Halcyon Grid" }).ClickAsync();
        await ExpectTitlesAsync("Indigo Rain");
        await Page.Keyboard.PressAsync("Escape");

        await Filter("Artist").ClickAsync(new() { Button = MouseButton.Right });
        await Page.Locator("#hide-simple-filter").ClickAsync();
        await Expect(Filter("Artist")).ToHaveCountAsync(0);
        await Expect(Filter("Genre")).ToBeVisibleAsync();
        await ExpectTitlesAsync("Copper Rain|Indigo Rain");

        await SearchBox.ClickAsync(new() { Button = MouseButton.Right });
        await Page.Locator("#hide-simple-search-box").ClickAsync();
        await Expect(SearchBox).ToBeHiddenAsync();
        await ExpectRowCountAsync(10);

        // Saved, though the markup has them.
        var saved = (await Ren.SavedSettingsAsync())!;
        Expect(saved.ToJsonString().Contains("\"simpleFilterColumns\":[\"Genre\"]")).ToBe(true);
        await Ren.OpenWithSettingsAsync(Fixture, saved);
        await Expect(Filter("Genre")).ToBeVisibleAsync();
        await Expect(Filter("Artist")).ToHaveCountAsync(0);
        await Expect(SearchBox).ToBeHiddenAsync();
    }

    [TestMethod("a filter's column name and text when off can be set, in the markup or from its menu")]
    public async Task FilterText()
    {
        await Ren.OpenAsync("simple-filters-text.html");
        await Expect(Filter("Genre")).ToHaveTextAsync("Filter by style");
        await Expect(Filter("Artist")).ToHaveTextAsync("Artist");

        await Filter("Genre").ClickAsync();
        foreach (var i in new[] { 1, 2, 3 }) await Items.Nth(i).ClickAsync();
        await Expect(Filter("Genre")).ToHaveTextAsync("Style (3)");
        await Page.Keyboard.PressAsync("Escape");

        await Filter("Artist").ClickAsync(new() { Button = MouseButton.Right });
        await Page.Locator("#simple-filter-text").ClickAsync();
        await Expect(Page.Locator(".qa-ren-simple-filter-label")).ToHaveAttributeAsync("placeholder", "Artist");
        await Page.Locator(".qa-ren-simple-filter-label").FillAsync("Band");
        await Expect(Filter("Artist")).ToHaveTextAsync("Band");
        await Expect(Page.Locator(".qa-ren-simple-filter-placeholder")).ToHaveAttributeAsync("placeholder", "Band");
        await Page.Locator(".qa-ren-simple-filter-placeholder").FillAsync("Any band");
        await Expect(Filter("Artist")).ToHaveTextAsync("Any band");

        var saved = (await Ren.SavedSettingsAsync())!.ToJsonString();
        Expect(saved.Contains("{\"column\":\"Artist\",\"label\":\"Band\",\"placeholder\":\"Any band\"}")).ToBe(true);
    }

    [TestMethod("the search box's menu sets its placeholder, which goes back to the default when emptied")]
    public async Task PlaceholderFromMenu()
    {
        await Ren.OpenAsync(Fixture);
        await SearchBox.ClickAsync(new() { Button = MouseButton.Right });
        await Page.Locator("#simple-search-placeholder").ClickAsync();

        var textBox = Page.Locator(".qa-ren-simple-search-placeholder");
        await Expect(textBox).ToBeFocusedAsync();
        await textBox.FillAsync("Find a track");
        await Expect(SearchBox).ToHaveAttributeAsync("placeholder", "Find a track");
        Expect((await Ren.SavedSettingsAsync())!.ToJsonString().Contains("\"simpleSearchPlaceholder\":\"Find a track\"")).ToBe(true);

        await textBox.FillAsync("");
        await Expect(SearchBox).ToHaveAttributeAsync("placeholder", "Search: title, artist, album or genre");

        await Page.Keyboard.PressAsync("Enter");
        await Expect(textBox).ToHaveCountAsync(0);
    }

    [TestMethod("the filters are at the right of the grid, or the left where a menu says so")]
    public async Task Alignment()
    {
        await Ren.OpenAsync(Fixture);

        async Task ExpectOnLeftAsync(bool expected) => await Poll(async () =>
            (await Filter("Genre").BoundingBoxAsync())!.X < (await SearchBox.BoundingBoxAsync())!.X).ToBe(expected);

        await ExpectOnLeftAsync(false);

        await Filter("Genre").ClickAsync(new() { Button = MouseButton.Right });
        await Page.Locator("#simple-filter-alignment").HoverAsync();
        await Page.Locator("#simple-filter-alignment-left").ClickAsync();
        await ExpectOnLeftAsync(true);
        Expect((await Ren.SavedSettingsAsync())!.ToJsonString().Contains("\"simpleFilterAlignment\":\"left\"")).ToBe(true);

        // On their own, they line up with that side of the grid.
        await SearchBox.ClickAsync(new() { Button = MouseButton.Right });
        await Page.Locator("#hide-simple-search-box").ClickAsync();
        await Expect(SearchBox).ToBeHiddenAsync();

        var bar = (await Bar.BoundingBoxAsync())!;
        Expect((await Filter("Genre").BoundingBoxAsync())!.X).ToBe(bar.X);

        // The other way from the settings window.
        await Page.Locator(".qa-ren-data-grid-settings").ClickAsync();
        await Page.Locator(".ren-menu-settings-form__radio:visible").Filter(new() { HasText = "Right" }).ClickAsync();

        await Poll(async () =>
        {
            var last = (await Filter("Artist").BoundingBoxAsync())!;
            return Math.Round(last.X + last.Width) == Math.Round(bar.X + bar.Width);

        }).ToBe(true);
    }
}
