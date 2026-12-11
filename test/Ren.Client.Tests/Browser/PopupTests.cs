namespace Ren.Client.Tests.Browser;

[TestClass]
public class PopupTests : BrowserTest
{
    // Opens popup-report.html in a popup, as a report link would, laid out as an embedded report.
    private Task ShowPopupReportAsync(string title) => Page.EvaluateAsync("""
        (popupTitle) => window.Ren.ShowPopupReport(
            "/test/browser/fixtures/popup-report.html?layout=embedded", popupTitle
        )
        """, title);

    [TestMethod("a popup report renders its grid")]
    public async Task PopupReportRendersItsGrid()
    {
        await Ren.OpenAsync("popup-host.html");
        await ShowPopupReportAsync("First");

        var popup = await Ren.PopupAsync();

        Expect(await popup.ColumnTextAsync("Product")).ToContain("Stapler");
        Expect(await popup.DataGridIndexAsync()).Not.ToBe(await Ren.DataGridIndexAsync());
    }

    [TestMethod("each popup is scoped to its own report context")]
    public async Task EachPopupIsScopedToItsOwnReportContext()
    {
        await Ren.OpenAsync("popup-host.html");
        await ShowPopupReportAsync("First");
        var firstPopup = await Ren.PopupAsync(1);

        await ShowPopupReportAsync("Second");
        var secondPopup = await Ren.PopupAsync(2);

        Expect(secondPopup.ScopeSelector).Not.ToEqual(firstPopup.ScopeSelector);
        await Expect(firstPopup.Locator("data-grid")).ToHaveCountAsync(1);
        await Expect(secondPopup.Locator("data-grid")).ToHaveCountAsync(1);
        Expect(await secondPopup.DataGridIndexAsync()).Not.ToBe(await firstPopup.DataGridIndexAsync());
    }

    [TestMethod("a popup report widens to show the whole of its grid")]
    public async Task PopupReportWidensToShowTheWholeOfItsGrid()
    {
        await Ren.OpenAsync("popup-host.html");
        await ShowPopupReportAsync("First");

        var popup = await Ren.PopupAsync();

        // Tall enough to keep its grid to a maximum height, which mustn't keep it to the popup's
        // width while the popup is still widening to fit it.
        await Poll(() => IsWholeGridShownAsync(popup)).ToBe(true);
    }

    // Whether the popup has been shown, with its grid its whole width, without scrolling sideways.
    // The window is hidden, and the grid has no width, until the popup has been fitted.
    private static Task<bool> IsWholeGridShownAsync(RenContext popup) =>
        popup.Locator(".ren-grid-set__viewport").First.EvaluateAsync<bool>("""
            viewport => {
                const window = viewport.closest(".ren-report-popup-window");
                if (window.style.visibility !== "visible") return false;
                if (viewport.clientWidth === 0) return false;
                return viewport.scrollWidth <= viewport.clientWidth;
            }
            """);

    // The page's scrollable width and height, as "width,height".
    private const string PageScrollSize = """
        () => document.documentElement.scrollWidth + "," + document.documentElement.scrollHeight
        """;

    // A point, as [x, y], where the popup window's element with the given class is uppermost, as
    // the title bar's buttons cover parts of its drag handle.
    private async Task<(float X, float Y)> PointOnAsync(string handleClass)
    {
        var point = await Page.EvaluateAsync<float[]>("""
            (handleClass) => {
                const handle = document.querySelector(".ren-report-popup-window " + handleClass);
                const rect = handle.getBoundingClientRect();
                const y = rect.top + rect.height / 2;
                for (let x = rect.left + rect.width / 2; x > rect.left; x -= 2) {
                    if (document.elementFromPoint(x, y) === handle) return [x, y];
                }
                for (let x = rect.left + rect.width / 2; x < rect.right; x += 2) {
                    if (document.elementFromPoint(x, y) === handle) return [x, y];
                }
                return null;
            }
            """, handleClass);

        return (point[0], point[1]);
    }

    // Presses the mouse on the popup window's element with the given class, moves it up and to
    // the left, so the window grows the page no further, and gets the page's scrollable size then,
    // before letting go.
    private async Task<string> PageScrollSizeWhileDraggingAsync(string handleClass)
    {
        var (x, y) = await PointOnAsync(handleClass);

        await Page.Mouse.MoveAsync(x, y);
        await Page.Mouse.DownAsync();
        await Page.Mouse.MoveAsync(x - 10, y - 10, new() { Steps = 3 });

        await Expect(Page.Locator(".ren-popup-window-drag-cover")).ToHaveCountAsync(1);
        var size = await EvaluateAsync<string>(PageScrollSize);

        await Page.Mouse.UpAsync();
        await Expect(Page.Locator(".ren-popup-window-drag-cover")).ToHaveCountAsync(0);

        return size;
    }

    private async Task MoveWindowRightAsync(int distance)
    {
        var (x, y) = await PointOnAsync(".ren-report-popup-window__title-bar-drag-handle");

        await Page.Mouse.MoveAsync(x, y);
        await Page.Mouse.DownAsync();
        await Page.Mouse.MoveAsync(x + distance, y, new() { Steps = 5 });
        await Page.Mouse.UpAsync();
    }

    [TestMethod("dragging a popup window by its title bar doesn't make the page bigger")]
    public async Task DraggingByTheTitleBarDoesNotMakeThePageBigger()
    {
        await Ren.OpenAsync("popup-host.html");
        await ShowPopupReportAsync("First");
        var popup = await Ren.PopupAsync();

        // Widened to its content first, so that it stays inside the page once moved.
        await Poll(() => IsWholeGridShownAsync(popup)).ToBe(true);

        // Its right edge nearer the page's right edge than a handle grown in place would reach past.
        // Measured by its layout, as it may still be scaled as it opens.
        var spaceToTheRight = await Page.Locator(".ren-report-popup-window").First.EvaluateAsync<int>(
            "window => document.documentElement.clientWidth - window.offsetLeft - window.offsetWidth"
        );
        await MoveWindowRightAsync(spaceToTheRight - 100);

        var size = await EvaluateAsync<string>(PageScrollSize);

        Expect(await PageScrollSizeWhileDraggingAsync(".ren-report-popup-window__title-bar-drag-handle")).ToBe(size);
    }

    [TestMethod("resizing a popup window by any of its handles doesn't make the page bigger")]
    public async Task ResizingDoesNotMakeThePageBigger()
    {
        await Ren.OpenAsync("popup-host.html");
        await ShowPopupReportAsync("First");
        await Ren.PopupAsync();

        // Moved in from the page's left edge, which its left handle is beyond.
        await MoveWindowRightAsync(100);

        foreach (var position in new[] { "bottom-right", "top", "right", "bottom", "left" })
        {
            var size = await EvaluateAsync<string>(PageScrollSize);

            Expect(await PageScrollSizeWhileDraggingAsync(".ren-report-popup-window__resize-handle--" + position)).ToBe(size);
        }
    }
}
