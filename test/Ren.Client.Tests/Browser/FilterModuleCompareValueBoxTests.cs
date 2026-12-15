using Microsoft.Playwright;

namespace Ren.Client.Tests.Browser;

// These tests cover a filter module item's compare filter value boxes: the grip on the right edge
// of each box, dragged to widen it, and the placeholder text set for it.  Each of an item's compare
// filters, added through its "and" and "or" links, has its own width and placeholder.
[TestClass]
public class FilterModuleCompareValueBoxTests : BrowserTest
{
    private const string Fixture = "ported/FilterModuleTest01.html";

    private const string Grip = ".qa-ren-compare-filter-value-resize";

    private async Task CreateModuleWithCategoryCompareStripAsync()
    {
        await Ren.OpenAsync(Fixture);
        await FilterModule.CreateFromColumnHeaderAsync(Ren, "Id");
        await FilterModule.AddFirstItemForColumnAsync(Ren, "Category");
        await FilterModule.ShowCompareStripAsync(Ren, "Category");
    }

    private async Task AddAndedCompareFilterAsync()
    {
        await Filters.ClickCompareFilterJoinLinkAsync(Ren, 0, "and");
        await Expect(Filters.CompareStrips(Ren)).ToHaveCountAsync(2);
    }

    private ILocator ValueBox(int stripIndex) =>
        Filters.CompareStrip(Ren, stripIndex).Locator(".qa-ren-compare-filter-value-1");

    private async Task<double> ValueBoxWidthAsync(int stripIndex) =>
        (await ValueBox(stripIndex).BoundingBoxAsync())!.Width;

    // Drags a strip's first visible grip right by the given distance.
    private async Task DragGripAsync(int stripIndex, int distance)
    {
        var grip = Filters.CompareStrip(Ren, stripIndex).Locator(Grip + ":visible").First;

        // Waits for the grip to settle, and scrolls it into view.
        await grip.HoverAsync();

        var box = (await grip.BoundingBoxAsync())!;
        var x = box.X + box.Width / 2;
        var y = box.Y + box.Height / 2;

        await Page.Mouse.MoveAsync(x, y);
        await Page.Mouse.DownAsync();
        await Page.Mouse.MoveAsync(x + distance / 2, y);
        await Page.Mouse.MoveAsync(x + distance, y);
        await Page.Mouse.UpAsync();
        await Ren.WaitUntilLoadedAsync();
    }

    private async Task SetPlaceholderAsync(string menuItemId, string text)
    {
        await FilterModule.ShowItemHeadingMenuAsync(Ren, "Category");
        await Ren.Root.ClickAsync("#" + menuItemId);

        var input = Ren.Root.Locator(".qa-ren-text-editor-input").First;

        await input.WaitForAsync();
        await input.FillAsync(text);
        await Ren.Root.ClickAsync(".qa-ren-text-editor-ok");
        await Ren.WaitUntilLoadedAsync();
    }

    [TestMethod("ValueBox_SingleValue_HasAGripOnItsRightEdge")]
    public async Task ValueBox_SingleValue_HasAGripOnItsRightEdge()
    {
        await CreateModuleWithCategoryCompareStripAsync();

        var grips = Filters.CompareStrip(Ren, 0).Locator(Grip + ":visible");

        await Expect(grips).ToHaveCountAsync(1);

        var gripBox = (await grips.First.BoundingBoxAsync())!;
        var valueBox = (await ValueBox(0).BoundingBoxAsync())!;

        Expect(Math.Abs(gripBox.X - (valueBox.X + valueBox.Width)) < 4).ToBe(true);
    }

    [TestMethod("ValueBox_Between_HasAGripOnEachBox")]
    public async Task ValueBox_Between_HasAGripOnEachBox()
    {
        await CreateModuleWithCategoryCompareStripAsync();

        await Filters.SetCompareFilterOperatorAsync(Ren, "between");

        await Expect(Filters.CompareStrip(Ren, 0).Locator(Grip + ":visible")).ToHaveCountAsync(2);
    }

    [TestMethod("Grip_Dragged_WidensOnlyItsOwnCompareFilter")]
    public async Task Grip_Dragged_WidensOnlyItsOwnCompareFilter()
    {
        await CreateModuleWithCategoryCompareStripAsync();
        await AddAndedCompareFilterAsync();

        var firstWidth = await ValueBoxWidthAsync(0);
        var secondWidth = await ValueBoxWidthAsync(1);

        await DragGripAsync(1, 40);

        Expect(await ValueBoxWidthAsync(1)).ToBeGreaterThan(secondWidth + 30);
        Expect(await ValueBoxWidthAsync(0)).ToBe(firstWidth);
    }

    [TestMethod("Grip_DraggedFarInAPopup_WidensThePopupToFit")]
    public async Task Grip_DraggedFarInAPopup_WidensThePopupToFit()
    {
        await CreateModuleWithCategoryCompareStripAsync();

        await DragGripAsync(0, 300);

        Expect(await ModuleOverflowAsync()).ToBe(0);
    }

    [TestMethod("Grip_DraggedFarOutsideAPopup_StopsAtTheModuleEdge")]
    public async Task Grip_DraggedFarOutsideAPopup_StopsAtTheModuleEdge()
    {
        await Ren.OpenAsync("filter-module-embedded.html");

        var startWidth = await ValueBoxWidthAsync(0);

        await DragGripAsync(0, 600);

        Expect(await ValueBoxWidthAsync(0)).ToBeGreaterThan(startWidth);
        Expect(await ModuleOverflowAsync()).ToBe(0);
    }

    // Gets how far the filter module's content overflows it, in pixels: anything but nought shows
    // a scrollbar.
    private Task<int> ModuleOverflowAsync() =>
        Ren.Root.Locator(".ren-filter-module").First.EvaluateAsync<int>("e => e.scrollWidth - e.clientWidth");

    [TestMethod("Placeholder_SetForOneCompareFilter_ShowsInItsBoxAlone")]
    public async Task Placeholder_SetForOneCompareFilter_ShowsInItsBoxAlone()
    {
        await CreateModuleWithCategoryCompareStripAsync();
        await AddAndedCompareFilterAsync();

        // The second filter takes slot 1.
        await SetPlaceholderAsync("filter-module-compare-filter-placeholder-1", "Search categories");

        await Expect(ValueBox(1)).ToHaveAttributeAsync("placeholder", "Search categories");
        await Expect(ValueBox(0)).ToHaveAttributeAsync("placeholder", "");
    }
}
