namespace Ren.Client.Tests.Browser;

// These tests cover the view settings that trim a filter module item's compare filter: "Show
// compare filter AND OR options", which offers the links adding a further filter, and "Show compare
// filter operator selector", which offers the operator dropdown.  Both are shown by default.
[TestClass]
public class FilterModuleCompareStripOptionsTests : BrowserTest
{
    private const string Fixture = "ported/FilterModuleTest01.html";

    private const string Strip = ".qa-ren-filter-module-compare-strip";

    private async Task CreateModuleWithCategoryCompareStripAsync()
    {
        await Ren.OpenAsync(Fixture);
        await FilterModule.CreateFromColumnHeaderAsync(Ren, "Id");
        await FilterModule.AddFirstItemForColumnAsync(Ren, "Category");
        await FilterModule.ShowCompareStripAsync(Ren, "Category");
    }

    private Task ToggleViewSettingAsync(string id) =>
        FilterModule.ChooseFromItemHeadingMenuAsync(Ren, "Category", "#filter-module-view", "#" + id);

    private Task<int> CountInStripAsync(string selector) =>
        Ren.Root.Locator(Strip).First.Locator(selector).CountAsync();

    [TestMethod("CompareStrip_ByDefault_ShowsTheJoinLinksAndOperator")]
    public async Task CompareStrip_ByDefault_ShowsTheJoinLinksAndOperator()
    {
        await CreateModuleWithCategoryCompareStripAsync();

        Expect(await CountInStripAsync(".qa-ren-compare-filter-and")).ToBe(1);
        Expect(await CountInStripAsync(".qa-ren-compare-filter-or")).ToBe(1);
        await Expect(Ren.Root.Locator(Strip).First.Locator(".qa-ren-compare-filter-operator")).ToBeVisibleAsync();
    }

    [TestMethod("ShowJoinLinks_Unticked_HidesTheAndAndOrLinks")]
    public async Task ShowJoinLinks_Unticked_HidesTheAndAndOrLinks()
    {
        await CreateModuleWithCategoryCompareStripAsync();

        await ToggleViewSettingAsync("filter-module-show-compare-filter-join-links");

        Expect(await CountInStripAsync(".qa-ren-compare-filter-and")).ToBe(0);
        Expect(await CountInStripAsync(".qa-ren-compare-filter-or")).ToBe(0);
    }

    [TestMethod("ShowOperatorSelector_Unticked_HidesTheOperatorButKeepsItInEffect")]
    public async Task ShowOperatorSelector_Unticked_HidesTheOperatorButKeepsItInEffect()
    {
        await CreateModuleWithCategoryCompareStripAsync();

        await ToggleViewSettingAsync("filter-module-show-compare-filter-operator");

        await Expect(Ren.Root.Locator(Strip).First.Locator(".qa-ren-compare-filter-operator")).ToBeHiddenAsync();
        Expect(await Filters.CompareFilterOperatorAsync(Ren)).ToBe("contains");
        await Expect(Ren.Root.Locator(Strip).First.Locator(".qa-ren-compare-filter-value-1")).ToBeVisibleAsync();
    }
}
