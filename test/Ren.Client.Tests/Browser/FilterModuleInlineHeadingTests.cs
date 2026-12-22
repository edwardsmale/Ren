namespace Ren.Client.Tests.Browser;

// These tests cover "Show heading inline with compare filter", which draws an item's heading at
// the start of its first compare filter, so the two read as one phrase, such as "Category contains
// ...", rather than the heading standing on a row of its own above.
[TestClass]
public class FilterModuleInlineHeadingTests : BrowserTest
{
    private const string Fixture = "ported/FilterModuleTest01.html";

    private const string FirstStrip = ".qa-ren-filter-module-compare-strip >> nth=0";

    private async Task CreateModuleWithCategoryCompareStripAsync()
    {
        await Ren.OpenAsync(Fixture);
        await FilterModule.CreateFromColumnHeaderAsync(Ren, "Id");
        await FilterModule.AddFirstItemForColumnAsync(Ren, "Category");
        await FilterModule.ShowCompareStripAsync(Ren, "Category");
    }

    private Task<int> HeadingsInFirstStripAsync() =>
        Ren.Root.Locator(FirstStrip).Locator(".qa-ren-filter-module-item-heading").CountAsync();

    [TestMethod("CompareStrip_HeadingNotInline_LeavesTheHeadingAbove")]
    public async Task CompareStrip_HeadingNotInline_LeavesTheHeadingAbove()
    {
        await CreateModuleWithCategoryCompareStripAsync();

        Expect(await HeadingsInFirstStripAsync()).ToBe(0);
    }

    [TestMethod("ShowHeadingInline_Ticked_DrawsTheHeadingBeforeTheOperator")]
    public async Task ShowHeadingInline_Ticked_DrawsTheHeadingBeforeTheOperator()
    {
        await CreateModuleWithCategoryCompareStripAsync();

        await FilterModule.ChooseFromItemHeadingMenuAsync(
            Ren,
            "Category",
            "#filter-module-view",
            "#filter-module-show-heading-inline");

        Expect(await HeadingsInFirstStripAsync()).ToBe(1);

        var strip = Ren.Root.Locator(FirstStrip);

        // Read again until it's so, as the item is laid out again once its new width is measured.
        await ToPassAsync(async () =>
        {
            var headingBox = await strip.Locator(".qa-ren-filter-module-item-heading").BoundingBoxAsync();
            var operatorBox = await strip.Locator(".qa-ren-compare-filter-operator").First.BoundingBoxAsync();

            Expect(headingBox!.X + headingBox.Width <= operatorBox!.X).ToBe(true);
            Expect(Math.Abs((headingBox.Y + headingBox.Height / 2) - (operatorBox.Y + operatorBox.Height / 2)) < 4).ToBe(true);
        }, 5000);

        // The heading's own panel goes, leaving the compare filter's at the top of the item.
        var item = strip.Locator("xpath=ancestor::*[contains(@class, 'qa-ren-filter-module-item')][1]");
        var firstPanel = item.Locator(".ren-filter-module__panel").First;

        Expect(await firstPanel.Locator(".qa-ren-filter-module-compare-strip").CountAsync()).ToBe(1);

        // The row is wider than the heading was, so the popup is widened to show it whole.
        await Ren.Page.WaitForFunctionAsync("""
            () => {

                const popup = document.querySelector(".ren-report-popup-window");
                const cross = popup.querySelector(
                    ".qa-ren-filter-module-compare-strip .qa-ren-filter-module-item-remove");

                return cross.getBoundingClientRect().right <= popup.getBoundingClientRect().right;
            }
            """);
    }
}
