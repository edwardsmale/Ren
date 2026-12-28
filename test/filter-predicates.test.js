const { createSalesTabularData } = require("./helpers/tabular-data");

describe("FilterPredicates", () => {

    const FilterPredicates = Ren.FilterPredicates;

    let tabularData;

    beforeEach(() => {

        tabularData = createSalesTabularData();
    });

    /**
     * Gets whether each of the sales rows is excluded by the given predicates.
     */
    const readExclusions = (predicates) => {

        const isExcluded = FilterPredicates.compilePredicates(predicates, tabularData);
        const exclusions = [];

        for (let rowIndex = 0; rowIndex < tabularData.RowModels.length; rowIndex++) {
            exclusions.push(isExcluded(rowIndex));
        }

        return exclusions;
    };

    test("compilePredicates_ExcludeCombinations_ExcludesTheListedTuples", () => {

        expect(readExclusions([{
            type: "excludeCombinations",
            columns: ["Region", "Product"],
            tuples: [["North", "Pens"], ["East", "Paper"]]
        }])).toEqual([true, false, false, true, false]);
    });

    test("compilePredicates_AShortTuple_MatchesEverythingBeneathIt", () => {

        expect(readExclusions([{
            type: "excludeCombinations",
            columns: ["Region", "Product"],
            tuples: [["South"]]
        }])).toEqual([false, true, false, false, true]);
    });

    test("compilePredicates_IncludeCombinations_KeepsOnlyTheListedTuples", () => {

        expect(readExclusions([{
            type: "includeCombinations",
            columns: ["Product"],
            tuples: [["Paper"]]
        }])).toEqual([true, true, false, false, true]);
    });

    test("compilePredicates_NoTuples_KeepsEveryRow", () => {

        expect(readExclusions([{ type: "excludeCombinations", columns: ["Region"], tuples: [] }]))
            .toEqual([false, false, false, false, false]);
    });

    test("compilePredicates_Compare_KeepsTheRowsThatPass", () => {

        // The missing figure doesn't pass a numeric comparison.
        expect(readExclusions([{
            type: "compare",
            column: "Sales",
            operator: "greaterThan",
            value: 6
        }])).toEqual([false, true, false, true, false]);
    });

    test("compilePredicates_CompareBetween_IncludesBothEnds", () => {

        expect(readExclusions([{
            type: "compare",
            column: "Sales",
            operator: "between",
            value: 5,
            value2: 10
        }])).toEqual([false, false, false, true, true]);
    });

    test("compilePredicates_TwoPredicates_AreAnded", () => {

        expect(readExclusions([
            { type: "includeCombinations", columns: ["Product"], tuples: [["Pens"]] },
            { type: "compare", column: "Sales", operator: "lessThan", value: 8 }
        ])).toEqual([true, false, true, true, true]);
    });

    test("compilePredicates_AFunction_KeepsTheRowsItReturnsTruthyFor", () => {

        expect(readExclusions([{
            type: "function",
            spec: "rowVals.Region === \"North\""
        }])).toEqual([false, true, false, true, true]);
    });

    test("compilePredicates_ContainsText_KeepsRowsWithTheTextInAnyColumn", () => {

        expect(readExclusions([{
            type: "containsText",
            columns: ["Region", "Product", "Missing"],
            text: "PE"
        }])).toEqual([false, false, false, false, true]);

        expect(readExclusions([{
            type: "containsText",
            columns: ["Region", "Sales"],
            text: "7"
        }])).toEqual([true, true, false, true, true]);
    });

    test("compilePredicates_ContainsTextOfNoKnownColumns_KeepsEveryRow", () => {

        const isExcluded = FilterPredicates.compilePredicates(
            [{ type: "containsText", columns: ["Missing"], text: "x" }],
            tabularData
        );

        expect(!!isExcluded?.(0)).toBe(false);
    });

    test("compileRowObjectPredicates_ContainsText_ReadsColumnsByName", () => {

        const isExcluded = FilterPredicates.compileRowObjectPredicates([{
            type: "containsText",
            columns: ["Region", "Product"],
            text: "pen"
        }]);

        expect(isExcluded({ Region: "North", Product: "Pens" })).toBe(false);
        expect(isExcluded({ Region: "North", Product: null })).toBe(true);
    });

    test("compileRowObjectPredicates_ACombination_ReadsColumnsByName", () => {

        const isExcluded = FilterPredicates.compileRowObjectPredicates([{
            type: "excludeCombinations",
            columns: ["Region"],
            tuples: [["North"]]
        }]);

        expect(isExcluded({ Region: "North", Sales: 1 })).toBe(true);
        expect(isExcluded({ Region: "South", Sales: 1 })).toBe(false);
    });

    test("hasPredicates_AnEmptyList_ReturnsFalse", () => {

        expect(FilterPredicates.hasPredicates([])).toBe(false);
    });
});

describe("FilterPredicates group compare aggregation", () => {

    const FilterPredicates = Ren.FilterPredicates;
    const Grouping = Ren.DerivedDataGroupingSettings;

    const REGION_COLUMN_INDEX = 1;

    let tabularData;
    let settings;

    beforeEach(() => {

        tabularData = createSalesTabularData();

        // A region with more than one product shows an expand icon in place of them.
        settings = Grouping.create({
            tabularData,
            namePrefix: "test",
            entries: [{
                groupByColumns: ["Region"],
                columns: { Product: { aggregationType: "ExpandIcon" } }
            }],
            totalColumns: {}
        });
    });

    /**
     * Gets the regions the given predicates leave showing.
     */
    const readShownRegions = (predicates) => {

        const grouping = Grouping.getInnermostGroupByEntry(settings);
        const groups = [];

        grouping.groups().forEach((group) => groups.push(group));

        const isExcluded = FilterPredicates.compileGroupPredicates(
            predicates,
            tabularData,
            groups,
            null,
            settings.aggregation.createGroupValueAggregator(grouping.isOutermostGrouping)
        );

        return groups
            .filter((group) => !isExcluded(group))
            .map((group) => tabularData.CompressionDictionary.decompressValue(
                group.groupValues.get(group.position, REGION_COLUMN_INDEX),
                REGION_COLUMN_INDEX
            ))
            .sort();
    };

    test("compileGroupPredicates_NoAggregationType_TestsTheGroupRowValue", () => {

        expect(readShownRegions([{
            type: "compare",
            column: "Product",
            operator: "contains",
            value: "Pens"
        }])).toEqual([]);
    });

    test("compileGroupPredicates_ConcatenateAggregationType_TestsEveryValueInTheGroup", () => {

        expect(readShownRegions([{
            type: "compare",
            column: "Product",
            operator: "contains",
            value: "Pens",
            aggregationType: "Concatenate"
        }])).toEqual(["North", "South"]);
    });

    test("compileGroupPredicates_DistinctValuesAggregationType_TestsEveryValueInTheGroup", () => {

        expect(readShownRegions([{
            type: "compare",
            column: "Product",
            operator: "contains",
            value: "Paper",
            aggregationType: "DistinctValues"
        }])).toEqual(["East", "North"]);
    });
});
