namespace Ren.Client.Tests.Browser;

// These tests cover "Show padding", the module-level view setting that, turned off, drops the
// padding of the module, its items and the popup holding it, so the popup can be sized down to the
// items themselves.
[TestClass]
public class FilterModuleShowPaddingTests : BrowserTest
{
    private const string Fixture = "ported/FilterModuleTest01.html";

    private async Task CreateModuleWithCategoryCompareStripAsync()
    {
        await Ren.OpenAsync(Fixture);
        await FilterModule.CreateFromColumnHeaderAsync(Ren, "Id");
        await FilterModule.AddFirstItemForColumnAsync(Ren, "Category");
        await FilterModule.ShowCompareStripAsync(Ren, "Category");
    }

    private Task<string> PaddingAsync(string selector) =>
        Ren.Root.Locator(selector).First.EvaluateAsync<string>("e => getComputedStyle(e).padding");

    private Task<string> PopupContentPaddingAsync() =>
        Ren.Root.Locator(".ren-filter-module").First.EvaluateAsync<string>(
            "e => getComputedStyle(e.parentElement).padding");

    [TestMethod("ShowPadding_ByDefault_PadsTheModuleAndItsItems")]
    public async Task ShowPadding_ByDefault_PadsTheModuleAndItsItems()
    {
        await CreateModuleWithCategoryCompareStripAsync();

        Expect(await PaddingAsync(".ren-filter-module")).Not.ToBe("0px");
        Expect(await PaddingAsync(".ren-filter-module__panel")).Not.ToBe("0px");
        Expect(await PopupContentPaddingAsync()).Not.ToBe("0px");
    }

    [TestMethod("ShowPadding_Unticked_DropsThePaddingOfTheModuleItsItemsAndPopup")]
    public async Task ShowPadding_Unticked_DropsThePaddingOfTheModuleItsItemsAndPopup()
    {
        await CreateModuleWithCategoryCompareStripAsync();

        await FilterModule.ToggleViewSettingAsync(Ren, "Category", "#filter-module-show-padding");

        Expect(await PaddingAsync(".ren-filter-module")).ToBe("0px");
        Expect(await PaddingAsync(".ren-filter-module__panel")).ToBe("0px");
        Expect(await PopupContentPaddingAsync()).ToBe("0px");
        await Expect(Ren.Root.Locator(".qa-ren-filter-module-compare-strip").First).ToBeVisibleAsync();
    }

    [TestMethod("ShowPadding_TickedAgain_RestoresThePadding")]
    public async Task ShowPadding_TickedAgain_RestoresThePadding()
    {
        await CreateModuleWithCategoryCompareStripAsync();

        await FilterModule.ToggleViewSettingAsync(Ren, "Category", "#filter-module-show-padding");
        await FilterModule.ToggleViewSettingAsync(Ren, "Category", "#filter-module-show-padding");

        Expect(await PaddingAsync(".ren-filter-module")).Not.ToBe("0px");
        Expect(await PaddingAsync(".ren-filter-module__panel")).Not.ToBe("0px");
    }
}
