namespace Ren.Client.Tests.Browser;

// These tests cover recreating a visualisation with the keepUntilRendered option, which leaves its
// old content on show until the new has been drawn.
[TestClass]
public class RecreateKeepUntilRenderedTests : BrowserTest
{
    private const string Fixture = "incremental-updates.html";

    // Recreates the grid and records, in every frame until it has been rendered again, whether
    // cells can be seen in it and where the paragraph below it is.
    private const string RecordFrames = """
        const visualisation = window.getTracksVisualisation();
        const below = document.querySelector(".test-below");
        const frames = [];
        let isDone = false;

        const isShown = (cell) => {

            const box = cell.getBoundingClientRect();

            return box.height > 0 && cell.checkVisibility({ opacityProperty: true, visibilityProperty: true });
        };

        const record = () => {

            const parent = visualisation.element.parentElement;
            const cells = Array.from(parent.querySelectorAll(".ren-data-grid__cell"));

            frames.push({
                hasCells: cells.some(cell => isShown(cell) && cell.textContent.startsWith("Track ")),
                belowTop: Math.round(below.getBoundingClientRect().top),
                keptCount: parent.querySelectorAll(".ren-visualisation--kept").length
            });

            if (!isDone) requestAnimationFrame(record);
        };

        // Not visualisationRendered alone, as the grid's stat bar sends it too.
        Ren.Messages.Events.visualisationRendered.handle(() => {
            if (!document.querySelector(".ren-visualisation--kept")) isDone = true;
        });
        requestAnimationFrame(record);
        """;

    [TestMethod("a grid's stat and paging bars go when it is recreated or destroyed")]
    [DataRow(false)]
    [DataRow(true)]
    public async Task BarsGoWithTheirGrid(bool keepUntilRendered)
    {
        await Ren.OpenAsync(Fixture);

        var result = await Page.EvaluateJsonAsync("""
            async (keepUntilRendered) => {
                const wait = () => new Promise(resolve => setTimeout(resolve, 1500));
                const visualisation = window.getTracksVisualisation();
                const getBars = () => Ren.VisualisationCollection.getVisualisations()
                    .filter(other => other.gridSetVisualisation)
                    .map(other => other.visualisationTypeName + (other.element?.isConnected ? "" : " (removed)"))
                    .sort();
                Ren.DataGridPaging.enablePaging(visualisation);
                await wait();
                const before = getBars();
                visualisation.recreate(null, { keepUntilRendered });
                await wait();
                const recreated = getBars();
                Ren.VisualisationCollection.destroyVisualisation(visualisation);
                return [before, recreated, getBars()];
            }
            """, keepUntilRendered);

        var bars = new[] { "PagingBar", "StatBar" };

        Expect(result).ToEqual(new object[] { bars, bars, Array.Empty<string>() });
    }

    [TestMethod("a grid that has been recreated isn't kept in memory")]
    [DataRow(false)]
    [DataRow(true)]
    public async Task ReplacedGridsAreFreed(bool keepUntilRendered)
    {
        await Ren.OpenAsync(Fixture);

        await Page.EvaluateAsync("""
            async (keepUntilRendered) => {
                window.replacedGrids = [];
                for (let i = 0; i < 3; i++) {
                    const { cellSelection, dataGroupingSettings, element, gridState } = window.getTracksGrid();
                    window.replacedGrids.push(
                        ...[cellSelection, dataGroupingSettings, element, gridState].map(part => new WeakRef(part))
                    );
                    window.getTracksVisualisation().recreate(null, { keepUntilRendered });
                    await new Promise(resolve => setTimeout(resolve, 1500));
                }
            }
            """, keepUntilRendered);

        var session = await Page.Context.NewCDPSessionAsync(Page);

        await session.SendAsync("HeapProfiler.collectGarbage");

        var result = await Page.EvaluateJsonAsync("""
            () => {
                const grid = window.getTracksGrid();
                const getCount = (entries, entry) => [entries.length, entries.includes(entry)];
                return [
                    window.replacedGrids.map(ref => ref.deref() !== undefined),
                    getCount(Ren.DataGroupingSettingsCollection.entries, grid.dataGroupingSettings),
                    getCount(Ren.GridStateCollection.entries, grid.gridState)
                ];
            }
            """);

        Expect(result).ToEqual(new object[]
        {
            new bool[12],
            new object[] { 1, true },
            new object[] { 1, true }
        });
    }

    [TestMethod("a grid recreated again keeps what was changed since it was last recreated")]
    public async Task ChangesBetweenRecreatesAreKept()
    {
        await Ren.OpenAsync(Fixture);

        var result = await Page.EvaluateJsonAsync("""
            async () => {
                const recreate = async () => {
                    window.getTracksVisualisation().recreate();
                    await new Promise(resolve => setTimeout(resolve, 800));
                    return window.getTracksGrid().getShownRowKeys()[0];
                };
                const change = async (isDescending, width) => {
                    const { dataGroupingSettings, gridState } = window.getTracksGrid();
                    dataGroupingSettings.sortFilterGroup.sort(2, 0, isDescending);
                    gridState.setColumnWidth(2, width);
                    await window.nextFrames(5);
                };
                await change(true, 200);
                const first = [await recreate(), window.getTracksGrid().gridState.getColumnWidth(2)];
                await change(false, 250);
                const second = [await recreate(), window.getTracksGrid().gridState.getColumnWidth(2)];
                return [first, second];
            }
            """);

        Expect(result).ToEqual(new object[]
        {
            new object[] { "track-200", 200 },
            new object[] { "track-1", 250 }
        });
    }

    [TestMethod("a recreated grid always has cells on show, and doesn't move what is below it")]
    public async Task GridAlwaysHasCellsOnShow()
    {
        await Ren.OpenAsync(Fixture);

        var result = await Page.EvaluateJsonAsync($$"""
            async () => {
                {{RecordFrames}}
                const oldInstance = visualisation.instance;
                const belowTop = Math.round(below.getBoundingClientRect().top);
                visualisation.recreate(null, { keepUntilRendered: true });
                while (!isDone) await window.nextFrames(1);
                await window.nextFrames(3);
                return {
                    blankFrames: frames.filter(frame => !frame.hasCells).length,
                    movedFrames: frames.filter(frame => frame.belowTop !== belowTop).length,
                    keptFrames: frames.filter(frame => frame.keptCount === 1).length > 0,
                    keptAfterwards: document.querySelectorAll(".ren-visualisation--kept").length,
                    isNew: visualisation.instance !== oldInstance,
                    isInert: visualisation.element.inert,
                    opacity: getComputedStyle(visualisation.element).opacity
                };
            }
            """);

        Expect(result).ToEqual(new
        {
            blankFrames = 0,
            movedFrames = 0,
            keptFrames = true,
            keptAfterwards = 0,
            isNew = true,
            isInert = false,
            opacity = "1"
        });
    }

    [TestMethod("a recreated grid keeps its scroll position")]
    public async Task GridKeepsItsScrollPosition()
    {
        await Ren.OpenAsync(Fixture);

        var scrollTops = await Page.EvaluateAsync<int[]>("""
            async () => {
                const visualisation = window.getTracksVisualisation();
                const getViewport = () => visualisation.element.querySelector(".ren-grid-set__viewport");
                getViewport().scrollTop = 1200;
                await window.nextFrames();
                visualisation.recreate(null, { keepUntilRendered: true });
                const keptScrollTop = document.querySelector(".ren-visualisation--kept .ren-grid-set__viewport").scrollTop;
                while (document.querySelector(".ren-visualisation--kept")) await window.nextFrames(1);
                return [keptScrollTop, getViewport().scrollTop];
            }
            """);

        Expect(scrollTops).ToEqual(new[] { 1200, 1200 });
        await Expect(Page.Locator(".ren-data-grid__cell", new() { HasText = "Track 060" })).ToBeVisibleAsync();
    }

    [TestMethod("a second recreate drops the first's content and keeps the old on show")]
    public async Task SecondRecreateKeepsTheOldContent()
    {
        await Ren.OpenAsync(Fixture);

        var result = await Page.EvaluateJsonAsync($$"""
            async () => {
                {{RecordFrames}}
                let renderedCount = 0;
                Ren.Messages.Events.visualisationRendered.handle(() => { renderedCount++; });
                visualisation.recreate(null, { keepUntilRendered: true });
                await new Promise(resolve => setTimeout(resolve, 20));
                visualisation.recreate(null, { keepUntilRendered: true });
                while (!isDone) await window.nextFrames(1);
                await window.nextFrames(5);
                return {
                    blankFrames: frames.filter(frame => !frame.hasCells).length,
                    mostKept: Math.max(...frames.map(frame => frame.keptCount)),
                    gridSets: document.querySelectorAll("grid-set").length
                };
            }
            """);

        Expect(result).ToEqual(new { blankFrames = 0, mostKept = 1, gridSets = 1 });
    }

    [TestMethod("a recreate that fails takes the old content away")]
    public async Task FailedRecreateTakesTheOldContentAway()
    {
        await Ren.OpenAsync(Fixture);

        var counts = await Page.EvaluateAsync<int[]>("""
            async () => {
                const visualisation = window.getTracksVisualisation();
                const createGridSet = Ren.CreateGridSet;
                Ren.CreateGridSet = () => { throw new Error("Test failure"); };
                visualisation.recreate(null, { keepUntilRendered: true });
                const before = document.querySelectorAll(".ren-visualisation--kept").length;
                await new Promise(resolve => setTimeout(resolve, 200));
                Ren.CreateGridSet = createGridSet;
                return [before, document.querySelectorAll(".ren-visualisation--kept").length];
            }
            """);

        Expect(counts).ToEqual(new[] { 1, 0 });
    }

    [TestMethod("a chart recreated without the option is blank in the meantime, and with it is not")]
    public async Task ChartIsKept()
    {
        await Ren.OpenAsync("chart-resize.html");

        var svgCounts = await Page.EvaluateAsync<int[]>("""
            async () => {
                const visualisation = Ren.VisualisationCollection.getVisualisations()
                    .find(({ settingsId }) => settingsId === "searches-chart");
                const nextFrame = () => new Promise(requestAnimationFrame);
                const fewestSvgs = async (options) => {
                    let isDone = false;
                    let fewest = Infinity;
                    Ren.Messages.Events.visualisationRendered.handleOnce(() => { isDone = true; });
                    visualisation.recreate(null, options);
                    while (!isDone) {
                        fewest = Math.min(fewest, visualisation.element.parentElement.querySelectorAll("svg").length);
                        await nextFrame();
                    }
                    await nextFrame();
                    await nextFrame();
                    return fewest;
                };
                const kept = await fewestSvgs({ keepUntilRendered: true });
                const size = visualisation.element.querySelector("svg").getBoundingClientRect().height;
                const notKept = await fewestSvgs();
                return [notKept, kept > 0 ? 1 : 0, size > 100 ? 1 : 0];
            }
            """);

        Expect(svgCounts).ToEqual(new[] { 0, 1, 1 });
    }
}
