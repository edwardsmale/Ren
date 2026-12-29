// A data source with a row key, and helpers for the tests that change its rows.
window.trackGenres = ["Ambient", "Folk", "Jazz", "Techno"];

window.createTracks = (count) => Array.from({ length: count }, (_, index) => ({
    Id: "track-" + (index + 1),
    Title: "Track " + String(index + 1).padStart(3, "0"),
    Genre: window.trackGenres[index % window.trackGenres.length],
    Plays: (index * 37) % 101,
    Added: `2026-0${1 + index % 6}-${String(10 + index % 15)}`
}));

window.trackColumns = [
    { name: "Id", type: "string" },
    { name: "Title", type: "string" },
    { name: "Genre", type: "string" },
    { name: "Plays", type: "number", format: "integer" },
    { name: "Added", type: "date" }
];

window.tracksUri = "/inline/tracks";

window.setTracksDataSource = (rows, uri = window.tracksUri) =>
    Ren.DataSources_ProduceDataSource.produceDataSourceFromTabularDataSetCollection(
        Ren.DataSourcesAdapter_ArrayOfObjects.adaptResponse(
            { rowKey: "Id", columns: window.trackColumns, rows },
            uri,
            "Tracks"
        ),
        uri
    );

window.getTracksVisualisation = (id = "tracks") =>
    Ren.VisualisationCollection.getVisualisations()
        .find(({ element }) => element?.closest("#" + id) || element?.querySelector("#" + id)) ??
    Ren.VisualisationCollection.getVisualisations("GridSet")[0];

window.getTracksGrid = () => window.getTracksVisualisation().instance.dataGrids[0];

window.nextFrames = async (count = 3) => {
    for (let i = 0; i < count; i++) await new Promise(requestAnimationFrame);
};

// Settings to put a grid in before its rows are changed.
window.tracksSetups = {
    plain: () => {},
    sorted: ({ sortFilterGroup }) => sortFilterGroup.sort(2, 0, false),
    sortedByNumber: ({ sortFilterGroup }) => sortFilterGroup.sort(4, 0, true),
    filtered: ({ sortFilterGroup }) => sortFilterGroup.filter("Genre", ["Folk", "Jazz"]),
    grouped: (settings) => {

        settings.sortFilterGroup.addGrouping([3]);
        window.expandTracksGroup("Folk", settings);
    },
    nested: (settings) => {

        // The first two levels are a year, worked out from the date, and a genre.
        settings.sortFilterGroup.addGroupingWithCalcFunctions(
            [5],
            ["return value ? String(value).slice(0, 4) : value;"]
        );
        settings.sortFilterGroup.addGrouping([3]);
        settings.setAggregationType(4, settings.groupings.entries[0], Ren.AggregationTypeEnum.Sum);
        settings.sortFilterGroup.expandGroup(
            Array.from(settings.groupings.secondToLastGrouping().groups().values())
                .find(group => window.getTracksGrid().tabularData.CompressionDictionary
                    .decompressValue(group.groupByColumnValues.at(-1), 5) === "2026") ??
            settings.groupings.secondToLastGroup()
        );
    },
    styled: (settings) => {

        // Each cell's colour depends on the largest value in the column.
        settings.setStyleFunction(
            "cellStyleFunction",
            4,
            null,
            "return { 'background-color': value * 2 > overallSummaryStats.max ? 'lightgreen' : 'pink' };"
        );
    },
    paged: ({ sortFilterGroup }) => {

        sortFilterGroup.sort(2, 0, true);
        sortFilterGroup.setPageSize(30);
        sortFilterGroup.setPageIndex(1);
    },
    everything: (settings) => {

        settings.sortFilterGroup.addGrouping([3]);
        settings.sortFilterGroup.sort(4, 0, false);
        settings.sortFilterGroup.setRowFilterPredicates([
            { type: "compare", column: "Plays", operator: ">", value: "20" }
        ]);
        window.expandTracksGroup("Folk", settings);
        window.expandTracksGroup("Jazz", settings);
    }
};

window.setUpTracks = async (name) => {

    window.tracksSetups[name](window.getTracksGrid().dataGroupingSettings);
    await window.nextFrames(5);
    await new Promise(resolve => setTimeout(resolve, 100));
};

window.getTracksGroup = (genre, settings = window.getTracksGrid().dataGroupingSettings) => {

    const { decompressValue } = window.getTracksGrid().tabularData.CompressionDictionary;

    return Array.from(settings.groupings.entries[0].groups().values())
        .find(group => decompressValue(group.groupByColumnValues[0], 3) === genre);
};

window.expandTracksGroup = (genre, settings = window.getTracksGrid().dataGroupingSettings) =>
    settings.sortFilterGroup.expandGroup(window.getTracksGroup(genre, settings));

// What can be seen of a grid's rows: each cell's height down it, column, text and colours.  Not how
// far along it is, as columns are only fitted to their text when a grid is created.
window.describeGrid = () => {

    const viewport = window.getTracksVisualisation().element.querySelector(".ren-grid-set__viewport");
    const view = viewport.getBoundingClientRect();

    return Array.from(viewport.querySelectorAll(
        ".ren-data-grid__cell, .ren-data-grid__row-heading, .ren-data-grid__group-ctrls"
    )).map(element => {

        const box = element.getBoundingClientRect();

        if (box.width === 0 || box.bottom <= view.top || box.top >= view.bottom) return null;

        const { backgroundColor, color } = getComputedStyle(element);
        const type = element.className.match(/ren-data-grid__[\w-]+/)[0].slice(15);
        const heading = type === "row-heading" ? getComputedStyle(element, "::before").content : "";

        return {
            top: Math.round(box.top - view.top),
            column: Ren.HtmlUtils.getColumnIndex(element) ?? "",
            text: [
                type, element.textContent.trim(), heading, backgroundColor, color,
                element.classList.contains("ren-data-grid__cell--null") ? "NULL" : ""
            ].join("|")
        };
    })
        .filter(Boolean)
        .sort((a, b) => a.top - b.top || a.column - b.column || (a.text < b.text ? -1 : 1))
        .map(({ top, column, text }) => `${top},${column} ${text}`);
};

// What can be seen at the grid's top, part of the way down it, and at its bottom.
window.describeWholeGrid = async () => {

    const viewport = window.getTracksVisualisation().element.querySelector(".ren-grid-set__viewport");
    const descriptions = [];

    for (const scrollTop of [0, 1500, 100000]) {

        viewport.scrollTop = scrollTop;
        await window.nextFrames(4);
        descriptions.push(`at ${viewport.scrollTop} of ${viewport.scrollHeight}`, ...window.describeGrid());
    }

    return descriptions;
};

window.setTracksDataSource(window.initialTracks ?? window.createTracks(200));
