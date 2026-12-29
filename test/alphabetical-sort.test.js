const { createTabularData } = require("./helpers/tabular-data");

const NAMES = ["Zenith", "acme", "Track 10", null, "Élan", "Track 9", "elan", "Acme", "Monday"];

describe("The alphabetical sort column hint", () => {

    const createSettings = (columns) => {

        const tabularData = createTabularData(columns, NAMES.map((name, index) => [name, index]));

        return {
            tabularData,
            settings: Ren.DataGroupingSettingsFactory.createDataGroupingSettings(
                tabularData,
                { dataGroupingSettingsGroup: "test" },
                new Set(),
                true
            )
        };
    };

    const HINTED = [{ name: "Name", type: "string", sort: "alphabetical" }, "Number"];

    const readSortedNames = ({ settings }) => {

        const rowIndexes = NAMES.map((name, index) => index);

        settings.sortFilterGroup.sortDataRows(rowIndexes);

        return rowIndexes.map(rowIndex => NAMES[rowIndex]);
    };

    test("sort_Ascending_IgnoresCaseAndAccentsAndReadsNumbers", () => {

        const target = createSettings(HINTED);

        target.settings.sortFilterGroup.sort(1, 0, false);

        // Those with the same place stay in the order they came in.
        expect(readSortedNames(target)).toEqual(
            [null, "acme", "Acme", "Élan", "elan", "Monday", "Track 9", "Track 10", "Zenith"]
        );
    });

    test("sort_Descending_PutsTheLastFirst", () => {

        const target = createSettings(HINTED);

        target.settings.sortFilterGroup.sort(1, 0, true);

        const names = readSortedNames(target);

        expect(names.slice(0, 3)).toEqual(["Zenith", "Track 10", "Track 9"]);
        expect(names[names.length - 1]).toEqual(null);
    });

    test("sort_WithoutTheHint_IsByCharacterCode", () => {

        const target = createSettings(["Name", "Number"]);

        target.settings.sortFilterGroup.sort(1, 0, false);

        const names = readSortedNames(target);

        expect(names.indexOf("acme") > names.indexOf("Zenith")).toBe(true);
    });

    test("sort_OfGroups_IsAlphabeticalToo", () => {

        const { tabularData, settings } = createSettings(HINTED);

        settings.sortFilterGroup.applyGroupings({
            entries: [{ groupByColumns: ["Name"], sortOrder: { column: "Name", isDescending: false } }]
        });

        const names = [];

        settings.groupings.secondToLastGrouping().groups().forEach((group) => {

            const name = tabularData.CompressionDictionary.decompressValue(
                group.groupByColumnValues[0],
                1
            );

            names.push({ name, rowY: settings.rowYs[group.groupRowIndex + tabularData.HeadingCount] });
        });

        names.sort((a, b) => a.rowY - b.rowY);

        expect(names.map(({ name }) => name).filter(name => /^(acme|T|Z)/.test(name)))
            .toEqual(["acme", "Track 9", "Track 10", "Zenith"]);
    });

    test("hint_ThatCantBeUsed_Throws", () => {

        expect(() => createSettings([{ name: "Name", sort: "backwards" }, "Number"])).toThrow();
        expect(() => createSettings([{ name: "Name", type: "number", sort: "alphabetical" }, "Number"]))
            .toThrow();
    });
});
