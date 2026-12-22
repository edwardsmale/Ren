namespace Ren.Client.Tests.Browser;

// These tests cover selecting popups with a lasso dragged out from an empty part of the page, and
// moving and resizing the selection together.  The fixture has two chart popups, 300px by 200px,
// side by side: Chart 1 at (100, 150) and Chart 2 at (500, 150), so together they span 700px.
[TestClass]
public class PopupSelectionTests : BrowserTest
{
    private const string Fixture = "popup-selection.html";

    private sealed record Box(double Left, double Top, double Width, double Height, bool Selected);

    private Task<Box> PopupAsync(string title) => Page.EvaluateAsAsync<Box>("""
        (title) => {
            const chart = Ren.VisualisationCollection.getVisualisations()
                .find(v => v.popupTitle === title);
            const popupWindow = chart.popup.titleBarElement.closest(".ren-report-popup-window");
            const rect = popupWindow.getBoundingClientRect();
            return {
                left: rect.left,
                top: rect.top,
                width: rect.width,
                height: rect.height,
                selected: popupWindow.classList.contains("ren-report-popup-window--selected")
            };
        }
        """, title);

    // A point, as [x, y], on the middle of an element of Chart 1's window.
    private async Task<(float X, float Y)> PointOnChart1Async(string selector)
    {
        var point = await Page.EvaluateAsync<float[]>("""
            (selector) => {
                const chart = Ren.VisualisationCollection.getVisualisations()
                    .find(v => v.popupTitle === "Chart 1");
                const popupWindow = chart.popup.titleBarElement.closest(".ren-report-popup-window");
                const rect = popupWindow.querySelector(selector).getBoundingClientRect();
                return [rect.left + rect.width / 2, rect.top + rect.height / 2];
            }
            """, selector);

        return (point[0], point[1]);
    }

    private async Task OpenAsync()
    {
        await Ren.OpenAsync(Fixture);
        await Poll(async () => (await PopupAsync("Chart 2")).Width).ToBe(300.0);
    }

    // Drags a lasso from below the popups, on the empty page, up and right to the given x.
    private Task LassoAsync(float toX) => DragMouseAsync(50, 450, toX - 50, -200);

    [TestMethod("Lasso_DraggedOverPopups_SelectsThoseItTouches")]
    public async Task Lasso_DraggedOverPopups_SelectsThoseItTouches()
    {
        await OpenAsync();

        await LassoAsync(200);

        Expect((await PopupAsync("Chart 1")).Selected).ToBe(true);
        Expect((await PopupAsync("Chart 2")).Selected).ToBe(false);

        await LassoAsync(600);

        Expect((await PopupAsync("Chart 1")).Selected).ToBe(true);
        Expect((await PopupAsync("Chart 2")).Selected).ToBe(true);
    }

    [TestMethod("Lasso_DraggedOverAPoppedInPopup_SelectsIt")]
    public async Task Lasso_DraggedOverAPoppedInPopup_SelectsIt()
    {
        await OpenAsync();
        await Page.EvaluateAsync("""
            () => Ren.VisualisationCollection.getVisualisations()
                .find(v => v.popupTitle === "Chart 2").popup.popIn()
            """);

        await LassoAsync(600);

        Expect((await PopupAsync("Chart 2")).Selected).ToBe(true);
    }

    [TestMethod("Lasso_ClickOnThePageOrEscape_ClearsTheSelection")]
    public async Task Lasso_ClickOnThePageOrEscape_ClearsTheSelection()
    {
        await OpenAsync();

        await LassoAsync(600);
        await Page.Mouse.ClickAsync(50, 450);

        Expect((await PopupAsync("Chart 1")).Selected).ToBe(false);
        Expect((await PopupAsync("Chart 2")).Selected).ToBe(false);

        await LassoAsync(600);
        await Page.Keyboard.PressAsync("Escape");

        Expect((await PopupAsync("Chart 1")).Selected).ToBe(false);
        Expect((await PopupAsync("Chart 2")).Selected).ToBe(false);
    }

    // A data grid, a grid set or a table outside any visualisation, under where a lasso starts,
    // whose cells are selected by dragging across them.
    [TestMethod]
    [DataRow("<data-grid><div class='ren-data-grid__cell'>Cell</div></data-grid>", DisplayName = "Lasso_DraggedFromADataGrid_DoesNotStart")]
    [DataRow("<grid-set><div>Cell</div></grid-set>", DisplayName = "Lasso_DraggedFromAGridSet_DoesNotStart")]
    [DataRow("<table><tr><td>Cell</td></tr></table>", DisplayName = "Lasso_DraggedFromATable_DoesNotStart")]
    public async Task Lasso_DraggedFromAGrid_DoesNotStart(string html)
    {
        await OpenAsync();
        await Page.EvaluateAsync("""
            (html) => {
                const holder = document.createElement("div");
                holder.style.cssText = "position: absolute; left: 0; top: 400px; width: 300px; height: 100px;";
                holder.innerHTML = html;
                holder.firstElementChild.style.cssText = "display: block; width: 100%; height: 100%;";
                document.body.appendChild(holder);
            }
            """, html);

        await Page.Mouse.MoveAsync(50, 450);
        await Page.Mouse.DownAsync();
        await Page.Mouse.MoveAsync(600, 250, new() { Steps = 5 });

        await Expect(Page.Locator(".ren-popup-lasso")).ToHaveCountAsync(0);

        await Page.Mouse.UpAsync();

        Expect((await PopupAsync("Chart 1")).Selected).ToBe(false);
        Expect((await PopupAsync("Chart 2")).Selected).ToBe(false);
    }

    // Presses at (50, 450), under where a lasso starts, and drags over both popups, checking no
    // lasso is drawn and nothing is selected.
    private async Task ExpectNoLassoFromAsync()
    {
        await Page.Mouse.MoveAsync(50, 450);
        await Page.Mouse.DownAsync();
        await Page.Mouse.MoveAsync(600, 250, new() { Steps = 5 });

        await Expect(Page.Locator(".ren-popup-lasso")).ToHaveCountAsync(0);

        await Page.Mouse.UpAsync();

        Expect((await PopupAsync("Chart 1")).Selected).ToBe(false);
        Expect((await PopupAsync("Chart 2")).Selected).ToBe(false);
    }

    // Puts an element of the given style, under where a lasso starts, with the given mousedown
    // handler.
    private Task AddElementUnderTheLassoAsync(string style, string? mouseDownHandler = null) => Page.EvaluateAsync("""
        ([style, mouseDownHandler]) => {
            const element = document.createElement("div");
            element.style.cssText =
                "position: absolute; left: 0; top: 400px; width: 300px; height: 100px; " + style;
            if (mouseDownHandler) element.addEventListener("mousedown", new Function("e", mouseDownHandler));
            document.body.appendChild(element);
        }
        """, new[] { style, mouseDownHandler });

    [TestMethod("Lasso_DraggedFromASash_DoesNotStart")]
    public async Task Lasso_DraggedFromASash_DoesNotStart()
    {
        await OpenAsync();

        // As a sash between two panes shows that it's dragged to resize them.
        await AddElementUnderTheLassoAsync("cursor: ns-resize");

        await ExpectNoLassoFromAsync();
    }

    // Chrome hides scroll bars when headless, so borders stand in for them: they too are part of the
    // element past its client width and height.
    [TestMethod]
    [DataRow("border-right: 270px solid grey", DisplayName = "Lasso_DraggedFromAVerticalScrollBar_DoesNotStart")]
    [DataRow("border-bottom: 70px solid grey", DisplayName = "Lasso_DraggedFromAHorizontalScrollBar_DoesNotStart")]
    public async Task Lasso_DraggedFromAScrollBar_DoesNotStart(string border)
    {
        await OpenAsync();
        await AddElementUnderTheLassoAsync("box-sizing: border-box; " + border);

        await ExpectNoLassoFromAsync();
    }

    [TestMethod("Lasso_DraggedFromAnElementThatTakesThePress_DoesNotStart")]
    public async Task Lasso_DraggedFromAnElementThatTakesThePress_DoesNotStart()
    {
        await OpenAsync();
        await AddElementUnderTheLassoAsync("", "e.preventDefault()");

        await ExpectNoLassoFromAsync();
    }

    [TestMethod("Lasso_DraggedOnAPageWithNoPopups_DoesNotStart")]
    public async Task Lasso_DraggedOnAPageWithNoPopups_DoesNotStart()
    {
        await OpenAsync();
        await Page.EvaluateAsync("""
            () => document.querySelectorAll(".ren-report-popup-window")
                .forEach(_window => _window.remove())
            """);

        await Page.Mouse.MoveAsync(50, 450);
        await Page.Mouse.DownAsync();
        await Page.Mouse.MoveAsync(600, 250, new() { Steps = 5 });

        await Expect(Page.Locator(".ren-popup-lasso")).ToHaveCountAsync(0);

        await Page.Mouse.UpAsync();
    }

    [TestMethod("Lasso_FeatureFlagOff_SelectsNothing")]
    public async Task Lasso_FeatureFlagOff_SelectsNothing()
    {
        await OpenAsync();
        await Page.EvaluateAsync("() => Ren.configure({ featureFlags: { popupLasso: false } })");

        await LassoAsync(600);

        Expect((await PopupAsync("Chart 1")).Selected).ToBe(false);
        Expect((await PopupAsync("Chart 2")).Selected).ToBe(false);
    }

    [TestMethod("Selection_OneDraggedByItsTitleBar_MovesTheOthersWithIt")]
    public async Task Selection_OneDraggedByItsTitleBar_MovesTheOthersWithIt()
    {
        await OpenAsync();
        await LassoAsync(600);
        var before = await PopupAsync("Chart 2");

        var (x, y) = await PointOnChart1Async(".ren-report-popup-window__title-bar-drag-handle");
        await DragMouseAsync(x, y, 40, 70);

        var after = await PopupAsync("Chart 2");

        Expect(after.Left - before.Left).ToBeCloseTo(40, 0);
        Expect(after.Top - before.Top).ToBeCloseTo(70, 0);
        Expect(after.Width).ToBe(before.Width);
        Expect(after.Height).ToBe(before.Height);
    }

    [TestMethod("Selection_OneResized_StretchesTheGroup")]
    public async Task Selection_OneResized_StretchesTheGroup()
    {
        await OpenAsync();
        await LassoAsync(600);

        // Chart 1's right edge, 300px from the group's left edge, moved 60px right stretches the
        // group across by 1.2 from its left edge, so Chart 2 is 1.2 times as wide and as far.
        var (x, y) = await PointOnChart1Async(".ren-report-popup-window__resize-handle--right");
        await DragMouseAsync(x, y, 60, 0);

        var chart1 = await PopupAsync("Chart 1");
        var chart2 = await PopupAsync("Chart 2");

        Expect(chart1.Width).ToBeCloseTo(360, 0);
        Expect(chart2.Left).ToBeCloseTo(100 + 400 * 1.2, 0);
        Expect(chart2.Width).ToBeCloseTo(360, 0);
        Expect(chart2.Height).ToBeCloseTo(200, 0);
    }

    [TestMethod("Selection_UnselectedPopupResized_LeavesTheOthers")]
    public async Task Selection_UnselectedPopupResized_LeavesTheOthers()
    {
        await OpenAsync();
        await LassoAsync(200);

        var (x, y) = await PointOnChart1Async(".ren-report-popup-window__resize-handle--right");
        await Page.Mouse.ClickAsync(50, 450);
        await DragMouseAsync(x, y, 60, 0);

        var chart2 = await PopupAsync("Chart 2");

        Expect(chart2.Left).ToBeCloseTo(500, 0);
        Expect(chart2.Width).ToBeCloseTo(300, 0);
    }
}
