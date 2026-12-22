describe("Ren.TextMeasurement", () => {

    const { createTabularData } = require("./helpers/tabular-data.js");

    const LONG_NAME = " with a very much longer name than any of the others";
    const NAME_COLUMN_INDEX = 1;

    const noGroupings = { groupings: { entries: [] } };

    // Three digits, so that the names sort in the order they are given.
    const getName = (index) => "item " + String(index).padStart(3, "0");

    const getNames = (count, longIndex, longName) => {

        const names = [];

        for (let i = 0; i < count; i++) {
            names.push(i === longIndex ? longName ?? getName(i) + LONG_NAME : getName(i));
        }

        return names;
    };

    const getColumnWidth = (names, dataGroupingSettings) => Ren.TextMeasurement.calculateColumnWidth(
        createTabularData(["Name"], names.map(name => [name])),
        dataGroupingSettings ?? noGroupings,
        NAME_COLUMN_INDEX,
        false
    );

    const getExpectedWidth = (text, extraWidth) => Ren.TextUtils.measureText(text) +
        (extraWidth ?? 0) + Ren.DataGridConstants.cellPadding * 2 + 18;

    /**
     * Gets settings with a grouping whose groups show the given values in the name column.
     */
    const createGroupedSettings = (names) => ({
        groupings: {
            entries: [{
                getColumnAggregationType: () => Ren.AggregationTypeEnum.Max,
                groups: () => new Map(names.map((name, index) => [
                    index,
                    { formattedRowValues: [null, name] }
                ]))
            }]
        }
    });

    beforeEach(() => {

        jest.spyOn(Ren.AggregationIndicator, "getIndicator").mockImplementation(() => null);
    });

    afterEach(() => {

        jest.restoreAllMocks();
    });

    // Of 301 values, the first 100 are measured and then every third.
    test.each([
        ["AmongTheFirstHundred", 99, true],
        ["AmongTheSampled", 103, true],
        ["NotSampled", 101, false]
    ])("calculateColumnWidth_LongValue%s_MeasuredAccordingly", (_name, longIndex, isMeasured) => {

        const expected = getExpectedWidth(getName(0) + (isMeasured ? LONG_NAME : ""));

        // The digits are the same width, but not in every font.
        expect(Math.abs(getColumnWidth(getNames(301, longIndex)) - expected)).toBeLessThan(3);
    });

    test.each([
        ["AmongTheFirstHundred", 99, true],
        ["AmongTheSampled", 103, true],
        ["NotSampled", 101, false]
    ])("calculateColumnWidth_LongGroupValue%s_MeasuredAccordingly", (_name, longIndex, isMeasured) => {

        const settings = createGroupedSettings(getNames(301, longIndex));
        const expected = getExpectedWidth(getName(0) + (isMeasured ? LONG_NAME : ""));

        expect(Math.abs(getColumnWidth(getNames(2), settings) - expected)).toBeLessThan(3);
    });

    test.each([
        ["AmongTheFirstHundred", 0],
        ["AmongTheSampled", 103]
    ])("calculateColumnWidth_ExternalLink%s_LeavesRoomForItsIcon", (_name, linkIndex) => {

        const link = '<a href="/x" target="_blank">A link to somewhere else entirely</a>';
        const names = getNames(301);

        // Sorts by its place among the names in a real column, so it is given to the groups here.
        names[linkIndex] = link;

        expect(getColumnWidth(getNames(2), createGroupedSettings(names)))
            .toBe(getExpectedWidth(link, 16));
        expect(getColumnWidth([link])).toBe(getExpectedWidth(link, 16));
    });

    test("calculateColumnWidth_AggregationIndicator_AddsItsRoomToTheGroupsValues", () => {

        const settings = createGroupedSettings(getNames(1, 0));
        const without = getColumnWidth(getNames(1), settings);

        Ren.AggregationIndicator.getIndicator.mockImplementation(() => ({ text: "Max" }));

        expect(getColumnWidth(getNames(1), settings) - without)
            .toBe(Math.ceil(Ren.TextUtils.measureText("Max") * 0.8) + 6);
    });

    test("calculateColumnWidth_EmptyGroupValues_PassedOver", () => {

        const settings = createGroupedSettings([null, "", getName(1) + LONG_NAME]);

        expect(getColumnWidth(getNames(1), settings))
            .toBe(getExpectedWidth(getName(1) + LONG_NAME));
    });
});
