using Microsoft.Playwright;

namespace Ren.Client.Tests.Browser;

// Where the colour picker's window opens: by the colour it's for, and wholly on screen.  And its
// opacity slider and box.
[TestClass]
public class ColourPickerWindowTests : BrowserTest
{
    private const int Width = 900;
    private const int Height = 700;

    [TestMethod("the colour picker opens wholly on screen, wherever the colour it is for is")]
    [DataRow(100, 60, false, "below")]
    [DataRow(100, 660, false, "above")]
    [DataRow(870, 60, false, "below")]
    [DataRow(870, 660, false, "above")]
    [DataRow(870, 660, true, "above")]
    [DataRow(100, 340, false, null)]
    public async Task OpensOnScreen(int left, int top, bool isScrolled, string? side)
    {
        await Page.SetViewportSizeAsync(Width, side is null ? 420 : Height);
        await Ren.OpenAsync("simple-column-headings.html");

        // Each is { top, right, bottom, left }, the window's top being its title bar's.
        var bounds = await Page.EvaluateAsync<double[][]>(
            """
            async ([left, top, isScrolled]) => {

                if (isScrolled) {
                    const spacer = document.createElement("div");
                    spacer.style.cssText = "width: 3000px; height: 3000px";
                    document.body.appendChild(spacer);
                    window.scrollTo(200, 500);
                }

                const anchor = document.createElement("div");
                anchor.style.cssText =
                    `position: fixed; left: ${left}px; top: ${top}px; width: 20px; height: 20px`;
                document.body.appendChild(anchor);

                window.Ren.Messages.Requests.colourPickerWindow.notify("test", "Colour", "#ff0000", anchor);

                const getPopup = () => document.querySelector(".ren-colour-picker-window");

                while (!getPopup()) await new Promise(requestAnimationFrame);

                const popup = getPopup();
                const titleBar = popup.querySelector(".ren-report-popup-window__title-bar");
                const popupBounds = popup.getBoundingClientRect();
                const viewport = document.scrollingElement;
                const anchorBounds = anchor.getBoundingClientRect();

                return [
                    [
                        Math.min(popupBounds.top, titleBar.getBoundingClientRect().top),
                        popupBounds.right,
                        popupBounds.bottom,
                        popupBounds.left
                    ],
                    [anchorBounds.top, anchorBounds.right, anchorBounds.bottom, anchorBounds.left],
                    [0, viewport.clientWidth, viewport.clientHeight, 0]
                ];
            }
            """, new object[] { left, top, isScrolled });

        var (popup, anchor, screen) = (bounds[0], bounds[1], bounds[2]);

        Expect(popup[0] >= screen[0]).ToBe(true);
        Expect(popup[1] <= screen[1]).ToBe(true);
        Expect(popup[2] <= screen[2]).ToBe(true);
        Expect(popup[3] >= screen[3]).ToBe(true);

        // Without covering the colour, where there is room on either side of it.
        if (side == "below") Expect(popup[0] >= anchor[2]).ToBe(true);
        if (side == "above") Expect(popup[2] <= anchor[0]).ToBe(true);
    }

    private ILocator OpacitySlider => Page.Locator(".js-ren-colour-picker-opacity");

    private ILocator OpacityInput => Page.Locator(".js-ren-colour-picker-opacity-input");

    private Task DragOpacityToAsync(int opacity) => OpacitySlider.EvaluateAsync(
        "(slider, opacity) => { slider.value = opacity; slider.dispatchEvent(new Event('input')); }", opacity);

    [TestMethod("the opacity slider and box make a colour see-through, over the row's own background")]
    public async Task Opacity()
    {
        await Ren.OpenAsync("ported/SortCalcFunctionTest01.html");
        await Ren.Report.ChooseFromCellMenuAsync("Name", 2, "#layout-menu", "#layout-alternate-row-backgrounds");

        var colour = Page.Locator(".qa-ren-alternate-row-second");
        var cell = Page.Locator(await Ren.Report.CellSelectorAsync("Name", 3)).First;

        Task ExpectBackgroundAsync(string expected) => Poll(() => cell.EvaluateAsync<string>(
            """
            cell => {
                const context = document.createElement("canvas").getContext("2d");
                context.fillStyle = getComputedStyle(cell).backgroundColor;
                context.fillRect(0, 0, 1, 1);
                return Array.from(context.getImageData(0, 0, 1, 1).data).join(",");
            }
            """)).ToBe(expected);

        await colour.FillAsync("#0000ff");
        await colour.ClickAsync();
        await Expect(OpacityInput).ToHaveValueAsync("100");

        await DragOpacityToAsync(20);
        await Expect(OpacityInput).ToHaveValueAsync("20");
        await Expect(colour).ToHaveValueAsync("#0000ff33");

        // Mixed with white, so still opaque.
        await ExpectBackgroundAsync("204,204,255,255");

        await OpacityInput.FillAsync("60");
        await Expect(OpacitySlider).ToHaveValueAsync("60");
        await Expect(colour).ToHaveValueAsync("#0000ff99");
        await ExpectBackgroundAsync("102,102,255,255");

        // Ignored.
        await OpacityInput.FillAsync("250");
        await Expect(colour).ToHaveValueAsync("#0000ff99");

        // Another colour keeps the opacity.
        await Page.Locator(".js-ren-colour-picker-swatch[data-colour='#000000']").ClickAsync();
        await Expect(colour).ToHaveValueAsync("#00000099");
        await Expect(OpacityInput).ToHaveValueAsync("60");

        // Typing a colour shows its opacity.
        await colour.FillAsync("rgba(255, 0, 0, 0.4)");
        await Expect(OpacityInput).ToHaveValueAsync("40");
        await ExpectBackgroundAsync("255,153,153,255");

        await OpacityInput.FillAsync("100");
        await Expect(colour).ToHaveValueAsync("#ff0000");

        await colour.FillAsync("#0000ff33");
        await Expect(OpacityInput).ToHaveValueAsync("20");
        await Ren.OpenWithSettingsAsync("ported/SortCalcFunctionTest01.html", await Ren.SavedSettingsAsync());
        await ExpectBackgroundAsync("204,204,255,255");
    }

    [TestMethod("a colour's opacity is read in each form it can take")]
    [DataRow("#12345680", 0.502)]
    [DataRow("#123", 1)]
    [DataRow("#123456", 1)]
    [DataRow("rgb(1, 2, 3)", 1)]
    [DataRow("rgba(1, 2, 3, 0.25)", 0.25)]
    [DataRow("rgb(1 2 3 / 40%)", 0.4)]
    [DataRow("color(srgb 0.1 0.2 0.3 / 0.5)", 0.5)]
    [DataRow("color(srgb 0.1 0.2 0.3)", 1)]
    public async Task ReadsOpacity(string colour, double expected)
    {
        await Ren.OpenAsync("simple-column-headings.html");

        var opacity = await Page.EvaluateAsync<double>("colour => window.Ren.Colours.getOpacity(colour)", colour);

        Expect(Math.Round(opacity, 3)).ToBe(expected);
        Expect(await Page.EvaluateAsync<bool>("colour => window.Ren.Colours.toRgb(colour) !== null", colour)).ToBe(true);
    }
}
