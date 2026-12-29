using System.Text.Json;
using System.Text.Json.Nodes;

namespace Ren.Client.Tests.Browser;

// These tests cover changing the rows of a data source with a row key while grids and charts are
// showing them: Ren.DataSources' updateRows, addRows, removeRows and setRows.
[TestClass]
public class IncrementalUpdatesTests : BrowserTest
{
    private const string Fixture = "incremental-updates.html";

    // Makes the same random changes for the same seed, and returns the rows it leaves.
    private const string RandomChanges = """
        async ([setup, seed]) => {

            let state = seed;
            const random = (count) => {
                state = (state * 1103515245 + 12345) % 2147483648;
                return Math.floor(state / 65536) % count;
            };
            const genres = [...window.trackGenres, "Blues", "Zydeco", "Dub"];
            const createValues = () => ({
                Title: ["Track ", "Mix ", "Aria "][random(3)] + random(400),
                Genre: random(12) === 0 ? null : genres[random(genres.length)],
                Plays: random(12) === 0 ? null : random(100),
                Added: random(12) === 0 ? null : `202${random(9)}-0${1 + random(9)}-1${random(10)}`
            });

            await window.setUpTracks(setup);

            let rows = window.createTracks(200);
            let nextId = 1000;

            for (let round = 0; round < 8; round++) {

                rows = rows.map(row => random(10) === 0 ? { Id: row.Id, ...createValues() } : row)
                    .filter(() => random(15) !== 0);

                for (let i = random(12); i > 0; i--) {
                    rows.splice(random(rows.length + 1), 0, { Id: "track-" + nextId++, ...createValues() });
                }

                if (random(3) === 0) {
                    const from = random(rows.length);
                    rows.splice(random(rows.length), 0, ...rows.splice(from, 1 + random(20)));
                }

                Ren.DataSources.setRows(window.tracksUri, rows);
                if (random(3) !== 0) await window.nextFrames(2);
            }

            await window.nextFrames(3);
            await new Promise(resolve => setTimeout(resolve, 600));
            return { rows, cells: await window.describeWholeGrid() };
        }
        """;

    [TestMethod("a grid whose rows have been changed looks the same as a new one with the same rows")]
    [DataRow("plain", 1)]
    [DataRow("sorted", 2)]
    [DataRow("sortedByNumber", 3)]
    [DataRow("filtered", 4)]
    [DataRow("grouped", 5)]
    [DataRow("everything", 6)]
    [DataRow("everything", 7)]
    [DataRow("nested", 8)]
    [DataRow("styled", 9)]
    [DataRow("paged", 10)]
    public async Task ChangedGridMatchesNewOne(string setup, int seed)
    {
        await Ren.OpenAsync(Fixture);

        var changed = (await Page.EvaluateJsonAsync(RandomChanges, new object[] { setup, seed }))!;

        await Page.AddInitScriptAsync("window.initialTracks = " + changed["rows"]!.ToJsonString() + ";");
        await Ren.OpenAsync(Fixture);

        var cells = await Page.EvaluateJsonAsync(
            """
            async (setup) => {
                await window.setUpTracks(setup);
                await new Promise(resolve => setTimeout(resolve, 600));
                return window.describeWholeGrid();
            }
            """,
            setup);

        var expected = cells!.AsArray().Select(cell => (string)cell!).ToList();
        var actual = changed["cells"]!.AsArray().Select(cell => (string)cell!).ToList();

        Assert.IsTrue(expected.Count > 20);

        // Shows only the part from just before the first difference.
        var same = expected.Zip(actual).TakeWhile(pair => pair.First == pair.Second).Count();
        string Describe(List<string> lines) => string.Join("\n", lines.Skip(Math.Max(0, same - 7)).Take(20));

        Assert.AreEqual(Describe(expected), Describe(actual));
    }

    // Records every change to the grid's elements while the script's changes are made and drawn.
    private Task<string[]> RecordMutationsAsync(string script) => Page.EvaluateAsync<string[]>($$"""
        async () => {
            const uri = window.tracksUri;
            const mutations = [];
            const observer = new MutationObserver(records => records.forEach(({ type, target }) => {
                const element = target.nodeType === Node.TEXT_NODE ? target.parentElement : target;
                mutations.push(type + " " + (element?.closest(".ren-data-grid__cell")?.className ?? element?.className));
            }));
            await new Promise(resolve => setTimeout(resolve, 700));
            observer.observe(window.getTracksVisualisation().element, {
                childList: true, subtree: true, attributes: true, characterData: true
            });
            {{script}}
            await window.nextFrames(3);
            await new Promise(resolve => setTimeout(resolve, 100));
            return Array.from(new Set(mutations));
        }
        """);

    [TestMethod("updating a value changes only its cell")]
    public async Task OnlyTheCellChanges()
    {
        await Ren.OpenAsync(Fixture);

        var mutations = await RecordMutationsAsync(
            """Ren.DataSources.updateRows(uri, [{ key: "track-3", values: { Title: "Renamed" } }]);""");

        Expect(mutations).ToEqual(new[] { "characterData ren-data-grid__cell ren-c-2 ren-r-3" });
        await Expect(Page.Locator(".ren-data-grid__cell.ren-c-2.ren-r-3")).ToHaveTextAsync("Renamed");
    }

    [TestMethod("an update that changes nothing makes no changes to the page")]
    public async Task NothingChanges()
    {
        await Ren.OpenAsync(Fixture);

        var mutations = await RecordMutationsAsync("""
            const count = Ren.DataSources.updateRows(uri, [{ key: "track-3", values: { Title: "Track 003", Plays: 74 } }]) +
                Ren.DataSources.setRows(uri, window.createTracks(200));
            if (count !== 0) mutations.push("count " + count);
            """);

        Expect(mutations).ToEqual(Array.Empty<string>());
    }

    [TestMethod("many calls in one task are drawn once")]
    public async Task ManyCallsAreDrawnOnce()
    {
        await Ren.OpenAsync(Fixture);

        var result = await Page.EvaluateJsonAsync("""
            async () => {
                const changes = [];
                Ren.Messages.Events.dataSourceChanged.handle((uri, change) => {
                    changes.push([uri, change.kind, change.rowIndexes.size, Array.from(change.columnIndexes)]);
                });
                for (let i = 1; i <= 100; i++) {
                    Ren.DataSources.updateRows(window.tracksUri, [{ key: "track-" + i, values: { Plays: 1000 + i } }]);
                }
                const immediately = changes.length;
                await window.nextFrames(3);
                return { immediately, changes };
            }
            """);

        Expect(result).ToEqual(new
        {
            immediately = 0,
            changes = new object[] { new object[] { "/inline/tracks", "values", 100, new[] { 4 } } }
        });
        await Expect(Page.Locator(".ren-data-grid__cell.ren-c-4.ren-r-2")).ToHaveTextAsync("1002");
    }

    [TestMethod("values of every type, and nulls, can be set and unset")]
    public async Task ValuesOfEveryType()
    {
        await Ren.OpenAsync(Fixture);

        var texts = await Page.EvaluateJsonAsync("""
            async () => {
                const getTexts = async () => {
                    await window.nextFrames(3);
                    return [2, 3, 4, 5].map(c => {
                        const cell = document.querySelector(`.ren-data-grid__cell.ren-c-${c}.ren-r-1`);
                        return cell.classList.contains("ren-data-grid__cell--null") ? "NULL" : cell.textContent;
                    }).join();
                };
                const update = (values) => Ren.DataSources.updateRows(window.tracksUri, [{ key: "track-1", values }]);
                update({ Title: "Track 002", Genre: "Aardvark", Plays: 7, Added: "2025-03-04" });
                const values = await getTexts();
                update({ Title: null, Genre: null, Plays: null, Added: null });
                const nulls = await getTexts();
                update({ Title: "Track 001", Genre: "Zydeco", Plays: 0, Added: new Date(Date.UTC(2024, 1, 29)) });
                return [values, nulls, await getTexts()];
            }
            """);

        Expect(texts).ToEqual(new[]
        {
            "Track 002,Aardvark,7,04/03/2025",
            "NULL,NULL,NULL,NULL",
            "Track 001,Zydeco,0,29/02/2024"
        });
    }

    // The text of a column in the rows shown, in order, whether or not they are in view.
    private const string GetShownValues = """
        const getShownValues = (columnIndex) => {
            const { tabularData, dataGroupingSettings } = window.getTracksGrid();
            const values = [];
            for (let y = 1; y < dataGroupingSettings.getActiveRowCount(); y++) {
                const rowIndex = dataGroupingSettings.getRowIndex(y) - 1;
                if (!tabularData.isDataRow(rowIndex)) continue;
                values.push(tabularData.CompressionDictionary.decompressValue(
                    tabularData.RowModels[rowIndex].CV[columnIndex], columnIndex));
            }
            return values;
        };
        """;

    [TestMethod("a new value sorts to its place in the alphabet, either way up")]
    [DataRow(false)]
    [DataRow(true)]
    public async Task NewValueSortsIntoPlace(bool isDescending)
    {
        await Ren.OpenAsync(Fixture);

        var result = await Page.EvaluateJsonAsync($$"""
            async (isDescending) => {
                {{GetShownValues}}
                window.getTracksGrid().dataGroupingSettings.sortFilterGroup.sort(2, 0, isDescending);
                await window.nextFrames(3);
                Ren.DataSources.updateRows(window.tracksUri, [
                    { key: "track-1", values: { Title: "Track 100b" } },
                    { key: "track-200", values: { Title: "Aria" } }
                ]);
                await window.nextFrames(3);
                const titles = getShownValues(2);
                const sorted = titles.slice().sort();
                if (isDescending) sorted.reverse();
                return [titles.length, titles.join() === sorted.join(), titles.indexOf("Track 100b") > 50];
            }
            """, isDescending);

        Expect(result).ToEqual(new object[] { 200, true, true });
    }

    [TestMethod("a row whose grouped value changes moves to the other group, and both counts change")]
    public async Task RowMovesToItsNewGroup()
    {
        await Ren.OpenAsync(Fixture);

        var result = await Page.EvaluateJsonAsync("""
            async () => {
                await window.setUpTracks("grouped");
                const getCounts = () => ["Ambient", "Folk", "Skiffle"]
                    .map(genre => window.getTracksGroup(genre)?.containedRowIndexCount ?? 0);
                const getCount = (text) => {
                    const cell = Array.from(document.querySelectorAll(".ren-data-grid__cell--group.ren-c-3"))
                        .find(({ textContent }) => textContent === text);
                    const r = Ren.HtmlUtils.getRowIndex(cell);
                    return document.querySelector(`.ren-data-grid__group-ctrls.ren-r-${r}`).textContent;
                };
                const before = getCounts();
                Ren.DataSources.updateRows(window.tracksUri, [
                    { key: "track-1", values: { Genre: "Folk" } },
                    { key: "track-2", values: { Genre: "Skiffle" } },
                    { key: "track-5", values: { Genre: "Folk" } }
                ]);
                await window.nextFrames(3);
                return [before, getCounts(), getCount("Folk"), getCount("Ambient")];
            }
            """);

        Expect(result).ToEqual(new object[] { new[] { 50, 50, 0 }, new[] { 48, 51, 1 }, "51", "48" });
    }

    [TestMethod("a filter applies to changed values, and is offered the values there are now")]
    public async Task FilterAppliesToChangedValues()
    {
        await Ren.OpenAsync(Fixture);

        var result = await Page.EvaluateJsonAsync($$"""
            async () => {
                {{GetShownValues}}
                await window.setUpTracks("filtered");
                const { tabularData } = window.getTracksGrid();
                const getGenres = () => tabularData.getDistinctColumnCV(3)
                    .map(value => tabularData.CompressionDictionary.decompressValue(value, 3)).sort().join();
                const before = [getShownValues(1).length, getShownValues(1).includes("track-1")];
                Ren.DataSources.updateRows(window.tracksUri, [
                    { key: "track-1", values: { Genre: "Folk" } },
                    { key: "track-2", values: { Genre: "Skiffle" } },
                    { key: "track-6", values: { Genre: "Skiffle" } }
                ]);
                Ren.DataSources.updateRows(window.tracksUri, window.createTracks(200)
                    .filter(({ Genre }) => Genre === "Techno")
                    .map(({ Id }) => ({ key: Id, values: { Genre: "Ambient" } })));
                await window.nextFrames(3);
                const ids = getShownValues(1);
                return [before, [ids.length, ids.includes("track-1"), ids.includes("track-2")], getGenres()];
            }
            """);

        Expect(result).ToEqual(new object[]
        {
            new object[] { 100, false }, new object[] { 99, true, false }, "Ambient,Folk,Jazz,Skiffle"
        });
    }

    [TestMethod("the scroll position, focus, selection and expanded groups survive an update")]
    public async Task UpdateKeepsWhatTheUserHas()
    {
        await Ren.OpenAsync(Fixture);

        var result = await Page.EvaluateJsonAsync("""
            async () => {
                await window.setUpTracks("grouped");
                const grid = window.getTracksGrid();
                const viewport = grid.element.closest(".ren-grid-set__viewport");
                viewport.scrollTop = 300;
                await window.nextFrames(3);
                const box = viewport.getBoundingClientRect();
                const cell = document.elementFromPoint(box.left + 130, box.top + 150).closest(".ren-data-grid__cell");
                const text = cell.textContent;
                for (const type of ["mousedown", "mouseup", "click"]) {
                    cell.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0 }));
                }
                cell.tabIndex = 0;
                cell.focus();
                await window.nextFrames(3);
                const getState = () => [
                    viewport.scrollTop,
                    document.activeElement === cell && cell.textContent === text,
                    grid.getSelectedCellsTsv(),
                    grid.expandedGroups.size
                ];
                const before = getState();
                Ren.DataSources.updateRows(window.tracksUri, [
                    { key: "track-1", values: { Plays: 5000 } },
                    { key: "track-10", values: { Title: "Changed" } }
                ]);
                await window.nextFrames(3);
                await new Promise(resolve => setTimeout(resolve, 600));
                const after = getState();
                return { before, isKept: JSON.stringify(before) === JSON.stringify(after), after };
            }
            """);

        Assert.AreEqual(true, (bool)result!["isKept"]!, result.ToJsonString());
        Assert.AreEqual(300, (int)result["before"]![0]!);
        Assert.AreEqual(true, (bool)result["before"]![1]!);
        StringAssert.StartsWith((string)result["before"]![2]!, "track-");
        Assert.AreEqual(1, (int)result["before"]![3]!);
    }

    [TestMethod("adding and removing rows above the view leaves it, the focus and the selection as they were")]
    [DataRow("plain")]
    [DataRow("sortedByNumber")]
    [DataRow("grouped")]
    public async Task RowsAddedAndRemovedAboveTheView(string setup)
    {
        await Ren.OpenAsync(Fixture);

        var result = await Page.EvaluateJsonAsync("""
            async (setup) => {
                await window.setUpTracks(setup);
                const grid = window.getTracksGrid();
                const viewport = grid.element.closest(".ren-grid-set__viewport");
                viewport.scrollTop = 705;
                await window.nextFrames(3);
                const box = viewport.getBoundingClientRect();
                const cell = document.elementFromPoint(box.left + 130, box.top + 150).closest(".ren-data-grid__cell");
                for (const type of ["mousedown", "mouseup", "click"]) {
                    cell.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0 }));
                }
                cell.tabIndex = 0;
                cell.focus();
                await window.nextFrames(3);
                const getState = () => [
                    Math.round(cell.getBoundingClientRect().top),
                    cell.textContent,
                    document.activeElement === cell,
                    grid.getSelectedCellsTsv()
                ];
                const before = getState();
                const rows = window.createTracks(200);
                const above = rows.filter(({ Id }) => {
                    const element = Array.from(document.querySelectorAll(".ren-data-grid__cell.ren-c-1"))
                        .find(({ textContent }) => textContent === Id);
                    return element && element.getBoundingClientRect().bottom < box.top - 30;
                }).slice(0, 3);
                const kept = rows.filter(row => !above.includes(row));
                const added = Array.from({ length: 7 }, (_, i) =>
                    ({ Id: "new-" + i, Title: "New " + i, Genre: "Folk", Plays: 100, Added: null }));
                const count = Ren.DataSources.setRows(window.tracksUri, [...added, ...kept]);
                await window.nextFrames(1);
                const next = getState();
                await window.nextFrames(3);
                await new Promise(resolve => setTimeout(resolve, 600));
                return { count, removed: above.length, before, next, after: getState(), scrollTop: viewport.scrollTop };
            }
            """, setup);

        var before = result!["before"]!.ToJsonString();

        Assert.AreEqual(10, (int)result["count"]!, result.ToJsonString());
        Assert.AreEqual(before, result["next"]!.ToJsonString(), result.ToJsonString());
        Assert.AreEqual(before, result["after"]!.ToJsonString(), result.ToJsonString());

        // Four rows more above the view.  In the others, some of them are placed below it.
        if (setup == "plain") Assert.AreEqual(705 + 4 * 22, (double)result["scrollTop"]!, 1);
    }

    [TestMethod("a selected range is kept while its rows stay together, and is cleared once they don't")]
    public async Task SelectedRangeFollowsItsRows()
    {
        await Ren.OpenAsync(Fixture);

        var result = await Page.EvaluateJsonAsync("""
            async () => {
                const grid = window.getTracksGrid();
                const getCell = (r) => document.querySelector(`.ren-data-grid__cell.ren-c-2.ren-r-${r}`);
                const click = (cell, shiftKey) => {
                    for (const type of ["mousedown", "mouseup", "click"]) {
                        cell.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, shiftKey }));
                    }
                };
                click(getCell(3), false);
                click(getCell(5), true);
                await window.nextFrames(3);
                const getSelection = () => grid.getSelectedCellsTsv().trim().split(/\s*\n/).join();
                const selections = [getSelection()];
                const rows = window.createTracks(200);
                const change = async (newRows) => {
                    Ren.DataSources.setRows(window.tracksUri, newRows);
                    await window.nextFrames(3);
                    selections.push(getSelection());
                };
                await change([rows[199], ...rows.slice(1, 199)]);
                await change([...rows.slice(100), ...rows.slice(0, 100)]);
                await change([...rows.slice(0, 3), ...rows.slice(10), ...rows.slice(3, 10)]);
                return selections;
            }
            """);

        const string Range = "Track 003,Track 004,Track 005";
        Expect(result).ToEqual(new[] { Range, Range, Range, "" });
    }

    [TestMethod("a filter by row index follows its rows, and still lets none through once they are all gone")]
    public async Task RowIndexFilterFollowsItsRows()
    {
        await Ren.OpenAsync(Fixture);

        var result = await Page.EvaluateJsonAsync($$"""
            async () => {
                {{GetShownValues}}
                const { sortFilterGroup } = window.getTracksGrid().dataGroupingSettings;
                const showRows = (rowIndexes) =>
                    sortFilterGroup.setRowFilterPredicates([{ type: "includeRowIndexes", rowIndexes }]);
                const results = [];
                const record = async () => {
                    await window.nextFrames(3);
                    results.push(getShownValues(1).join());
                };
                showRows([5, 7]);
                await record();
                Ren.DataSources.removeRows(window.tracksUri, ["track-1", "track-8", "nonexistent"]);
                await record();
                Ren.DataSources.removeRows(window.tracksUri, ["track-6"]);
                await record();
                Ren.DataSources.setRows(window.tracksUri, window.createTracks(30).reverse());
                showRows([0, 1]);
                await record();
                return results;
            }
            """);

        Expect(result).ToEqual(new[] { "track-6,track-8", "track-6", "", "track-30,track-29" });
    }

    [TestMethod("rows can all be removed, and others added")]
    public async Task RowsCanAllBeRemoved()
    {
        await Ren.OpenAsync(Fixture);

        var result = await Page.EvaluateJsonAsync($$"""
            async () => {
                {{GetShownValues}}
                const removed = Ren.DataSources.setRows(window.tracksUri, []);
                await window.nextFrames(3);
                const whenEmpty = [getShownValues(1).length, document.querySelectorAll(".ren-data-grid__cell.ren-r-5").length];
                const added = Ren.DataSources.addRows(window.tracksUri, [
                    { Id: "a", Title: "First" }, { Id: "b", Title: "Second", Genre: "Folk", Plays: 3 }
                ]);
                await window.nextFrames(3);
                return [removed, whenEmpty, added, getShownValues(2), getShownValues(3), getShownValues(4)];
            }
            """);

        Expect(result).ToEqual(new object[]
        {
            200, new[] { 0, 0 }, 2, new[] { "First", "Second" }, new[] { null, "Folk" }, new int?[] { null, 3 }
        });
        await Expect(Page.Locator(".ren-data-grid__cell.ren-c-2.ren-r-2")).ToHaveTextAsync("Second");
    }

    [TestMethod("nothing is drawn while a mouse button is down or a context menu is open")]
    public async Task DrawingWaitsForTheUser()
    {
        await Ren.OpenAsync(Fixture);

        var cell = Page.Locator(".ren-data-grid__cell.ren-c-2.ren-r-3");
        const string Update = """
            async (title) => {
                Ren.DataSources.updateRows(window.tracksUri, [{ key: "track-3", values: { Title: title } }]);
                await window.nextFrames(5);
            }
            """;

        await cell.HoverAsync();
        await Page.Mouse.DownAsync();
        await Page.EvaluateAsync(Update, "Dragged");
        await Expect(cell).ToHaveTextAsync("Track 003");
        await Page.Mouse.UpAsync();
        await Expect(cell).ToHaveTextAsync("Dragged");

        await cell.ClickAsync(new() { Button = Microsoft.Playwright.MouseButton.Right });
        await Expect(Page.Locator(".ren-context-menu").First).ToBeVisibleAsync();
        await Page.EvaluateAsync(Update, "Clicked");
        await Expect(cell).ToHaveTextAsync("Dragged");
        await Page.Keyboard.PressAsync("Escape");
        await Expect(cell).ToHaveTextAsync("Clicked");
    }

    [TestMethod("mistakes are reported, and those that would lose track of rows change nothing")]
    public async Task MistakesAreReported()
    {
        await Ren.OpenAsync(Fixture);

        var result = await Page.EvaluateJsonAsync("""
            () => {
                const uri = window.tracksUri;
                const logged = [];
                const logError = Ren.GlobalErrorHandler.logError;
                Ren.GlobalErrorHandler.logError = (...args) => { logged.push(args.join(" ")); };
                const getError = (action) => {
                    try { action(); return null; } catch (e) { return e.message; }
                };
                const { updateRows, addRows, setRows } = Ren.DataSources;
                const adapt = (rows, rowKey) => Ren.DataSourcesAdapter_ArrayOfObjects.adaptResponse({ rowKey, rows }, "/inline/x", "X");
                const errors = [
                    () => updateRows(uri, [{ key: "track-1", values: { Id: "other" } }]),
                    () => addRows(uri, [{ Id: "new" }, { Id: "track-1" }]),
                    () => addRows(uri, [{ Id: "new" }, { Id: "new" }]),
                    () => setRows(uri, [{ Id: "track-1" }, { Id: "" }]),
                    () => updateRows("/inline/none", []),
                    () => adapt([{ a: 1 }, { a: 1 }], "a"),
                    () => adapt([{ a: 1 }], "b")
                ].map(getError);
                const count = updateRows(uri, [
                    { key: "missing", values: { Title: "x" } },
                    { key: "track-1", values: { Nonexistent: 1, Title: "Changed" } }
                ]);
                Ren.GlobalErrorHandler.logError = logError;
                return { errors: errors.filter(Boolean).length, count, logged: logged.length, rowCount: Ren.DataSources.getTabularData(uri, 1).RowModels.length };
            }
            """);

        Expect(result).ToEqual(new { errors = 7, count = 1, logged = 2, rowCount = 200 });
    }

    [TestMethod("the dictionary of values is rebuilt when it fills up")]
    public async Task DictionaryIsRebuiltWhenFull()
    {
        await Ren.OpenAsync(Fixture);

        var result = await Page.EvaluateJsonAsync($$"""
            async () => {
                {{GetShownValues}}
                window.getTracksGrid().dataGroupingSettings.sortFilterGroup.sort(2, 0, false);
                const rows = window.createTracks(200);
                for (let i = 0; i < 1010; i++) {
                    Ren.DataSources.updateRows(window.tracksUri, rows.map(({ Id }, index) =>
                        ({ key: Id, values: { Title: "Title " + String(i * 200 + index).padStart(7, "0") } })));
                }
                await window.nextFrames(3);
                const titles = getShownValues(2);
                return {
                    size: Ren.DataSources.getTabularData(window.tracksUri, 1).CompressionDictionary.dictionarySize < 100000,
                    first: titles[0], last: titles[199], genre: getShownValues(3)[1],
                    cell: document.querySelector(".ren-data-grid__cell.ren-c-3.ren-r-2").textContent
                };
            }
            """);

        Expect(result).ToEqual(new { size = true, first = "Title 0201800", last = "Title 0201999", genre = "Folk", cell = "Folk" });
    }

    [TestMethod("a report saved after a change has the changed data in it")]
    public async Task SavedDataIsAsChanged()
    {
        await Ren.OpenAsync(Fixture);

        var result = await Page.EvaluateJsonAsync("""
            () => {
                Ren.DataSources.updateRows(window.tracksUri, [{ key: "track-2", values: { Title: "Aardvark", Genre: "Skiffle" } }]);
                Ren.DataSources.removeRows(window.tracksUri, ["track-1"]);
                const saved = JSON.parse(Ren.DataSourcesScriptElements.serializeCollection(
                    Ren.DataSources.getDataSource(window.tracksUri).tabularDataSetCollection));
                const words = saved.CompressionDictionary.filter(value => typeof value === "string");
                const { CV } = saved.TabularDataSets[0].TabularDatas[0].RowModels[0];
                return [
                    words.join() === words.slice().sort().join(),
                    [1, 2, 3].map(c => saved.CompressionDictionary[CV[c]]).join(),
                    saved.TabularDataSets[0].TabularDatas[0].RowModels.length
                ];
            }
            """);

        Expect(result).ToEqual(new object[] { true, "track-2,Aardvark,Skiffle", 199 });
    }

    [TestMethod("every grid and chart on the data source is brought up to date")]
    public async Task EveryVisualisationUpdates()
    {
        await Ren.OpenAsync("incremental-updates-several.html");

        var result = await Page.EvaluateJsonAsync("""
            async () => {
                const [tracks, copied] = Ren.VisualisationCollection.getVisualisations("GridSet");
                const chart = Ren.VisualisationCollection.getVisualisations("Chart")[0];
                const cloud = Ren.VisualisationCollection.getVisualisations("WordCloud")[0];
                const settle = () => new Promise(resolve => setTimeout(resolve, 700));
                copied.tabularDataTransformers = [
                    { tabularDataTransformerName: "DuplicateColumn", parameters: { columnIdOrHeading: "Title" } }
                ];
                copied.recreate();
                await settle();
                const getTexts = (visualisation, r) =>
                    Array.from(visualisation.element.querySelectorAll(`.ren-data-grid__cell.ren-r-${r}`))
                        .sort((a, b) => Ren.HtmlUtils.getColumnIndex(a) - Ren.HtmlUtils.getColumnIndex(b))
                        .map(({ textContent }) => textContent).join();
                const instance = copied.instance;
                const viewport = copied.element.querySelector(".ren-grid-set__viewport");
                viewport.scrollTop = 40;
                const getDrawings = () => [chart, cloud].map(({ element }) => element.querySelector("svg").outerHTML);
                const drawings = getDrawings();
                const isBlank = [];
                const watch = setInterval(() => {
                    isBlank.push([chart, cloud].some(({ element }) => !element.parentElement.querySelector("svg")));
                }, 5);
                Ren.DataSources.setRows(window.tracksUri, [
                    { Id: "new", Title: "Overture", Genre: "Skiffle", Plays: 900, Added: "2026-03-20" },
                    ...window.createTracks(200).slice(1)
                        .map(row => row.Id === "track-3" ? { ...row, Title: "Renamed", Plays: 700 } : row)
                ]);
                await settle();
                clearInterval(watch);
                return {
                    tracks: [getTexts(tracks, 1), getTexts(tracks, 3)],
                    copied: [getTexts(copied, 1), getTexts(copied, 3)],
                    isSameGrid: copied.instance === instance,
                    isBlank: isBlank.includes(true),
                    changed: getDrawings().map((drawing, index) => drawing !== drawings[index])
                };
            }
            """);

        const string New = "Skiffle,900,20/03/2026";
        const string Changed = "Jazz,700,12/03/2026";

        Expect(result).ToEqual(new
        {
            tracks = new[] { "new,Overture," + New, "track-3,Renamed," + Changed },
            copied = new[] { "new,Overture,Overture," + New, "track-3,Renamed,Renamed," + Changed },
            isSameGrid = true,
            isBlank = false,
            changed = new[] { true, true }
        });
    }

    [TestMethod("a page's own cell renderer is given its row's new index, and its control keeps the focus")]
    public async Task CellRenderersAreGivenNewIndexes()
    {
        await Ren.OpenAsync(Fixture);

        var result = await Page.EvaluateJsonAsync("""
            async () => {
                Ren.Extensions.registerCellRenderer("test-row-button", ({ value, rowIndex }) => {
                    const button = Ren.HtmlUtils.create("button")._addClass("test-row-button");
                    button.textContent = value;
                    button.addEventListener("click", () => window.clicked.push(rowIndex));
                    return button;
                });
                window.clicked = [];
                const { dataGroupingSettings } = window.getTracksGrid();
                (dataGroupingSettings.dataRows.columns.Plays ??= {}).cellRenderer = "test-row-button";
                dataGroupingSettings.fireChangedEvent();
                await window.nextFrames(3);
                const getButton = (id) => {
                    const idCell = Array.from(document.querySelectorAll(".ren-data-grid__cell.ren-c-1"))
                        .find(({ textContent }) => textContent === id);
                    const r = Ren.HtmlUtils.getRowIndex(idCell);
                    return document.querySelector(`.ren-c-4.ren-r-${r} .test-row-button`);
                };
                getButton("track-5").click();
                getButton("track-5").focus();
                Ren.DataSources.removeRows(window.tracksUri, ["track-2", "track-3"]);
                await window.nextFrames(3);
                getButton("track-5").click();
                return [window.clicked[0] - window.clicked[1], document.activeElement === getButton("track-5")];
            }
            """);

        Expect(result).ToEqual(new object[] { 2, true });
    }

    [TestMethod("a cell renderer's control is made again when its row changes, and keeps the focus")]
    public async Task CellRenderersAreGivenNewValues()
    {
        await Ren.OpenAsync(Fixture);

        var result = await Page.EvaluateJsonAsync("""
            async () => {
                Ren.Extensions.registerCellRenderer("test-checkbox", ({ value, rowVals }) => {
                    const checkbox = Ren.HtmlUtils.create("input")._attr("type", "checkbox")._addClass("test-checkbox");
                    checkbox.checked = value === "Folk";
                    checkbox.addEventListener("click", (e) => { e.preventDefault(); window.clicked.push(rowVals.Plays); });
                    return checkbox;
                });
                window.clicked = [];
                const { dataGroupingSettings } = window.getTracksGrid();
                (dataGroupingSettings.dataRows.columns.Genre ??= {}).cellRenderer = "test-checkbox";
                dataGroupingSettings.fireChangedEvent();
                await window.nextFrames(3);
                const getCheckbox = () => document.querySelector(".ren-c-3.ren-r-1 .test-checkbox");
                const before = getCheckbox().checked;
                getCheckbox().focus();
                Ren.DataSources.updateRows(window.tracksUri, [{ key: "track-1", values: { Genre: "Folk" } }]);
                await window.nextFrames(3);
                const after = getCheckbox().checked;
                Ren.DataSources.updateRows(window.tracksUri, [{ key: "track-1", values: { Plays: 999 } }]);
                await window.nextFrames(3);
                getCheckbox().click();
                return [before, after, window.clicked, document.activeElement === getCheckbox()];
            }
            """);

        Expect(result).ToEqual(new object[] { false, true, new[] { 999 }, true });
    }

    [TestMethod("a selected cell follows its row when only rows out of view are reordered")]
    public async Task SelectionFollowsRowsOutOfView()
    {
        await Ren.OpenAsync(Fixture);

        var result = await Page.EvaluateJsonAsync("""
            async () => {
                const { cellSelection, tabularData } = window.getTracksGrid();
                const viewport = window.getTracksVisualisation().element.querySelector(".ren-grid-set__viewport");
                const getSelectedIds = () => Array.from(cellSelection.getSelectedDataRowIndexes())
                    .map(rowIndex => tabularData.CompressionDictionary.decompressValue(tabularData.RowModels[rowIndex].CV[1], 1));
                viewport.scrollTop = 100000;
                await window.nextFrames(5);
                const cell = document.querySelector(".ren-data-grid__cell.ren-c-1.ren-r-195");
                for (const type of ["mousedown", "mouseup"]) {
                    cell.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }));
                }
                await window.nextFrames(3);
                viewport.scrollTop = 0;
                await window.nextFrames(5);
                await new Promise(resolve => setTimeout(resolve, 300));
                const before = getSelectedIds();
                const rows = window.createTracks(200);
                rows.splice(150, 0, rows.splice(194, 1)[0]);
                Ren.DataSources.setRows(window.tracksUri, rows);
                await window.nextFrames(5);
                return [before, getSelectedIds()];
            }
            """);

        Expect(result).ToEqual(new object[] { new[] { "track-195" }, new[] { "track-195" } });
    }

    [TestMethod("a page is told once a grid has its rows in their new order")]
    public async Task PageIsToldOnceTheGridHasChanged()
    {
        await Ren.OpenAsync(Fixture);

        var result = await Page.EvaluateJsonAsync("""
            async () => {
                window.getTracksGrid().dataGroupingSettings.sortFilterGroup.sort(2, 0, false);
                await window.nextFrames(5);
                const messages = [];
                // Before the grid is made again, so that it's called before the grid's own handlers.
                Ren.Messages.Events.dataGridDataChanged.handle((dataGridGuid, { kind }) => {
                    const { tabularData, dataGroupingSettings } = window.getTracksGrid();
                    const rowModel = tabularData.RowModels[dataGroupingSettings.rowYIndexes[1] - 1];
                    messages.push([
                        dataGridGuid === window.getTracksGrid().dataGridGuid,
                        kind,
                        tabularData.CompressionDictionary.decompressValue(rowModel.CV[1], 1)
                    ]);
                });
                window.getTracksVisualisation().recreate();
                await new Promise(resolve => setTimeout(resolve, 800));
                Ren.DataSources.updateRows(window.tracksUri, [{ key: "track-50", values: { Title: "AAA" } }]);
                await window.nextFrames(4);
                Ren.DataSources.removeRows(window.tracksUri, ["track-50"]);
                await window.nextFrames(4);
                return messages;
            }
            """);

        Expect(result).ToEqual(new object[]
        {
            new object[] { true, "values", "track-50" },
            new object[] { true, "rows", "track-1" }
        });
    }

    [TestMethod("a grid gives the keys of the rows it shows, as they're drawn")]
    public async Task GridGivesRowKeys()
    {
        await Ren.OpenAsync(Fixture);

        var result = await Page.EvaluateJsonAsync("""
            async () => {
                const { sortFilterGroup } = window.getTracksGrid().dataGroupingSettings;
                sortFilterGroup.filter("Genre", ["Folk"]);
                sortFilterGroup.sort(2, 0, true);
                await window.nextFrames(5);
                const grid = window.getTracksGrid();
                const cell = Array.from(document.querySelectorAll(".ren-data-grid__cell.ren-c-2"))
                    .find(({ textContent }) => textContent === "Track 198");
                const get = () => [grid.getRowKey(cell.firstChild), ...grid.getShownRowKeys().slice(0, 2), grid.getShownRowKeys().length];
                const before = get();
                window.dispatchEvent(new PointerEvent("pointerdown", { buttons: 1 }));
                Ren.DataSources.removeRows(window.tracksUri, ["track-1", "track-198"]);
                await window.nextFrames(4);
                const held = get();
                window.dispatchEvent(new PointerEvent("pointerup"));
                await window.nextFrames(4);
                return [
                    before,
                    held,
                    get().slice(1),
                    grid.getRowKey(document.querySelector(".ren-data-grid__cell.ren-h")),
                    grid.getRowKey(document.body)
                ];
            }
            """);

        Expect(result).ToEqual(new object?[]
        {
            new object[] { "track-198", "track-198", "track-194", 50 },
            new object[] { "track-198", "track-198", "track-194", 50 },
            new object[] { "track-194", "track-190", 49 },
            null,
            null
        });
    }

    [TestMethod("the menus of cells that a change leaves alone go by the groupings made for it")]
    public async Task MenusFollowTheGroupings()
    {
        await Ren.OpenAsync(Fixture);

        var result = await Page.EvaluateJsonAsync("""
            async () => {
                await window.setUpTracks("grouped");
                const getStaleCount = () => {
                    const { groupings } = window.getTracksGrid().dataGroupingSettings;
                    const states = Array.from(document.querySelectorAll(".ren-data-grid__cell"))
                        .map(cell => cell.dataRowMenuState)
                        .filter(state => state?.grouping);
                    return [states.length > 0, states.filter(state => !groupings.entries.includes(state.grouping)).length];
                };
                const before = getStaleCount();
                Ren.DataSources.updateRows(window.tracksUri, [{ key: "track-1", values: { Genre: "Folk" } }]);
                await window.nextFrames(5);
                return [before, getStaleCount()];
            }
            """);

        Expect(result).ToEqual(new object[] { new object[] { true, 0 }, new object[] { true, 0 } });
    }

    [TestMethod("rows that are filtered out don't build up in the page")]
    public async Task FilteredOutRowsAreRemoved()
    {
        await Ren.OpenAsync(Fixture);

        var result = await Page.EvaluateJsonAsync("""
            async () => {
                Ren.DataSources.setRows(window.tracksUri, window.createTracks(2000));
                await window.nextFrames(4);
                const { sortFilterGroup } = window.getTracksGrid().dataGroupingSettings;
                const element = window.getTracksVisualisation().element;
                const count = () => element.querySelectorAll(".ren-data-grid__row-heading").length;
                const counts = [];
                for (let i = 0; i < 6; i++) {
                    const rowKeys = Array.from({ length: 100 }, (_, k) => "track-" + (i * 200 + k + 1));
                    sortFilterGroup.setRowFilterPredicates([{ type: "includeRowKeys", rowKeys }]);
                    await window.nextFrames(4);
                    await new Promise(resolve => setTimeout(resolve, 100));
                    counts.push(count());
                }
                sortFilterGroup.setRowFilterPredicates([]);
                await window.nextFrames(4);
                await new Promise(resolve => setTimeout(resolve, 100));
                const cell = element.querySelector(".ren-data-grid__cell.ren-c-2.ren-r-1");
                return [Math.max(...counts) <= counts[0] * 2, cell?.textContent];
            }
            """);

        Expect(result).ToEqual(new object[] { true, "Track 001" });
    }

    [TestMethod("a filter by row key shows just those rows, or none, and follows changes to the rows")]
    public async Task RowKeyFilter()
    {
        await Ren.OpenAsync(Fixture);

        var result = await Page.EvaluateJsonAsync("""
            async () => {
                const grid = window.getTracksGrid();
                const show = async (rowKeys) => {
                    grid.dataGroupingSettings.sortFilterGroup.setRowFilterPredicates([{ type: "includeRowKeys", rowKeys }]);
                    await window.nextFrames(4);
                    return grid.getShownRowKeys();
                };
                const some = await show(["track-3", "track-9", "track-new", "no-such-track"]);
                const [row] = window.createTracks(1);
                Ren.DataSources.setRows(window.tracksUri, [{ ...row, Id: "track-new" }, ...window.createTracks(5)]);
                await window.nextFrames(4);
                return [some, grid.getShownRowKeys(), await show([])];
            }
            """);

        Expect(result).ToEqual(new object[]
        {
            new[] { "track-3", "track-9" },
            new[] { "track-new", "track-3" },
            Array.Empty<string>()
        });
    }

    [TestMethod("a value in one of 50,000 rows is updated well within a frame")]
    public async Task LargeGridUpdatesQuickly()
    {
        await Ren.OpenAsync(Fixture);

        var times = await Page.EvaluateAsync<double[]>("""
            async () => {
                Ren.DataSources.setRows(window.tracksUri, window.createTracks(50000));
                await window.nextFrames(5);
                await new Promise(resolve => setTimeout(resolve, 700));
                const { sortFilterGroup } = window.getTracksGrid().dataGroupingSettings;
                const measure = async (getValues) => {
                    const times = [];
                    for (let i = 0; i < 12; i++) {
                        const start = performance.now();
                        Ren.DataSources.updateRows(window.tracksUri, [{ key: "track-" + (i + 2), values: getValues(i) }]);
                        Ren.DataSourceRowUpdates.flush();
                        times.push(performance.now() - start);
                        await window.nextFrames(2);
                    }
                    return times.sort((a, b) => a - b)[6];
                };
                const text = await measure(i => ({ Title: "Changed " + i }));
                const number = await measure(i => ({ Plays: 1000 + i }));
                sortFilterGroup.sort(2, 0, false);
                await window.nextFrames(5);
                return [text, number, await measure(i => ({ Title: "Changed again " + i }))];
            }
            """);

        TestContext.WriteLine($"Unsorted text {times[0]:0.0} ms, unsorted number {times[1]:0.0} ms, sorted text {times[2]:0.0} ms");
        Assert.IsTrue(times[0] < 16 && times[1] < 16, string.Join(", ", times));
    }
}
