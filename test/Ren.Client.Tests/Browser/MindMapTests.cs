using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Microsoft.Playwright;

namespace Ren.Client.Tests.Browser;

// These tests cover a mind map: drawing its branches with their text on their flat lines, and
// adding, editing, moving, shaping and colouring branches, its centre and its labels.
[TestClass]
public class MindMapTests : BrowserTest
{
    private const string Fixture = "mind-map.html";

    // Gets the saved map's branches: from its entry in the settings' visualisations, or, for a map
    // declared as markup, from its saved properties.
    private const string SavedBranches = """
        () => {
            const settings = window.Ren.ReportSerializer.getReportSettingsObject(false);
            const map = (settings.visualisations ?? [])
                .find(visualisation => visualisation.visualisationTypeName === "MindMap") ??
                Object.values(settings.visualisationProperties ?? {})
                    .find(properties => properties.mindMapBranches);
            return map.mindMapBranches;
        }
        """;

    // Gets each saved branch as "text < parent's text", or "text < centre".
    private Task<string[]> GetSavedTreeAsync() => Page.EvaluateAsync<string[]>($$"""
        () => {
            const branches = ({{SavedBranches}})();
            return branches
                .map(branch => branch.text + " < " +
                    (branches.find(other => other.id === branch.parentId)?.text ?? "centre"))
                .sort();
        }
        """);

    // Gets one of a saved branch's properties, by its text, as a string.
    private Task<string?> GetSavedBranchPropertyAsync(string text, string property) =>
        Page.EvaluateAsync<string?>($$"""
            ([text, property]) => {
                const branch = ({{SavedBranches}})().find(branch => branch.text === text);
                const value = branch?.[property];
                return value === undefined || value === null ? null : String(value);
            }
            """, new[] { text, property });

    private ILocator Text(string text) => Page.Locator(".ren-mind-map__branch-text", new()
    {
        HasTextRegex = new Regex("^" + Regex.Escape(text) + "$")
    });

    private async Task OpenAsync()
    {
        await Ren.OpenAsync(Fixture);
        await Expect(Page.Locator(".ren-mind-map__branch-text")).ToHaveCountAsync(7);
    }

    private async Task<LocatorBoundingBoxResult> BoxAsync(ILocator locator) =>
        (await locator.BoundingBoxAsync())!;

    private async Task RightClickAndChooseAsync(ILocator locator, string itemId)
    {
        await locator.ClickAsync(new() { Button = MouseButton.Right });
        await Page.Locator("#" + itemId).ClickAsync();
    }

    // Puts the text in the open single-line editor and presses Enter.
    private async Task EnterTextAsync(string text)
    {
        var input = Page.Locator(".qa-ren-text-editor-input");

        await input.FillAsync(text);
        await input.PressAsync("Enter");
    }

    // Puts the HTML in the open multi-line editor and presses Ctrl+Enter.
    private async Task EnterHtmlAsync(string html)
    {
        var textarea = Page.Locator(".ren-report-popup-window textarea");

        await textarea.FillAsync(html);
        await textarea.PressAsync("Control+Enter");
    }

    // Drags with the mouse from the middle of an element by the given distances.
    private async Task DragAsync(ILocator locator, float deltaX, float deltaY)
    {
        var box = await BoxAsync(locator);

        await DragMouseAsync(box.X + box.Width / 2, box.Y + box.Height / 2, deltaX, deltaY, steps: 10);
    }

    [TestMethod("a mind map shows its centre, its branches and its labels")]
    public async Task AMindMapShowsItsCentreBranchesAndLabels()
    {
        await OpenAsync();

        await Expect(Page.Locator(".ren-mind-map__centre b")).ToHaveTextAsync("plans");
        await Expect(Page.Locator(".ren-mind-map__label i")).ToHaveTextAsync("Start in spring");
        await Expect(Page.Locator("g.ren-mind-map__branch")).ToHaveCountAsync(7);
    }

    [TestMethod("a mind map is given each of the classes in moduleCssClass")]
    public async Task AMindMapIsGivenItsClasses()
    {
        var settings = JsonNode.Parse(await File.ReadAllTextAsync(
            Path.Combine(RepoFiles.Root, "test/browser/fixtures/mind-map.json")))!;

        settings["visualisations"]![0]!["moduleCssClass"] = "garden-map  wide-map";

        await Ren.OpenWithSettingsAsync(Fixture, settings);

        await Expect(Page.Locator(".ren-mind-map.garden-map.wide-map")).ToHaveCountAsync(1);
    }

    [TestMethod("each branch's text sits above its flat line, within its ends")]
    public async Task EachBranchsTextSitsAboveItsFlatLine()
    {
        await OpenAsync();

        var misplaced = await Page.EvaluateAsync<string[]>("""
            () => Array.from(document.querySelectorAll(".ren-mind-map__branch-text"))
                .filter(text => {
                    const id = text.getAttribute("data-branch-id");
                    const line = document.querySelector(
                        "g[data-branch-id='" + id + "'] .ren-mind-map__branch-line").getBoundingClientRect();
                    const box = text.getBoundingClientRect();
                    return box.bottom > line.top + 1 || box.bottom < line.top - 6 ||
                        box.left < line.left - 1 || box.right > line.right + 1;
                })
                .map(text => text.textContent)
            """);

        Expect(misplaced).ToEqual(Array.Empty<string>());
    }

    [TestMethod("a branch's branches take its colour, and a main branch its own")]
    public async Task ABranchsBranchesTakeItsColour()
    {
        await OpenAsync();

        var colour = await Page.EvaluateAsync<string>("""
            () => getComputedStyle(document.querySelector("g[data-branch-id='fish']")).color
            """);

        Expect(colour).ToBe("rgb(214, 32, 79)");
    }

    [TestMethod("a branch is added to a branch from its menu, with the text entered")]
    public async Task ABranchIsAddedToABranchFromItsMenu()
    {
        await OpenAsync();

        await RightClickAndChooseAsync(Text("Pond"), "mind-map-add-branch");
        await EnterTextAsync("Lilies");

        await Expect(Text("Lilies")).ToHaveCountAsync(1);
        Expect(await GetSavedTreeAsync()).ToContain("Lilies < Pond");
    }

    [TestMethod("a main branch is added where the map was right-clicked")]
    public async Task AMainBranchIsAddedWhereTheMapWasRightClicked()
    {
        await OpenAsync();

        var centre = await BoxAsync(Page.Locator(".ren-mind-map__centre"));

        await Page.Mouse.ClickAsync(centre.X - 150, centre.Y + 150, new() { Button = MouseButton.Right });
        await Page.Locator("#mind-map-add-main-branch").ClickAsync();
        await EnterTextAsync("Shed");

        Expect(await GetSavedTreeAsync()).ToContain("Shed < centre");

        // Its line starts where the map was right-clicked, so its text ends left of there.
        var shed = await BoxAsync(Text("Shed"));
        Expect(shed.X + shed.Width).ToBeLessThan(centre.X - 150);
    }

    [TestMethod("double-clicking a branch's text edits it")]
    public async Task DoubleClickingABranchsTextEditsIt()
    {
        await OpenAsync();

        await Text("Fish").DblClickAsync();
        await EnterTextAsync("Frogs");

        await Expect(Text("Frogs")).ToHaveCountAsync(1);
        Expect(await GetSavedTreeAsync()).ToContain("Frogs < Pond");
    }

    [TestMethod("a branch moved onto another parent stays where it is")]
    public async Task ABranchMovedOntoAnotherParentStaysWhereItIs()
    {
        await OpenAsync();

        var line = Page.Locator("g[data-branch-id='mint'] .ren-mind-map__branch-line");
        var before = await BoxAsync(line);

        await RightClickAndChooseAsync(Text("Mint"), "mind-map-move-branch");
        await Expect(Page.Locator(".ren-mind-map--picking")).ToHaveCountAsync(1);
        await Text("Pond").ClickAsync();

        await Expect(Page.Locator(".ren-mind-map--picking")).ToHaveCountAsync(0);
        Expect(await GetSavedTreeAsync()).ToContain("Mint < Pond");

        // Its elbow, the right end of its line, as it goes left.  Its line is thicker on a main
        // branch's branch than on a branch's branch's.
        var after = await BoxAsync(line);
        Expect(Math.Abs(after.X + after.Width - (before.X + before.Width))).ToBeLessThan(1.5f);
        Expect(Math.Abs(after.Y + after.Height / 2 - (before.Y + before.Height / 2))).ToBeLessThan(1.5f);

        // It now takes the colour of the branch it's on.
        var colour = await Page.EvaluateAsync<string>("""
            () => getComputedStyle(document.querySelector("g[data-branch-id='mint']")).color
            """);
        Expect(colour).ToBe("rgb(214, 32, 79)");
    }

    [TestMethod("a branch moved onto the centre becomes a main branch")]
    public async Task ABranchMovedOntoTheCentreBecomesAMainBranch()
    {
        await OpenAsync();

        await RightClickAndChooseAsync(Text("Roses"), "mind-map-move-branch");
        await Page.Locator(".ren-mind-map__centre").ClickAsync();

        Expect(await GetSavedTreeAsync()).ToContain("Roses < centre");
    }

    [TestMethod("a branch can't be moved onto a branch off it, and Escape gives up")]
    public async Task ABranchCantBeMovedOntoABranchOffIt()
    {
        await OpenAsync();

        await RightClickAndChooseAsync(Text("Beds"), "mind-map-move-branch");
        await Text("Mint").ClickAsync();

        Expect(await GetSavedTreeAsync()).ToContain("Beds < centre");

        await RightClickAndChooseAsync(Text("Beds"), "mind-map-move-branch");
        await Page.Keyboard.PressAsync("Escape");

        await Expect(Page.Locator(".ren-mind-map--picking")).ToHaveCountAsync(0);
        Expect(await GetSavedTreeAsync()).ToContain("Beds < centre");
    }

    [TestMethod("dragging a branch's text moves it, with the branches off it")]
    public async Task DraggingABranchsTextMovesItWithTheBranchesOffIt()
    {
        await OpenAsync();

        var herbs = await BoxAsync(Text("Herbs"));
        var mint = await BoxAsync(Text("Mint"));
        var roses = await BoxAsync(Text("Roses"));

        await DragAsync(Text("Herbs"), -40, 60);

        var herbsAfter = await BoxAsync(Text("Herbs"));
        var mintAfter = await BoxAsync(Text("Mint"));
        var rosesAfter = await BoxAsync(Text("Roses"));

        Expect(Math.Round(herbsAfter.X - herbs.X)).ToBe(-40);
        Expect(Math.Round(herbsAfter.Y - herbs.Y)).ToBe(60);
        Expect(Math.Round(mintAfter.X - mint.X)).ToBe(-40);
        Expect(Math.Round(mintAfter.Y - mint.Y)).ToBe(60);
        Expect(Math.Round(rosesAfter.X - roses.X)).ToBe(0);

        Expect(await GetSavedBranchPropertyAsync("Herbs", "x")).ToBe("-80");
        Expect(await GetSavedBranchPropertyAsync("Herbs", "y")).ToBe("100");
    }

    [TestMethod("a branch dragged across to the other side takes its branches round with it")]
    public async Task ABranchDraggedAcrossTakesItsBranchesRound()
    {
        await OpenAsync();

        // Beds is left of the centre, with its branches off the left end of its line.
        var original = await Page.EvaluateAsync<string>("""
            () => JSON.stringify(Ren.VisualisationCollection.getVisualisations()
                .find(v => v.visualisationTypeName === "MindMap").mindMapBranches)
            """);

        await DragAsync(Text("Beds"), 420, 0);

        var beds = await BoxAsync(Text("Beds"));
        var roses = await BoxAsync(Text("Roses"));
        var herbs = await BoxAsync(Text("Herbs"));
        var mint = await BoxAsync(Text("Mint"));

        Expect(roses.X).ToBeGreaterThan(beds.X + beds.Width);
        Expect(herbs.X).ToBeGreaterThan(beds.X + beds.Width);
        Expect(mint.X).ToBeGreaterThan(herbs.X + herbs.Width);
        Expect(await GetSavedBranchPropertyAsync("Roses", "x")).ToBe("40");
        Expect(await GetSavedBranchPropertyAsync("Mint", "x")).ToBe("30");

        // Dragged back, everything is as it was.
        await DragAsync(Text("Beds"), -420, 0);

        var restored = await Page.EvaluateAsync<string>("""
            () => JSON.stringify(Ren.VisualisationCollection.getVisualisations()
                .find(v => v.visualisationTypeName === "MindMap").mindMapBranches)
            """);

        Expect(restored).ToBe(original);
    }

    [TestMethod("dragging a main branch past the map's edges and back raises no resize loop errors")]
    public async Task DraggingAMainBranchPastTheEdgesRaisesNoErrors()
    {
        await Page.AddInitScriptAsync("""
            window.pageErrors = [];
            window.addEventListener("error", e => window.pageErrors.push(e.message));
            """);

        await OpenAsync();

        var viewport = await BoxAsync(Page.Locator(".ren-mind-map__viewport"));
        var pond = await BoxAsync(Text("Pond"));
        var x = pond.X + pond.Width / 2;
        var y = pond.Y + pond.Height / 2;

        // Out past the right and bottom edges, so scroll bars come and go, and back, a few times.
        await Page.Mouse.MoveAsync(x, y);
        await Page.Mouse.DownAsync();

        for (var i = 0; i < 4; i++)
        {
            await Page.Mouse.MoveAsync(viewport.X + viewport.Width + 150, viewport.Y + viewport.Height + 120, new() { Steps = 25 });
            await Page.Mouse.MoveAsync(x, y, new() { Steps = 25 });
        }

        await Page.Mouse.MoveAsync(viewport.X + viewport.Width + 150, viewport.Y + viewport.Height + 120, new() { Steps = 25 });
        await Page.Mouse.UpAsync();
        await Page.WaitForTimeoutAsync(300);

        Expect(await Page.EvaluateAsync<string[]>("() => window.pageErrors")).ToEqual(Array.Empty<string>());
    }

    [TestMethod("dragging a branch's handle bends its curve")]
    public async Task DraggingABranchsHandleBendsItsCurve()
    {
        await OpenAsync();

        var handle = Page.Locator("g[data-branch-id='paths'] .ren-mind-map__bend-handle");
        var before = await Page.Locator("g[data-branch-id='paths'] .ren-mind-map__branch-curve").GetAttributeAsync("d");

        await DragAsync(handle, 30, -30);

        var after = await Page.Locator("g[data-branch-id='paths'] .ren-mind-map__branch-curve").GetAttributeAsync("d");

        Expect(after).Not.ToBe(before);
        Expect(await GetSavedBranchPropertyAsync("Paths", "bend")).Not.ToBeNull();

        await RightClickAndChooseAsync(Text("Paths"), "mind-map-branch-curve");
        await Page.Locator("#mind-map-remove-bend").ClickAsync();

        Expect(await GetSavedBranchPropertyAsync("Paths", "bend")).ToBeNull();
        Expect(await Page.Locator("g[data-branch-id='paths'] .ren-mind-map__branch-curve").GetAttributeAsync("d")).ToBe(before);
    }

    [TestMethod("a branch's curve and direction are set from its menu")]
    public async Task ABranchsCurveAndDirectionAreSetFromItsMenu()
    {
        await OpenAsync();

        await Text("Fish").ClickAsync(new() { Button = MouseButton.Right });
        await Page.Locator("#mind-map-branch-curve").HoverAsync();
        await Page.Locator("#mind-map-curve-straight").ClickAsync();

        Expect(await GetSavedBranchPropertyAsync("Fish", "curve")).ToBe("Straight");

        var line = await BoxAsync(Page.Locator("g[data-branch-id='fish'] .ren-mind-map__branch-line"));

        await Text("Fish").ClickAsync(new() { Button = MouseButton.Right });
        await Page.Locator("#mind-map-branch-direction").HoverAsync();
        await Page.Locator("#mind-map-direction-left").ClickAsync();

        Expect(await GetSavedBranchPropertyAsync("Fish", "side")).ToBe("Left");

        // The line now goes left from where it went right from.
        var lineAfter = await BoxAsync(Page.Locator("g[data-branch-id='fish'] .ren-mind-map__branch-line"));
        Expect(Math.Abs(lineAfter.X + lineAfter.Width - line.X)).ToBeLessThan(4f);
    }

    [TestMethod("a branch's own colour is given up for its parent's from its menu")]
    public async Task ABranchsOwnColourIsGivenUp()
    {
        await OpenAsync();

        await RightClickAndChooseAsync(Text("Pond"), "mind-map-branch-clear-colour");

        Expect(await GetSavedBranchPropertyAsync("Pond", "colour")).ToBeNull();

        // The second main branch's colour.
        var colour = await Page.EvaluateAsync<string>("""
            () => getComputedStyle(document.querySelector("g[data-branch-id='fish']")).color
            """);
        Expect(colour).ToBe("rgb(214, 32, 79)");
    }

    [TestMethod("a colour picked for a branch is given to it and the branches off it")]
    public async Task AColourPickedForABranchIsGivenToIt()
    {
        await OpenAsync();

        await RightClickAndChooseAsync(Text("Herbs"), "mind-map-branch-colour");
        await Expect(Page.Locator(".ren-colour-picker-window")).ToHaveCountAsync(1);

        await Page.EvaluateAsync("""
            () => {
                const visualisation = Ren.VisualisationCollection.getVisualisations()
                    .find(v => v.visualisationTypeName === "MindMap");
                Ren.Messages.Events.colourPicked.notify(
                    "mind-map-" + visualisation.visualisationGuid + "-herbs", "#112233");
            }
            """);

        await Poll(() => GetSavedBranchPropertyAsync("Herbs", "colour")).ToBe("#112233");

        var colour = await Page.EvaluateAsync<string>("""
            () => getComputedStyle(document.querySelector("g[data-branch-id='mint']")).color
            """);
        Expect(colour).ToBe("rgb(17, 34, 51)");
    }

    // Gets one of the saved map's own properties, as a string.
    private Task<string?> GetSavedMapPropertyAsync(string property) => Page.EvaluateAsync<string?>("""
        (property) => {
            const value = window.Ren.ReportSerializer.getReportSettingsObject(false).visualisations
                .find(visualisation => visualisation.visualisationTypeName === "MindMap")[property];
            return value === undefined || value === null ? null : String(value);
        }
        """, property);

    private Task<string> BranchColourAsync(string id) => Page.EvaluateAsync<string>(
        "(id) => getComputedStyle(document.querySelector(`g[data-branch-id='${id}']`)).color", id);

    [TestMethod("a mind map's colour scheme is chosen from its menu, recolouring every branch")]
    public async Task AMindMapsColourSchemeIsChosenFromItsMenu()
    {
        await OpenAsync();

        // Held as long as a real click, so that the press is announced before the window opens.  It
        // would otherwise count as a click outside the window, which closes it.
        await Centre.ClickAsync(new() { Button = MouseButton.Right });
        await Page.Locator("#mind-map-colour-scheme").ClickAsync(new() { Delay = 100 });

        var slider = Page.Locator(".qa-ren-colour-scheme-slider");

        await Expect(Page.Locator(".ren-colour-scheme-popup__swatch")).ToHaveCountAsync(6);
        await slider.FillAsync("1");

        // Shown while the window is open: the Ocean scheme's first two colours, Pond giving up its
        // own.
        Expect(await BranchColourAsync("mint")).ToBe("rgb(3, 4, 94)");
        Expect(await BranchColourAsync("fish")).ToBe("rgb(0, 119, 182)");

        await slider.PressAsync("Enter");
        await Expect(slider).ToHaveCountAsync(0);

        await Poll(() => GetSavedMapPropertyAsync("colourScheme")).ToBe("1");
        Expect(await GetSavedBranchPropertyAsync("Pond", "colour")).ToBeNull();
    }

    [TestMethod("a mind map's effects reach its branches and its centre's outline, and are kept")]
    public async Task AMindMapsEffectsAreSetFromItsMenu()
    {
        await OpenAsync();

        // Offered once, not again with the visualisation's own items.
        await Centre.ClickAsync(new() { Button = MouseButton.Right });
        await Expect(Page.Locator("#visualisation-effects")).ToHaveCountAsync(1);
        await Page.Locator("#visualisation-effects").ClickAsync();

        await Page.Locator(".qa-ren-visualisation-effects-input").Last.FillAsync("100");

        Task<string[]> FiltersAsync() => Page.EvaluateAsync<string[]>("""
            () => [
                document.querySelector(".ren-mind-map__branch").parentNode,
                document.querySelector(".ren-mind-map__centre-outline"),
                document.querySelector(".ren-mind-map__centre-background")
            ].map(element => element.style.filter)
            """);

        Expect(string.Join("|", await FiltersAsync())).ToBe("invert(100%)|invert(100%)|");
        await Poll(() => GetSavedMapPropertyAsync("effectInvert")).ToBe("100");

        // Kept as the map is drawn again.
        await Page.Locator(".qa-ren-visualisation-effects-ok").ClickAsync();
        await Expect(Page.Locator(".qa-ren-visualisation-effects-ok")).ToHaveCountAsync(0);
        await DragAsync(Text("Roses"), 20, 10);

        Expect(string.Join("|", await FiltersAsync())).ToBe("invert(100%)|invert(100%)|");
    }

    [TestMethod("removing a branch with branches off it asks first, and removes them too")]
    public async Task RemovingABranchWithBranchesOffItAsksFirst()
    {
        await OpenAsync();

        await RightClickAndChooseAsync(Text("Herbs"), "mind-map-remove-branch");
        await Page.Locator(".js-ren-popup-confirm-yes").ClickAsync();

        await Expect(Page.Locator(".ren-mind-map__branch-text")).ToHaveCountAsync(5);
        Expect(await GetSavedTreeAsync()).Not.ToContain("Mint < Herbs");
    }

    [TestMethod("the centre's HTML is edited from its menu")]
    public async Task TheCentresHtmlIsEditedFromItsMenu()
    {
        await OpenAsync();

        await RightClickAndChooseAsync(Page.Locator(".ren-mind-map__centre"), "mind-map-edit-centre");
        await EnterHtmlAsync("Our <em>garden</em>");

        await Expect(Page.Locator(".ren-mind-map__centre em")).ToHaveTextAsync("garden");
    }

    [TestMethod("a label is added where the map was right-clicked, and moved by dragging")]
    public async Task ALabelIsAddedWhereTheMapWasRightClicked()
    {
        await OpenAsync();

        // Clear of the branches, level with the middle of the centre.
        var centre = await BoxAsync(Page.Locator(".ren-mind-map__centre"));
        var x = centre.X + centre.Width + 60;
        var y = centre.Y + centre.Height / 2;

        Expect(await Page.EvaluateAsync<bool>(
            "([x, y]) => !document.elementFromPoint(x, y).closest('[data-branch-id], [data-label-id]')",
            new[] { (double)x, (double)y })).ToBe(true);

        await Page.Mouse.ClickAsync(x, y, new() { Button = MouseButton.Right });
        await Page.Locator("#mind-map-add-label").ClickAsync();
        await EnterHtmlAsync("<u>Water weekly</u>");

        var label = Page.Locator(".ren-mind-map__label", new() { Has = Page.Locator("u") });
        var box = await BoxAsync(label);

        Expect(Math.Abs(box.X - x)).ToBeLessThan(1.5f);
        Expect(Math.Abs(box.Y - y)).ToBeLessThan(1.5f);

        await DragAsync(label, 25, 35);

        var moved = await BoxAsync(label);

        Expect(Math.Round(moved.X - box.X)).ToBe(25);
        Expect(Math.Round(moved.Y - box.Y)).ToBe(35);
    }

    private ILocator Label => Page.Locator(".ren-mind-map__label");

    private Task<string> LabelStyleAsync(string property) => StyleAsync(Label, property);

    private Task<string> StyleAsync(ILocator locator, string property) => locator.EvaluateAsync<string>(
        "(element, property) => getComputedStyle(element)[property]",
        property);

    [TestMethod("all labels' styles are set from a label's menu, its own styles win over them, and both are kept")]
    public async Task AllLabelsStylesAreSetFromALabelsMenu()
    {
        await OpenAsync();

        // A second label, clear of the branches, level with the middle of the centre.
        var centre = await BoxAsync(Page.Locator(".ren-mind-map__centre"));

        await Page.Mouse.ClickAsync(
            centre.X + centre.Width + 60,
            centre.Y + centre.Height / 2,
            new() { Button = MouseButton.Right });
        await Page.Locator("#mind-map-add-label").ClickAsync();
        await EnterHtmlAsync("<u>Water weekly</u>");

        var first = Label.First;
        var second = Page.Locator(".ren-mind-map__label", new() { Has = Page.Locator("u") });

        await RightClickAndChooseAsync(first, "mind-map-all-label-styles");
        await EnterTextAsync("color: rgb(0, 128, 0); font-weight: 700");

        Expect(await StyleAsync(first, "color")).ToBe("rgb(0, 128, 0)");
        Expect(await StyleAsync(second, "color")).ToBe("rgb(0, 128, 0)");

        await RightClickAndChooseAsync(first, "mind-map-label-styles");
        await EnterTextAsync("color: rgb(255, 0, 0)");

        Expect(await StyleAsync(first, "color")).ToBe("rgb(255, 0, 0)");
        Expect(await StyleAsync(first, "fontWeight")).ToBe("700");
        Expect(await StyleAsync(second, "color")).ToBe("rgb(0, 128, 0)");

        await Ren.OpenWithSettingsAsync(Fixture, await Ren.SavedSettingsAsync());

        await Expect(Label).ToHaveCountAsync(2);
        Expect(await StyleAsync(Label.First, "color")).ToBe("rgb(255, 0, 0)");
        Expect(await StyleAsync(second, "color")).ToBe("rgb(0, 128, 0)");
    }

    [TestMethod("a label's styles are set from its menu, leave it where it is, and are kept")]
    public async Task ALabelsStylesAreSetFromItsMenu()
    {
        await OpenAsync();

        var box = await BoxAsync(Label);

        await RightClickAndChooseAsync(Label, "mind-map-label-styles");
        await EnterTextAsync("color: rgb(0, 128, 0); background-color: rgb(255, 255, 0)");

        Expect(await LabelStyleAsync("color")).ToBe("rgb(0, 128, 0)");
        Expect(await LabelStyleAsync("backgroundColor")).ToBe("rgb(255, 255, 0)");

        // From a stylesheet, not the label's own style attribute.
        Expect(await Label.GetAttributeAsync("style")).Not.ToContain("color");

        var styled = await BoxAsync(Label);

        Expect(Math.Round(styled.X - box.X)).ToBe(0);
        Expect(Math.Round(styled.Y - box.Y)).ToBe(0);

        await Ren.OpenWithSettingsAsync(Fixture, await Ren.SavedSettingsAsync());

        await Expect(Label).ToHaveCountAsync(1);
        Expect(await LabelStyleAsync("color")).ToBe("rgb(0, 128, 0)");

        // Emptied, the styles are taken away.
        await RightClickAndChooseAsync(Label, "mind-map-label-styles");
        await Expect(Page.Locator(".qa-ren-text-editor-input"))
            .ToHaveValueAsync("color: rgb(0, 128, 0); background-color: rgb(255, 255, 0)");
        await EnterTextAsync("");

        Expect(await LabelStyleAsync("backgroundColor")).ToBe("rgba(0, 0, 0, 0)");
        Expect(await Page.EvaluateAsync<bool>("""
            () => !("styles" in Ren.VisualisationCollection.getVisualisations()
                .find(v => v.visualisationTypeName === "MindMap").mindMapLabels[0])
            """)).ToBe(true);
    }

    // The branch the label is attached to, or null.
    private Task<string?> LabelBranchIdAsync() => Page.EvaluateAsync<string?>("""
        () => Ren.VisualisationCollection.getVisualisations()
            .find(v => v.visualisationTypeName === "MindMap").mindMapLabels[0].branchId ?? null
        """);

    // Drags the label to line up with the left of a branch's text, the given gap above or below it.
    private async Task MoveLabelNextToAsync(string text, float gap, bool isAbove)
    {
        var label = await BoxAsync(Label);
        var branchText = await BoxAsync(Text(text));
        var top = isAbove ? branchText.Y - gap - label.Height : branchText.Y + branchText.Height + gap;

        await DragAsync(Label, branchText.X - label.X, top - label.Y);
    }

    [TestMethod("a label let go within 8px above or 16px below a branch's text is attached to it, and moves with it")]
    public async Task ALabelLetGoNearABranchMovesWithIt()
    {
        await OpenAsync();

        await MoveLabelNextToAsync("Paths", 10, isAbove: true);

        Expect(await LabelBranchIdAsync()).ToBe(null);

        await MoveLabelNextToAsync("Paths", 18, isAbove: false);

        Expect(await LabelBranchIdAsync()).ToBe(null);

        await MoveLabelNextToAsync("Paths", 14, isAbove: false);

        Expect(await LabelBranchIdAsync()).ToBe("paths");

        // Moved away again, it stays attached.
        await DragAsync(Label, -60, 40);

        Expect(await LabelBranchIdAsync()).ToBe("paths");

        var before = await BoxAsync(Label);

        await DragAsync(Text("Paths"), 30, 20);

        var after = await BoxAsync(Label);

        Expect(Math.Round(after.X - before.X)).ToBe(30);
        Expect(Math.Round(after.Y - before.Y)).ToBe(20);

        // Let go just above another branch's text, it's attached to that one instead.
        await MoveLabelNextToAsync("Pond", 2, isAbove: true);

        Expect(await LabelBranchIdAsync()).ToBe("pond");
    }

    [TestMethod("a label let go more than 150px from its branch's text is detached, staying where it was let go")]
    public async Task ALabelLetGoFarFromItsBranchIsDetached()
    {
        await OpenAsync();

        await MoveLabelNextToAsync("Paths", 2, isAbove: true);

        Expect(await LabelBranchIdAsync()).ToBe("paths");

        var paths = await BoxAsync(Text("Paths"));

        // 140px to the left of the text, it stays attached.
        var label = await BoxAsync(Label);

        await DragAsync(Label, paths.X - 140 - (label.X + label.Width), 0);

        Expect(await LabelBranchIdAsync()).ToBe("paths");

        // 160px, it's detached.
        await DragAsync(Label, -20, 0);

        Expect(await LabelBranchIdAsync()).ToBe(null);

        var detached = await BoxAsync(Label);

        // Where it was let go, give or take the rounding of its position.
        Expect(paths.X - (detached.X + detached.Width)).ToBeGreaterThan(158);
        Expect(paths.X - (detached.X + detached.Width)).ToBeLessThan(162);

        await DragAsync(Text("Paths"), 30, 0);

        Expect(Math.Round((await BoxAsync(Label)).X - detached.X)).ToBe(0);
    }

    [TestMethod("a label attached from its menu moves with its branch's parent too, and detached, stays put")]
    public async Task ALabelAttachedFromItsMenuMovesWithItsBranch()
    {
        await OpenAsync();

        var start = await BoxAsync(Label);

        await RightClickAndChooseAsync(Label, "mind-map-attach-label");
        await Text("Herbs").ClickAsync();

        await Poll(LabelBranchIdAsync).ToBe("herbs");

        // Attaching leaves it where it was.
        var attached = await BoxAsync(Label);

        Expect(Math.Round(attached.X - start.X)).ToBe(0);
        Expect(Math.Round(attached.Y - start.Y)).ToBe(0);

        // Herbs comes off Beds, so moves with it.
        await DragAsync(Text("Beds"), 40, 0);

        Expect(Math.Round((await BoxAsync(Label)).X - attached.X)).ToBe(40);

        await RightClickAndChooseAsync(Label, "mind-map-detach-label");

        await Poll(LabelBranchIdAsync).ToBe(null);

        var detached = await BoxAsync(Label);

        await DragAsync(Text("Beds"), -40, 0);

        Expect(Math.Round((await BoxAsync(Label)).X - detached.X)).ToBe(0);
    }

    [TestMethod("a label attached to a branch turns round with it, staying on the same side of its text")]
    public async Task ALabelTurnsRoundWithItsBranch()
    {
        await OpenAsync();

        await RightClickAndChooseAsync(Label, "mind-map-attach-label");
        await Text("Pond").ClickAsync();
        await Poll(LabelBranchIdAsync).ToBe("pond");

        async Task<double> LabelRightOfPondAsync()
        {
            var label = await BoxAsync(Label);
            var pond = await BoxAsync(Text("Pond"));

            return (label.X + label.Width / 2) - (pond.X + pond.Width / 2);
        }

        var before = await LabelRightOfPondAsync();

        // Pond is on the right of the centre, its text going right; dragged across, it goes left.
        await DragAsync(Text("Pond"), -500, 0);

        var after = await LabelRightOfPondAsync();

        Expect(Math.Sign(after)).ToBe(-Math.Sign(before));
    }

    [TestMethod("a label attached to a branch that is removed stays where it was")]
    public async Task ALabelAttachedToARemovedBranchStaysPut()
    {
        await OpenAsync();

        await RightClickAndChooseAsync(Label, "mind-map-attach-label");
        await Text("Fish").ClickAsync();
        await Poll(LabelBranchIdAsync).ToBe("fish");

        var before = await BoxAsync(Label);

        await RightClickAndChooseAsync(Text("Fish"), "mind-map-remove-branch");

        await Expect(Text("Fish")).ToHaveCountAsync(0);
        await Poll(LabelBranchIdAsync).ToBe(null);

        var after = await BoxAsync(Label);

        Expect(Math.Round(after.X - before.X)).ToBe(0);
        Expect(Math.Round(after.Y - before.Y)).ToBe(0);
    }

    [TestMethod("a label added from a branch's menu goes just above its text, above any already there, and moves with it")]
    public async Task ALabelAddedFromABranchsMenuGoesAboveItsText()
    {
        await OpenAsync();

        // The map's own Add label, at the point clicked, isn't offered on a branch.
        await Text("Fish").ClickAsync(new() { Button = MouseButton.Right });
        await Expect(Page.Locator("#mind-map-add-branch-label")).ToBeVisibleAsync();
        await Expect(Page.Locator("#mind-map-add-label")).ToHaveCountAsync(0);
        await Page.Locator("#mind-map-add-branch-label").ClickAsync();
        await EnterHtmlAsync("<u>Feed daily</u>");

        var first = Page.Locator(".ren-mind-map__label", new() { Has = Page.Locator("u") });
        var fish = await BoxAsync(Text("Fish"));
        var firstBox = await BoxAsync(first);

        Expect(Math.Abs(firstBox.X - fish.X)).ToBeLessThan(1.5f);
        Expect(Math.Abs(fish.Y - (firstBox.Y + firstBox.Height) - 2)).ToBeLessThan(1.5f);

        Expect(await Page.EvaluateAsync<string>("""
            () => Ren.VisualisationCollection.getVisualisations()
                .find(v => v.visualisationTypeName === "MindMap").mindMapLabels
                .find(label => label.html.includes("<u>")).branchId
            """)).ToBe("fish");

        await RightClickAndChooseAsync(Text("Fish"), "mind-map-add-branch-label");
        await EnterHtmlAsync("<s>Check the filter</s>");

        var second = Page.Locator(".ren-mind-map__label", new() { Has = Page.Locator("s") });
        var secondBox = await BoxAsync(second);

        Expect(Math.Abs(secondBox.X - fish.X)).ToBeLessThan(1.5f);
        Expect(Math.Abs(firstBox.Y - (secondBox.Y + secondBox.Height) - 2)).ToBeLessThan(1.5f);

        await DragAsync(Text("Fish"), 20, 30);

        var firstMoved = await BoxAsync(first);
        var secondMoved = await BoxAsync(second);

        Expect(Math.Round(firstMoved.X - firstBox.X)).ToBe(20);
        Expect(Math.Round(firstMoved.Y - firstBox.Y)).ToBe(30);
        Expect(Math.Round(secondMoved.X - secondBox.X)).ToBe(20);
        Expect(Math.Round(secondMoved.Y - secondBox.Y)).ToBe(30);
    }

    private ILocator InfoIcon => Page.Locator(".ren-mind-map__info-icon");

    private ILocator InfoPopup => Page.Locator(".ren-mind-map-info-popup");

    private ILocator InfoEditor => Page.Locator(".ren-text-editor-popup textarea");

    // Gets the saved HTML of the map's info icon.
    private Task<string> SavedInfoAsync() => Page.EvaluateAsync<string>("""
        () => window.Ren.ReportSerializer.getReportSettingsObject(false).visualisations
            .find(visualisation => visualisation.visualisationTypeName === "MindMap").mindMapLabels
            .find(label => label.isInfoIcon).html
        """);

    // Pastes a 3 by 2 pixel PNG into the open editor, with text beside it on the clipboard if given.
    private Task PasteImageAsync(string? text = null) => InfoEditor.EvaluateAsync("""
        async (textarea, text) => {
            const canvas = document.createElement("canvas");
            canvas.width = 3;
            canvas.height = 2;
            const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
            const clipboardData = new DataTransfer();
            clipboardData.items.add(new File([blob], "image.png", { type: "image/png" }));
            if (text) clipboardData.setData("text/plain", text);
            textarea.dispatchEvent(new ClipboardEvent("paste",
                { clipboardData, bubbles: true, cancelable: true }));
        }
        """, text);

    [TestMethod("an info icon shows its HTML in a popup when clicked, but not when dragged, and is kept")]
    public async Task AnInfoIconShowsItsHtmlInAPopup()
    {
        await OpenAsync();

        await RightClickAndChooseAsync(Text("Fish"), "mind-map-add-branch-info-icon");
        await EnterHtmlAsync("<u>Feed daily</u>");

        await Expect(InfoIcon).ToHaveCountAsync(1);
        await Expect(InfoIcon).ToHaveTextAsync("");

        var before = await BoxAsync(InfoIcon);

        await DragAsync(InfoIcon, 30, 0);

        Expect(Math.Round((await BoxAsync(InfoIcon)).X - before.X)).ToBe(30);
        await Expect(InfoPopup).ToHaveCountAsync(0);

        // It moves with its branch, as a label does.
        await DragAsync(Text("Fish"), 20, 0);

        Expect(Math.Round((await BoxAsync(InfoIcon)).X - before.X)).ToBe(50);

        var settings = await Ren.SavedSettingsAsync();

        await Ren.OpenWithSettingsAsync(Fixture, settings);

        await InfoIcon.ClickAsync();
        await Expect(InfoPopup.Locator("u")).ToHaveTextAsync("Feed daily");
    }

    [TestMethod("an info icon's open popup shows edits to its HTML, and closes when the icon is removed")]
    public async Task AnInfoIconsPopupFollowsTheIcon()
    {
        await OpenAsync();

        await RightClickAndChooseAsync(Text("Fish"), "mind-map-add-branch-info-icon");
        await EnterHtmlAsync("<u>Feed daily</u>");

        // Opened from the keyboard, and only once however often it is opened.
        await InfoIcon.Locator("button").PressAsync("Enter");
        await InfoIcon.Locator("button").PressAsync("Enter");
        await Expect(InfoPopup).ToHaveCountAsync(1);

        await InfoIcon.DispatchEventAsync("contextmenu", new { bubbles = true, button = 2 });
        await Expect(Page.Locator("#mind-map-label-styles")).ToHaveCountAsync(0);
        await Page.Locator("#mind-map-edit-label").ClickAsync();
        await InfoEditor.FillAsync("<u>Feed weekly</u>");
        await InfoEditor.PressAsync("Control+Enter");

        await Expect(InfoPopup.Locator("u")).ToHaveTextAsync("Feed weekly");

        await InfoIcon.DispatchEventAsync("contextmenu", new { bubbles = true, button = 2 });
        await Page.Locator("#mind-map-remove-label").ClickAsync();

        await Expect(InfoIcon).ToHaveCountAsync(0);
        await Expect(InfoPopup).ToHaveCountAsync(0);
    }

    [TestMethod("an image pasted into an info icon's editor is embedded in its HTML, under a short name in the editor")]
    public async Task AnImagePastedIntoAnInfoIconsEditorIsEmbedded()
    {
        await OpenAsync();

        await RightClickAndChooseAsync(Text("Fish"), "mind-map-add-branch-info-icon");
        await InfoEditor.FillAsync("<p>Pond</p>");
        await PasteImageAsync();
        await Expect(InfoEditor).ToHaveValueAsync("<p>Pond</p><img src=\"embedded-image-1\">");
        await InfoEditor.PressAsync("Control+Enter");

        var saved = await SavedInfoAsync();

        Expect(saved.StartsWith("<p>Pond</p><img src=\"data:image/png;base64,")).ToBe(true);

        var settings = await Ren.SavedSettingsAsync();

        await Ren.OpenWithSettingsAsync(Fixture, settings);

        await InfoIcon.ClickAsync();
        await Poll(() => InfoPopup.Locator("img").EvaluateAsync<int>("image => image.naturalWidth")).ToBe(3);
        await InfoPopup.EvaluateAsync("element => element.popup.closeWindow()");

        // Edited again, the image is shown by its name, and kept.
        await RightClickAndChooseAsync(InfoIcon, "mind-map-edit-label");
        await Expect(InfoEditor).ToHaveValueAsync("<p>Pond</p><img src=\"embedded-image-1\">");

        // Copied, it has the image in it.
        var copied = await InfoEditor.EvaluateAsync<string>("""
            textarea => {
                textarea.select();
                const clipboardData = new DataTransfer();
                textarea.dispatchEvent(new ClipboardEvent("copy", { clipboardData, cancelable: true }));
                return clipboardData.getData("text/plain");
            }
            """);

        Expect(copied).ToBe(saved);

        await InfoEditor.PressAsync("Control+Enter");

        Expect(await SavedInfoAsync()).ToBe(saved);
    }

    [TestMethod("text pasted into an info icon's editor with an image beside it isn't taken as the image")]
    public async Task TextPastedWithAnImageIsntTakenAsTheImage()
    {
        await OpenAsync();

        await RightClickAndChooseAsync(Text("Fish"), "mind-map-add-branch-info-icon");

        // Text with an image embedded in it is pasted with the image's name.
        await PasteImageAsync("<b>x</b><img src='data:image/png;base64,AAAA'>");

        await Expect(InfoEditor).ToHaveValueAsync("<b>x</b><img src='embedded-image-1'>");
    }

    [TestMethod("a ren-pre in an info popup is shown, follows edits and is saved as entered, and a pre is left alone")]
    public async Task ARenPreInAnInfoPopupIsShown()
    {
        const string html = "<pre>uses FirstName</pre><ren-pre>uses LastName</ren-pre>";

        await OpenAsync();

        await RightClickAndChooseAsync(Text("Fish"), "mind-map-add-branch-info-icon");
        await EnterHtmlAsync(html);
        await InfoIcon.ClickAsync();

        await Expect(InfoPopup.Locator("pre span")).ToHaveTextAsync(new[] { "LastName" });
        Expect(await StyleAsync(InfoPopup.Locator("pre").First, "white-space")).ToBe("pre");
        Expect(await SavedInfoAsync()).ToBe(html);

        // Closed and opened again, it's shown again.
        await InfoPopup.EvaluateAsync("element => element.popup.closeWindow()");
        await InfoIcon.ClickAsync();
        await Expect(InfoPopup.Locator("pre span")).ToHaveTextAsync(new[] { "LastName" });

        // Edited while it's open, the one shown before is gone.
        await RightClickAndChooseAsync(InfoIcon, "mind-map-edit-label");
        await EnterHtmlAsync("<ren-pre>uses FishName</ren-pre>");
        await Expect(InfoPopup.Locator("pre span")).ToHaveTextAsync(new[] { "FishName" });
        Expect(await Page.EvaluateAsync<int>("() => Ren.VisualisationCollection.getVisualisations('Pre').length"))
            .ToBe(1);
    }

    [TestMethod("an info popup is light until its icon's menu makes it dark, which is kept")]
    public async Task AnInfoPopupsThemeIsSetFromItsIconsMenu()
    {
        const string light = "rgb(255, 255, 255)";
        const string dark = "rgb(19, 19, 19)";

        var theme = Page.Locator("#mind-map-info-popup-theme");
        var lightItem = Page.Locator("#mind-map-info-popup-theme-light");
        var darkItem = Page.Locator("#mind-map-info-popup-theme-dark");
        var name = InfoPopup.Locator(".ren-pre__pascal-case-name");
        var ticked = new Regex("ren-is-checked");

        async Task OpenThemeMenuAsync()
        {
            await InfoIcon.DispatchEventAsync("contextmenu", new { bubbles = true, button = 2 });
            await theme.HoverAsync();
        }

        await OpenAsync();

        await RightClickAndChooseAsync(Text("Fish"), "mind-map-add-branch-info-icon");
        await EnterHtmlAsync("<ren-pre>uses FirstName</ren-pre>");
        await InfoIcon.ClickAsync();

        Expect(await StyleAsync(InfoPopup, "background-color")).ToBe(light);
        Expect(await StyleAsync(name, "color")).ToBe("rgb(74, 80, 168)");

        await OpenThemeMenuAsync();
        await Expect(theme).ToContainTextAsync("Info popup theme");
        await Expect(lightItem).ToHaveClassAsync(ticked);
        await Expect(darkItem).Not.ToHaveClassAsync(ticked);

        // The open popup changes straight away.
        await darkItem.ClickAsync();
        await Poll(() => StyleAsync(InfoPopup, "background-color")).ToBe(dark);
        Expect(await StyleAsync(name, "color")).ToBe("rgb(145, 151, 203)");
        Expect(await StyleAsync(InfoPopup.Locator(".ren-pre"), "color")).ToBe("rgb(204, 204, 204)");
        Expect(await StyleAsync(InfoPopup.Locator(".ren-report-popup-window__title-bar"), "background-color"))
            .ToBe("rgb(52, 131, 105)");

        var settings = await Ren.SavedSettingsAsync();

        await Ren.OpenWithSettingsAsync(Fixture, settings);
        await InfoIcon.ClickAsync();
        Expect(await StyleAsync(InfoPopup, "background-color")).ToBe(dark);

        await OpenThemeMenuAsync();
        await Expect(darkItem).ToHaveClassAsync(ticked);
        await lightItem.ClickAsync();
        await Poll(() => StyleAsync(InfoPopup, "background-color")).ToBe(light);
    }

    [TestMethod("a mind map's edits are kept when the report is reloaded")]
    public async Task AMindMapsEditsAreKept()
    {
        await OpenAsync();

        await RightClickAndChooseAsync(Text("Pond"), "mind-map-add-branch");
        await EnterTextAsync("Lilies");
        await RightClickAndChooseAsync(Text("Mint"), "mind-map-move-branch");
        await Text("Pond").ClickAsync();

        var settings = await Ren.SavedSettingsAsync();

        await Ren.OpenWithSettingsAsync(Fixture, settings);

        await Expect(Page.Locator(".ren-mind-map__branch-text")).ToHaveCountAsync(8);
        Expect(await GetSavedTreeAsync()).ToContain("Lilies < Pond");
        Expect(await GetSavedTreeAsync()).ToContain("Mint < Pond");
    }

    [TestMethod("a mind map declared as markup shows its HTML as its centre, and keeps its edits")]
    public async Task AMindMapDeclaredAsMarkupKeepsItsEdits()
    {
        await Ren.OpenAsync("mind-map-markup.html");
        await Expect(Page.Locator(".ren-mind-map__centre b")).ToHaveTextAsync("plans");

        await RightClickAndChooseAsync(Page.Locator(".ren-mind-map__centre"), "mind-map-add-main-branch");
        await EnterTextAsync("Beds");
        await RightClickAndChooseAsync(Text("Beds"), "mind-map-add-branch");
        await EnterTextAsync("Roses");

        var settings = await Ren.SavedSettingsAsync();

        await Ren.OpenWithSettingsAsync("mind-map-markup.html", settings);

        await Expect(Page.Locator(".ren-mind-map__branch-text")).ToHaveCountAsync(2);
        Expect(await GetSavedTreeAsync()).ToEqual(new[] { "Beds < centre", "Roses < Beds" });
        await Expect(Page.Locator(".ren-mind-map__centre b")).ToHaveTextAsync("plans");
    }

    // A point near the bottom-left of the map, where nothing is drawn.
    private async Task<(float X, float Y)> EmptyPointAsync()
    {
        var viewport = await BoxAsync(Page.Locator(".ren-mind-map__viewport"));

        return (viewport.X + 30, viewport.Y + viewport.Height - 30);
    }

    private Task DragFromAsync((float X, float Y) from, float deltaX, float deltaY) =>
        DragMouseAsync(from.X, from.Y, deltaX, deltaY, steps: 10);

    // Gets where the centre, a branch's text and a label are, as "x,y x,y x,y".
    private async Task<string> PositionsAsync()
    {
        var boxes = new[]
        {
            await BoxAsync(Page.Locator(".ren-mind-map__centre")),
            await BoxAsync(Text("Mint")),
            await BoxAsync(Page.Locator(".ren-mind-map__label"))
        };

        return string.Join(" ", boxes.Select(box => Math.Round(box.X) + "," + Math.Round(box.Y)));
    }

    private static string Moved(string positions, int deltaX, int deltaY) => string.Join(" ",
        positions.Split(' ').Select(position =>
        {
            var parts = position.Split(',');

            return (double.Parse(parts[0]) + deltaX) + "," + (double.Parse(parts[1]) + deltaY);
        }));

    private ILocator Centre => Page.Locator(".ren-mind-map__centre");

    [TestMethod("dragging a mind map's centre moves the whole map, and it stays there")]
    public async Task DraggingTheCentreMovesTheWholeMap()
    {
        await OpenAsync();

        var before = await PositionsAsync();

        await DragAsync(Centre, 60, 40);

        Expect(await PositionsAsync()).ToBe(Moved(before, 60, 40));
        Expect(await GetSavedTreeAsync()).ToContain("Mint < Herbs");

        var settings = await Ren.SavedSettingsAsync();

        await Ren.OpenWithSettingsAsync(Fixture, settings);
        await Expect(Page.Locator(".ren-mind-map__branch-text")).ToHaveCountAsync(7);

        Expect(await PositionsAsync()).ToBe(Moved(before, 60, 40));
    }

    [TestMethod("dragging an empty part of a mind map doesn't move it")]
    public async Task DraggingAnEmptyPartDoesntMoveTheMap()
    {
        await OpenAsync();

        var before = await PositionsAsync();

        await DragFromAsync(await EmptyPointAsync(), 50, 30);

        Expect(await PositionsAsync()).ToBe(before);
    }

    // How far the map's furthest right content is from its area's right edge, inside any scroll
    // bar, and whether the area scrolls across, as "space scrolls".
    private Task<string> SpaceRightOfTheMapAsync() => Page.EvaluateAsync<string>("""
        () => {
            const viewport = document.querySelector(".ren-mind-map__viewport");
            const area = viewport.getBoundingClientRect();
            let right = -Infinity;
            viewport.querySelectorAll("path, line, ellipse, .ren-mind-map__centre, .ren-mind-map__branch-text, .ren-mind-map__label")
                .forEach(e => right = Math.max(right, e.getBoundingClientRect().right));
            return Math.round(area.left + viewport.clientWidth - right) + " " +
                (viewport.scrollWidth > viewport.clientWidth);
        }
        """);

    // The area's width is fixed here, but its height follows the map's, so only the right is
    // tested; the bottom is kept clear in the same way.
    [TestMethod("a mind map scrolls only once it goes past its area's edge, not as it comes near it")]
    public async Task AMindMapScrollsOnlyOnceItGoesPastItsAreasEdge()
    {
        await OpenAsync();

        var space = int.Parse((await SpaceRightOfTheMapAsync()).Split(' ')[0]);

        // Moved to leave 30px to its right, nothing is hidden, so there's nothing to scroll to.
        await DragAsync(Centre, space - 30, 0);

        Expect(await SpaceRightOfTheMapAsync()).ToBe("30 false");

        // Moved past the edge, it scrolls.
        await DragAsync(Centre, 50, 0);

        Expect((await SpaceRightOfTheMapAsync()).Split(' ')[1]).ToBe("true");
    }

    [TestMethod("a mind map can be moved up to the left and top of its area, but not past them")]
    public async Task AMindMapCantBeMovedPastTheLeftOrTop()
    {
        await OpenAsync();

        await DragAsync(Centre, -400, -400);

        var viewport = await BoxAsync(Page.Locator(".ren-mind-map__viewport"));
        var mint = await BoxAsync(Text("Mint"));
        var roses = await BoxAsync(Text("Roses"));

        // Mint's text is furthest left, and Roses' furthest up.
        Expect(mint.X).ToBeGreaterThan(viewport.X);
        Expect(mint.X).ToBeLessThan(viewport.X + 20);
        Expect(roses.Y).ToBeGreaterThan(viewport.Y);
        Expect(roses.Y).ToBeLessThan(viewport.Y + 20);
    }

    [TestMethod("a moved mind map is put back in the middle from its menu")]
    public async Task AMovedMindMapIsPutBackInTheMiddle()
    {
        await OpenAsync();

        var before = await PositionsAsync();

        await DragAsync(Centre, 60, 40);

        var empty = await EmptyPointAsync();

        await Page.Mouse.ClickAsync(empty.X, empty.Y, new() { Button = MouseButton.Right });
        await Page.Locator("#mind-map-centre-map").ClickAsync();

        Expect(await PositionsAsync()).ToBe(before);

        var saved = await Page.EvaluateAsync<bool>("""
            () => "mindMapCentreLeft" in window.Ren.ReportSerializer.getReportSettingsObject(false)
                .visualisations.find(visualisation => visualisation.visualisationTypeName === "MindMap")
            """);
        Expect(saved).ToBe(false);
    }

    [TestMethod("a mind map is created from the page's Create menu")]
    public async Task AMindMapIsCreatedFromThePagesCreateMenu()
    {
        await Ren.OpenAsync("relative-position-drag.html");

        await Page.Mouse.ClickAsync(600, 600, new() { Button = MouseButton.Right });
        await Page.Locator(".ren-context-menu__item--submenu", new() { HasTextRegex = new Regex("^Create") }).HoverAsync();
        await Page.Locator("#create-mind-map").ClickAsync();

        await Expect(Page.Locator(".ren-report-popup-window .ren-mind-map")).ToHaveCountAsync(1);
        await Expect(Page.Locator(".ren-mind-map__centre")).ToHaveTextAsync("Central idea");
    }
}
