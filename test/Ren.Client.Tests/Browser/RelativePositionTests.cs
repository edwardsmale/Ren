using System.Text.RegularExpressions;

namespace Ren.Client.Tests.Browser;

[TestClass]
public class RelativePositionTests : BrowserTest
{
    private const string Fixture = "relative-position.html";
    private const string DragFixture = "relative-position-drag.html";
    private const string NoCirclesDragFixture = "relative-position-drag-no-circles.html";

    // The filter module's window's top-left, as an offset from the grid's bottom-left.
    private const string OffsetFromGridBottomLeft = """
        () => {
            const visualisations = Ren.VisualisationCollection.getVisualisations();
            const grid = visualisations.find(v => v.settingsId === "PositionedGrid");
            const filters = visualisations.find(v => v.visualisationTypeName === "FilterModule");
            const gridRect = Ren.PopupRelativePositioning.getBoxRect(
                Ren.PopupRelativePositioning.getBox(grid));;
            const windowRect =
                Ren.PopupRelativePositioning.getPopupWindow(filters).getBoundingClientRect();
            return Math.round(windowRect.left - gridRect.left) + "," +
                Math.round(windowRect.top - gridRect.bottom);
        }
        """;

    // How the filter module is positioned, as its settings say.
    private const string Positioning = """
        () => {
            const filters = Ren.VisualisationCollection.getVisualisations()
                .find(v => v.visualisationTypeName === "FilterModule");
            return (filters.positionedRelativeTo ?? "page") + " " +
                (filters.positionedRelativeToCorner ?? "-") + " " +
                Math.round(parseFloat(filters.popupLeft)) + "," +
                Math.round(parseFloat(filters.popupTop));
        }
        """;

    // A point on screen, as "x,y": a corner of the grid, or the middle of the filter module's
    // window's drag handle.
    private const string Point = """
        (what) => {
            const visualisations = Ren.VisualisationCollection.getVisualisations();
            if (what === "handle") {
                const filters = visualisations.find(v => v.visualisationTypeName === "FilterModule");
                const handle = Ren.PopupRelativePositioning.getPopupWindow(filters)
                    .querySelector(".ren-report-popup-window__title-bar-drag-handle");
                const rect = handle.getBoundingClientRect();
                return (rect.left + rect.width / 2) + "," + (rect.top + rect.height / 2);
            }
            const grid = visualisations.find(v => v.settingsId === "PositionedGrid");
            const rect = Ren.PopupRelativePositioning.getBoxRect(
                Ren.PopupRelativePositioning.getBox(grid));;
            const point = Ren.PopupRelativePositioning.getCornerPoint(rect, what);
            return point.x + "," + point.y;
        }
        """;

    private async Task<(float X, float Y)> PointAsync(string what)
    {
        var parts = (await EvaluateAsync<string>(Point, what)).Split(',');

        return (float.Parse(parts[0]), float.Parse(parts[1]));
    }

    // Waits for the popup to be shown, too, which it isn't until the grid it's positioned by has
    // stopped changing size, as until then a click where it is goes to the page behind it.
    private async Task OpenFixtureAsync(string fixture)
    {
        await Ren.OpenAsync(fixture);
        await Expect(Page.Locator(".ren-filter-module")).ToHaveCountAsync(1);
        await Expect(Page.Locator(".ren-report-popup-window--awaiting-anchor")).ToHaveCountAsync(0);
    }

    // Corners are offered only in the report's edit mode, and only then can a popped-in window be
    // dragged, so this puts the report header and its Edit toggle on the page, which a fixture
    // page doesn't have, and clicks it.
    private async Task EnableEditModeAsync()
    {
        await Page.EvaluateAsync("() => window.Ren.ReportHeaderModule.initialise('body')");
        await Page.Locator(".ren-report-header-module").WaitForAsync(new() { State = Microsoft.Playwright.WaitForSelectorState.Attached });
        await Page.EvaluateAsync("() => window.Ren.ReportEditModeModule.initialise()");

        await Page.Locator(".js-ren-report-edit-mode-module").ClickAsync();
        await Poll(() => Page.EvaluateAsync<bool>("() => window.Ren.ReportEditModeModule.getIsEditMode()")).ToBe(true);
    }

    // Pops the filter module's window out, as only a floating window has the buttons to maximise
    // and minimise it.
    private async Task PopOutAsync()
    {
        await Page.EvaluateAsync("""
            () => Ren.VisualisationCollection.getVisualisations()
                .find(v => v.visualisationTypeName === "FilterModule").popup.revertPopIn()
            """);
        await Expect(Page.Locator(".ren-report-popup-window--popped-in")).ToHaveCountAsync(0);
        await Poll(() => EvaluateAsync<string>(OffsetFromGridBottomLeft)).ToBe("5,20");
    }

    private async Task OpenForDraggingAsync(string fixture)
    {
        await OpenFixtureAsync(fixture);
        await EnableEditModeAsync();
    }

    private async Task StartDragAsync()
    {
        var handle = await PointAsync("handle");

        await Page.Mouse.MoveAsync(handle.X, handle.Y);
        await Page.Mouse.DownAsync();
    }

    // Drags the mouse onto a corner of the grid, then away from it to the given offset.
    private async Task DragOverCornerAsync(string corner, float awayX, float awayY)
    {
        var point = await PointAsync(corner);

        await Page.Mouse.MoveAsync(point.X, point.Y, new() { Steps = 10 });
        await Page.Mouse.MoveAsync(point.X + awayX, point.Y + awayY, new() { Steps = 5 });
    }

    [TestMethod("a popup positioned relative to a corner opens at its offset from it")]
    public async Task PopupOpensAtItsOffsetFromTheCorner()
    {
        await OpenFixtureAsync(Fixture);

        await Poll(() => EvaluateAsync<string>(OffsetFromGridBottomLeft)).ToBe("5,20");
    }

    [TestMethod("a popup positioned relative to a corner is hidden until the other has rendered")]
    public async Task PopupIsHiddenUntilTheOtherHasRendered()
    {
        // The data is held back, so the grid can't render, while the filter module's window opens.
        var releaseData = new TaskCompletionSource();

        await Page.RouteAsync(url => url.EndsWith("/data/StackedFilters"), async route =>
        {
            await releaseData.Task;
            await route.ContinueAsync();
        });

        await Page.GotoAsync("/test/browser/fixtures/" + Fixture);

        var popupWindow = Page.Locator(".ren-report-popup-window");

        await Expect(popupWindow).ToHaveCountAsync(1);
        await Expect(popupWindow).ToHaveClassAsync(new Regex("ren-report-popup-window--awaiting-anchor"));
        await Expect(popupWindow).ToBeHiddenAsync();

        releaseData.SetResult();

        await Expect(Page.Locator(".ren-filter-module")).ToBeVisibleAsync();
        await Expect(popupWindow).Not.ToHaveClassAsync(new Regex("ren-report-popup-window--awaiting-anchor"));
        await Poll(() => EvaluateAsync<string>(OffsetFromGridBottomLeft)).ToBe("5,20");
    }

    [TestMethod("a popup positioned relative to a corner isn't seen to move as the other settles")]
    public async Task PopupIsNotSeenToMoveAsTheOtherSettles()
    {
        // Records where the window is in each frame in which it can be seen, for the first two
        // seconds, over which the grid's stat bar renders after the grid, making it taller.
        await Page.AddInitScriptAsync("""
            window.relativePositionTops = [];
            const start = performance.now();
            const record = () => {
                const popupWindow = document.querySelector(".ren-report-popup-window");
                if (popupWindow &&
                    !popupWindow.classList.contains("ren-report-popup-window--awaiting-anchor")) {
                    const top = Math.round(popupWindow.getBoundingClientRect().top);
                    if (!window.relativePositionTops.includes(top)) {
                        window.relativePositionTops.push(top);
                    }
                }
                if (performance.now() - start < 2000) requestAnimationFrame(record);
            };
            requestAnimationFrame(record);
            """);

        await OpenFixtureAsync(Fixture);
        await Poll(() => EvaluateAsync<string>(OffsetFromGridBottomLeft)).ToBe("5,20");
        await Page.WaitForTimeoutAsync(2000);

        Expect(await EvaluateAsync<int[]>("() => window.relativePositionTops")).ToHaveLength(1);
    }

    // How far, in whole pixels, the report context's bottom is below the filter module's window's.
    private const string ReportContextBelowWindow = """
        () => {
            const filters = Ren.VisualisationCollection.getVisualisations()
                .find(v => v.visualisationTypeName === "FilterModule");
            const windowRect =
                Ren.PopupRelativePositioning.getPopupWindow(filters).getBoundingClientRect();
            const reportContextRect =
                document.querySelector(".js-ren-report-context").getBoundingClientRect();
            return Math.round(reportContextRect.bottom - windowRect.bottom);
        }
        """;

    [TestMethod("a popped-in popup positioned relative to a corner has room made for it, and a gap below it")]
    public async Task PoppedInPopupHasRoomMadeForIt()
    {
        await OpenFixtureAsync(Fixture);
        await Poll(() => EvaluateAsync<string>(OffsetFromGridBottomLeft)).ToBe("5,20");

        await Poll(() => EvaluateAsync<int>(ReportContextBelowWindow)).ToBe(16);
    }

    [TestMethod("the room made for a popup positioned relative to a corner is given back as it moves up")]
    public async Task RoomIsGivenBackAsThePopupMovesUp()
    {
        await OpenFixtureAsync(Fixture);
        await Poll(() => EvaluateAsync<int>(ReportContextBelowWindow)).ToBe(16);

        await Page.EvaluateAsync("""
            () => {
                const filters = Ren.VisualisationCollection.getVisualisations()
                    .find(v => v.visualisationTypeName === "FilterModule");
                filters.popupTop = -150;
                Ren.PopupRelativePositioning.scheduleUpdate();
            }
            """);

        await Poll(() => EvaluateAsync<string>(OffsetFromGridBottomLeft)).ToBe("5,-150");
        await Poll(() => EvaluateAsync<int>(ReportContextBelowWindow)).ToBeGreaterThan(16);
    }

    [TestMethod("a popup positioned relative to a corner follows it as the other grows")]
    public async Task PopupFollowsTheCornerAsTheOtherGrows()
    {
        await OpenFixtureAsync(Fixture);
        await Poll(() => EvaluateAsync<string>(OffsetFromGridBottomLeft)).ToBe("5,20");

        await Page.EvaluateAsync("""
            () => {
                const grid = Ren.VisualisationCollection.getVisualisations()
                    .find(v => v.settingsId === "PositionedGrid");
                const box = Ren.PopupRelativePositioning.getBox(grid);
                box.style.height = (box.getBoundingClientRect().height + 80) + "px";
            }
            """);

        await Poll(() => EvaluateAsync<string>(OffsetFromGridBottomLeft)).ToBe("5,20");
    }

    [TestMethod("resizing a popup positioned relative to a corner by its left edge keeps it where it is")]
    public async Task ResizingByTheLeftEdgeKeepsTheNewOffset()
    {
        await OpenForDraggingAsync(Fixture);
        await Poll(() => EvaluateAsync<string>(OffsetFromGridBottomLeft)).ToBe("5,20");

        var handle = (await Page.Locator(".ren-report-popup-window__resize-handle--left").First.BoundingBoxAsync())!;
        var x = handle.X + handle.Width / 2;
        var y = handle.Y + handle.Height / 2;

        await Page.Mouse.MoveAsync(x, y);
        await Page.Mouse.DownAsync();
        await Page.Mouse.MoveAsync(x + 40, y, new() { Steps = 5 });
        await Page.Mouse.UpAsync();

        // As far as the window's least width lets it go, and kept there rather than put back.
        await Poll(() => EvaluateAsync<string>(OffsetFromGridBottomLeft)).Not.ToBe("5,20");
        var offset = await EvaluateAsync<string>(OffsetFromGridBottomLeft);
        await Page.WaitForTimeoutAsync(500);
        Expect(await EvaluateAsync<string>(OffsetFromGridBottomLeft)).ToBe(offset);
        Expect(await EvaluateAsync<string>(Positioning)).ToBe("PositionedGrid BottomLeft " + offset);
    }

    [TestMethod("a maximised popup positioned relative to a corner stays maximised, and is put back by it when restored")]
    public async Task MaximisingLeavesTheWindowMaximised()
    {
        await OpenForDraggingAsync(Fixture);
        await Poll(() => EvaluateAsync<string>(OffsetFromGridBottomLeft)).ToBe("5,20");

        await PopOutAsync();

        var maximiseButton = Page.Locator(".ren-report-popup-window__maximise-button").First;

        await maximiseButton.ClickAsync();
        await Expect(Page.Locator(".ren-report-popup-window--maximised")).ToHaveCountAsync(1);

        var maximised = await EvaluateAsync<string>(OffsetFromGridBottomLeft);
        Expect(maximised).Not.ToBe("5,20");
        await Page.WaitForTimeoutAsync(500);
        Expect(await EvaluateAsync<string>(OffsetFromGridBottomLeft)).ToBe(maximised);

        await maximiseButton.ClickAsync();

        await Poll(() => EvaluateAsync<string>(OffsetFromGridBottomLeft)).ToBe("5,20");
        Expect(await EvaluateAsync<string>(Positioning)).ToBe("PositionedGrid BottomLeft 5,20");
    }

    [TestMethod("a minimised popup positioned relative to a corner stays minimised, and is put back by it when restored")]
    public async Task MinimisingLeavesTheWindowMinimised()
    {
        await OpenForDraggingAsync(Fixture);
        await Poll(() => EvaluateAsync<string>(OffsetFromGridBottomLeft)).ToBe("5,20");

        await PopOutAsync();

        var minimiseButton = Page.Locator(".ren-report-popup-window__minimise-button").First;

        await minimiseButton.ClickAsync();
        await Expect(Page.Locator(".ren-report-popup-window--minimised")).ToHaveCountAsync(1);

        var minimised = await EvaluateAsync<string>(OffsetFromGridBottomLeft);
        Expect(minimised).Not.ToBe("5,20");
        await Page.WaitForTimeoutAsync(500);
        Expect(await EvaluateAsync<string>(OffsetFromGridBottomLeft)).ToBe(minimised);

        await minimiseButton.ClickAsync();

        await Poll(() => EvaluateAsync<string>(OffsetFromGridBottomLeft)).ToBe("5,20");
        Expect(await EvaluateAsync<string>(Positioning)).ToBe("PositionedGrid BottomLeft 5,20");
    }

    // The filter module's window's top-left on the page, as "x,y".
    private const string WindowPosition = """
        () => {
            const filters = Ren.VisualisationCollection.getVisualisations()
                .find(v => v.visualisationTypeName === "FilterModule");
            const rect = Ren.PopupRelativePositioning.getPopupWindow(filters).getBoundingClientRect();
            return Math.round(rect.left) + "," + Math.round(rect.top);
        }
        """;

    [TestMethod("a popup positioned relative to a visualisation that is removed stays where it is, positioned on the page")]
    public async Task RemovingTheAnchorLeavesThePopupWhereItIs()
    {
        await OpenFixtureAsync(Fixture);
        await Poll(() => EvaluateAsync<string>(OffsetFromGridBottomLeft)).ToBe("5,20");

        var position = await EvaluateAsync<string>(WindowPosition);

        await Page.EvaluateAsync("""
            () => Ren.VisualisationCollection.destroyVisualisation(
                Ren.VisualisationCollection.getVisualisations()
                    .find(v => v.settingsId === "PositionedGrid"))
            """);

        await Poll(() => EvaluateAsync<string>(Positioning)).ToMatch("^page - ");
        Expect(await EvaluateAsync<string>(Positioning)).ToBe("page - " + position);
        Expect(await EvaluateAsync<string>(WindowPosition)).ToBe(position);
        await Expect(Page.Locator(".ren-report-popup-window--awaiting-anchor")).ToHaveCountAsync(0);
    }

    [TestMethod("dragging over a corner shows its circle picked up and an arrow")]
    public async Task DraggingOverACornerPicksItUp()
    {
        await OpenForDraggingAsync(DragFixture);

        await StartDragAsync();
        await Expect(Page.Locator(".ren-relative-position-overlay__circle")).Not.ToHaveCountAsync(0);
        await Expect(Page.Locator(".ren-relative-position-overlay__circle--picked")).ToHaveCountAsync(0);

        await DragOverCornerAsync("BottomRight", 40, 30);

        await Expect(Page.Locator(".ren-relative-position-overlay__circle--picked")).ToHaveCountAsync(1);
        await Expect(Page.Locator(".ren-relative-position-overlay__arrow-line")).ToBeVisibleAsync();

        await Page.Mouse.UpAsync();

        await Expect(Page.Locator(".ren-relative-position-overlay")).ToHaveCountAsync(0);
    }

    // A grid's element is as wide as the page, however narrow the grid.
    [TestMethod("the circles at a grid's right corners are at the right of the grid, not of the page")]
    public async Task RightCornerCirclesAreAtTheGridsRight()
    {
        await OpenForDraggingAsync(DragFixture);

        var gridRight = await Page.EvaluateAsync<int>("""
            () => {
                const grid = Ren.VisualisationCollection.getVisualisations()
                    .find(v => v.settingsId === "PositionedGrid");
                const box = Ren.PopupRelativePositioning.getBox(grid);
                return Math.round(box.querySelector(".ren-visualisation__viewport").getBoundingClientRect().right);
            }
            """);
        var pageWidth = await Page.EvaluateAsync<int>("() => document.documentElement.clientWidth");
        Expect(gridRight).ToBeLessThan(pageWidth - 100);

        await StartDragAsync();
        await Expect(Page.Locator(".ren-relative-position-overlay__circle")).Not.ToHaveCountAsync(0);

        var rightmost = await Page.EvaluateAsync<int>("""
            () => Math.round(Math.max(...[...document.querySelectorAll(".ren-relative-position-overlay__circle")]
                .map(circle => parseFloat(circle.style.left))))
            """);

        await Page.Mouse.UpAsync();

        Expect(rightmost).ToBe(gridRight);
    }

    // How many of the circles shown are at the grid's corners.
    private const string CirclesAtGridCorners = """
        () => {
            const grid = Ren.VisualisationCollection.getVisualisations()
                .find(v => v.settingsId === "PositionedGrid");
            const rect = Ren.PopupRelativePositioning.getBoxRect(
                Ren.PopupRelativePositioning.getBox(grid));
            const corners = Ren.PopupRelativePositioning.CORNERS
                .map(corner => Ren.PopupRelativePositioning.getCornerPoint(rect, corner));
            return [...document.querySelectorAll(".ren-relative-position-overlay__circle")]
                .filter(circle => corners.some(point =>
                    Math.abs(parseFloat(circle.style.left) - point.x) < 0.5 &&
                    Math.abs(parseFloat(circle.style.top) - point.y) < 0.5))
                .length;
        }
        """;

    private async Task<int> CirclesAtGridCornersWhileDraggingAsync()
    {
        await StartDragAsync();
        await Expect(Page.Locator(".ren-relative-position-overlay")).ToHaveCountAsync(1);

        var count = await EvaluateAsync<int>(CirclesAtGridCorners);

        await Page.Mouse.UpAsync();

        return count;
    }

    [TestMethod("dragging a popup shows a circle at each of the grid's corners")]
    public async Task CirclesAreShownAtTheGridsCorners()
    {
        await OpenForDraggingAsync(DragFixture);

        Expect(await CirclesAtGridCornersWhileDraggingAsync()).ToBe(4);
    }

    [TestMethod("a visualisation with suppressRelativePositioningCircles has no circles at its corners")]
    public async Task SuppressRelativePositioningCircles_SetOnTheVisualisation_ShowsNoCircles()
    {
        await OpenForDraggingAsync(NoCirclesDragFixture);

        Expect(await CirclesAtGridCornersWhileDraggingAsync()).ToBe(0);
    }

    [TestMethod("a type whose defaultOptions set suppressRelativePositioningCircles has no circles at its visualisations' corners")]
    public async Task SuppressRelativePositioningCircles_SetByTheType_ShowsNoCircles()
    {
        // Before the page's <ren-*> elements are read.
        await Page.AddInitScriptAsync("""
            document.addEventListener("DOMContentLoaded", () => {
                window.Ren.VisualisationTypes.getByTypeName("GridSet")
                    .defaultOptions.suppressRelativePositioningCircles = true;
            });
            """);

        await OpenForDraggingAsync(DragFixture);

        Expect(await CirclesAtGridCornersWhileDraggingAsync()).ToBe(0);
    }

    [TestMethod("on a page with no edit mode toggle, the page's root menu turns edit mode on")]
    public async Task OnAPageWithNoEditModeToggleTheRootMenuTurnsEditModeOn()
    {
        // A fixture page has no report header, so nowhere for the toggle.
        await OpenFixtureAsync(DragFixture);
        await Expect(Page.Locator(".js-ren-report-edit-mode-module")).ToHaveCountAsync(0);

        // Not on anything in a visualisation, such as a filter option.
        await Page.Locator(Filters.FilterModuleOption).First.ClickAsync(new() { Button = Microsoft.Playwright.MouseButton.Right });
        await Expect(Page.Locator(".ren-context-menu__item").First).ToBeVisibleAsync();
        await Expect(Page.Locator("#report-edit-mode")).ToHaveCountAsync(0);
        await Page.Keyboard.PressAsync("Escape");

        await Page.Locator(".js-background").ClickAsync(new() { Button = Microsoft.Playwright.MouseButton.Right });
        await Page.Locator("#report-edit-mode").ClickAsync();

        await Poll(() => Page.EvaluateAsync<bool>("() => window.Ren.ReportEditModeModule.getIsEditMode()")).ToBe(true);

        await StartDragAsync();
        await DragOverCornerAsync("BottomLeft", 30, 40);
        await Expect(Page.Locator(".ren-relative-position-overlay__circle--picked")).ToHaveCountAsync(1);

        await Page.Mouse.UpAsync();

        Expect(await EvaluateAsync<string>(Positioning)).ToMatch("^PositionedGrid BottomLeft ");
    }

    // A popped-in window outside edit mode shows no frame, so its empty parts look like the page.
    [TestMethod("on a page with no edit mode toggle, right-clicking an empty part of a popup offers edit mode")]
    public async Task AnEmptyPartOfAPopupsMenuTurnsEditModeOn()
    {
        await OpenFixtureAsync(Fixture);
        await Poll(() => EvaluateAsync<string>(OffsetFromGridBottomLeft)).ToBe("5,20");

        // Beside the filter module's item, which leaves the right of its window empty.
        var popupWindow = (await Page.Locator(".ren-report-popup-window").BoundingBoxAsync())!;
        var x = popupWindow.X + popupWindow.Width - 8;
        var y = popupWindow.Y + popupWindow.Height / 2;

        Expect(await Page.EvaluateAsync<string>(FormattableString.Invariant($"() => document.elementFromPoint({x}, {y}).className")))
            .ToMatch("^ren-filter-module ");

        await Page.Mouse.ClickAsync(x, y, new() { Button = Microsoft.Playwright.MouseButton.Right });
        await Page.Locator("#report-edit-mode").ClickAsync();

        await Poll(() => Page.EvaluateAsync<bool>("() => window.Ren.ReportEditModeModule.getIsEditMode()")).ToBe(true);
    }

    [TestMethod("dropping a popup after picking up a corner positions it relative to that corner")]
    public async Task DroppingPositionsRelativeToTheCorner()
    {
        await OpenForDraggingAsync(DragFixture);

        await StartDragAsync();
        await DragOverCornerAsync("BottomLeft", 30, 40);
        await Page.Mouse.UpAsync();

        var positioning = await EvaluateAsync<string>(Positioning);
        Expect(positioning).ToMatch("^PositionedGrid BottomLeft ");

        // The offset saved is where the window is from the corner.
        var offset = await EvaluateAsync<string>(OffsetFromGridBottomLeft);
        Expect(positioning).ToBe("PositionedGrid BottomLeft " + offset);
    }

    [TestMethod("returning to a picked-up corner's circle puts it down again")]
    public async Task ReturningToThePickedCornerPutsItDown()
    {
        await OpenForDraggingAsync(DragFixture);

        await StartDragAsync();
        await DragOverCornerAsync("BottomLeft", 60, 60);
        await Expect(Page.Locator(".ren-relative-position-overlay__circle--picked")).ToHaveCountAsync(1);

        await DragOverCornerAsync("BottomLeft", 60, 60);
        await Expect(Page.Locator(".ren-relative-position-overlay__circle--picked")).ToHaveCountAsync(0);
        await Expect(Page.Locator(".ren-relative-position-overlay__arrow-line")).Not.ToBeVisibleAsync();

        await Page.Mouse.UpAsync();

        Expect(await EvaluateAsync<string>(Positioning)).ToMatch("^page - ");
    }

    [TestMethod("dragging a positioned popup without changing corner keeps it there at its new offset")]
    public async Task DraggingAPositionedPopupKeepsItsCorner()
    {
        await OpenForDraggingAsync(Fixture);
        await Poll(() => EvaluateAsync<string>(OffsetFromGridBottomLeft)).ToBe("5,20");

        var handle = await PointAsync("handle");

        await StartDragAsync();
        await Expect(Page.Locator(".ren-relative-position-overlay__circle--picked")).ToHaveCountAsync(1);

        await Page.Mouse.MoveAsync(handle.X + 50, handle.Y + 60, new() { Steps = 10 });
        await Page.Mouse.UpAsync();

        Expect(await EvaluateAsync<string>(Positioning)).ToBe("PositionedGrid BottomLeft 55,80");
        await Poll(() => EvaluateAsync<string>(OffsetFromGridBottomLeft)).ToBe("55,80");
    }

    private async Task RightClickWindowAsync()
    {
        var handle = await PointAsync("handle");

        await Page.Mouse.ClickAsync(handle.X, handle.Y, new() { Button = Microsoft.Playwright.MouseButton.Right });
        await Page.Locator("#visualisation-window").HoverAsync();
    }

    [TestMethod("the Window menu's Stop anchoring leaves a popup where it is, positioned on the page")]
    public async Task StopAnchoringLeavesThePopupWhereItIs()
    {
        await OpenForDraggingAsync(Fixture);
        await Poll(() => EvaluateAsync<string>(OffsetFromGridBottomLeft)).ToBe("5,20");

        var position = await EvaluateAsync<string>(WindowPosition);

        await RightClickWindowAsync();
        await Page.Locator("#visualisation-window-stop-anchoring").ClickAsync();

        Expect(await EvaluateAsync<string>(Positioning)).ToBe("page - " + position);
        Expect(await EvaluateAsync<string>(WindowPosition)).ToBe(position);
    }

    [TestMethod("Stop anchoring isn't offered outside edit mode")]
    public async Task StopAnchoringIsNotOfferedOutsideEditMode()
    {
        await OpenFixtureAsync(Fixture);
        await EnableEditModeAsync();
        await Page.Locator(".js-ren-report-edit-mode-module").ClickAsync();
        await Poll(() => Page.EvaluateAsync<bool>("() => window.Ren.ReportEditModeModule.getIsEditMode()")).ToBe(false);

        var handle = await PointAsync("handle");

        await Page.Mouse.ClickAsync(handle.X, handle.Y, new() { Button = Microsoft.Playwright.MouseButton.Right });
        await Expect(Page.Locator(".ren-context-menu__item").First).ToBeVisibleAsync();

        // The Window submenu, where it has anything else to offer.
        if (await Page.Locator("#visualisation-window").IsVisibleAsync())
        {
            await Page.Locator("#visualisation-window").HoverAsync();
            await Expect(Page.Locator(".ren-context-menu__item").Last).ToBeVisibleAsync();
        }

        await Expect(Page.Locator("#visualisation-window-stop-anchoring")).ToHaveCountAsync(0);
    }

    [TestMethod("resetting a popup positioned relative to a corner puts it back at its offset from it")]
    public async Task ResettingPutsThePopupBackAtItsOffset()
    {
        await OpenFixtureAsync(Fixture);
        await Poll(() => EvaluateAsync<string>(OffsetFromGridBottomLeft)).ToBe("5,20");

        // Moved, then positioned on the page instead, before being reset.
        await Page.EvaluateAsync("""
            () => {
                const filters = Ren.VisualisationCollection.getVisualisations()
                    .find(v => v.visualisationTypeName === "FilterModule");
                filters.popupLeft = 60;
                filters.popupTop = 90;
                Ren.PopupRelativePositioning.scheduleUpdate();
            }
            """);
        await Poll(() => EvaluateAsync<string>(OffsetFromGridBottomLeft)).ToBe("60,90");

        await Page.EvaluateAsync("""
            () => Ren.PopupRelativePositioning.stopPositioningRelatively(
                Ren.VisualisationCollection.getVisualisations()
                    .find(v => v.visualisationTypeName === "FilterModule"))
            """);
        Expect(await EvaluateAsync<string>(Positioning)).ToMatch("^page - ");

        await Page.EvaluateAsync("""
            () => Ren.VisualisationOriginalSettings.reset(
                Ren.VisualisationCollection.getVisualisations()
                    .find(v => v.visualisationTypeName === "FilterModule"))
            """);

        await Poll(() => EvaluateAsync<string>(OffsetFromGridBottomLeft)).ToBe("5,20");
        Expect(await EvaluateAsync<string>(Positioning)).ToBe("PositionedGrid BottomLeft 5,20");
        await Page.WaitForTimeoutAsync(500);
        Expect(await EvaluateAsync<string>(OffsetFromGridBottomLeft)).ToBe("5,20");
    }

    [TestMethod("a popup positioned relative to a corner is saved with it")]
    public async Task PositioningIsSaved()
    {
        await OpenFixtureAsync(Fixture);

        var visualisation = (await Ren.SavedSettingsAsync())!["visualisations"]![0]!;

        Expect((string?)visualisation["positionedRelativeTo"]).ToBe("PositionedGrid");
        Expect((string?)visualisation["positionedRelativeToCorner"]).ToBe("BottomLeft");
        Expect((int?)visualisation["popupLeft"]).ToBe(5);
        Expect((int?)visualisation["popupTop"]).ToBe(20);
    }
}
