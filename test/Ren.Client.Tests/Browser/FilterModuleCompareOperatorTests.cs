namespace Ren.Client.Tests.Browser;

// These tests cover "Compare filter operator", which sets the operator a filter module item's
// compare filters start on, in place of the one the column's kind defaults to.
[TestClass]
public class FilterModuleCompareOperatorTests : BrowserTest
{
    private const string Fixture = "ported/FilterModuleTest01.html";

    private async Task CreateModuleWithCategoryCompareStripAsync()
    {
        await Ren.OpenAsync(Fixture);
        await FilterModule.CreateFromColumnHeaderAsync(Ren, "Id");
        await FilterModule.AddFirstItemForColumnAsync(Ren, "Category");
        await FilterModule.ShowCompareStripAsync(Ren, "Category");
    }

    [TestMethod("CompareStrip_NoOperatorSet_StartsOnTheColumnKindsDefault")]
    public async Task CompareStrip_NoOperatorSet_StartsOnTheColumnKindsDefault()
    {
        await CreateModuleWithCategoryCompareStripAsync();

        Expect(await Filters.CompareFilterOperatorAsync(Ren)).ToBe("contains");
    }

    [TestMethod("CompareFilterOperator_Chosen_StartsTheCompareStripOnIt")]
    public async Task CompareFilterOperator_Chosen_StartsTheCompareStripOnIt()
    {
        await CreateModuleWithCategoryCompareStripAsync();

        await FilterModule.ShowItemHeadingMenuAsync(Ren, "Category");
        await Ren.Root.MouseOverAsync("#filter-module-compare-filter-operator");
        await FilterModule.ClickMenuItemByTextAsync(Ren, "starts with");
        await Ren.WaitUntilLoadedAsync();

        Expect(await Filters.CompareFilterOperatorAsync(Ren)).ToBe("beginsWith");
    }
}
