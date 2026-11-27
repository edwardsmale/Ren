describe("Ren.DateValueChart_ChartFilter", () => {

    const ChartFilter = Ren.DateValueChart_ChartFilter;

    // Resolves the columns "Size", "Colour" and "Shape" by their headings.
    const columnResolver = {
        getColumnIndex: column => ["Size", "Colour", "Shape"].indexOf(column) === -1
            ? null
            : ["Size", "Colour", "Shape"].indexOf(column),
        getColumnIdOrHeading: index => ["Size", "Colour", "Shape"][index],
        getColumnHeading: index => ["Size", "Colour", "Shape"][index]
    };

    const rows = [
        { Size: 1, Colour: "Teal" },
        { Size: 2, Colour: "Amber" },
        { Size: 3, Colour: "Teal" },
        { Size: 4, Colour: null }
    ];

    test("parseValueFilters_OnePerLine_EachOnce", () => {

        expect(ChartFilter.parseValueFilters(" value != 0\n\nvalue > 3 \nvalue != 0"))
            .toEqual(["value != 0", "value > 3"]);
        expect(ChartFilter.parseValueFilters("")).toEqual([]);
        expect(ChartFilter.parseValueFilters(null)).toEqual([]);
    });

    test("readValueFilters_IgnoresAnythingNotAString", () => {

        expect(ChartFilter.readValueFilters(["value > 1", 3, null, " "])).toEqual(["value > 1"]);
        expect(ChartFilter.readValueFilters("value > 1")).toEqual([]);
    });

    test("getValueFiltersError_NamesTheLineWhereThereAreSeveral", () => {

        expect(ChartFilter.getValueFiltersError("value != 0\nvalue * value < 100")).toBeNull();
        expect(ChartFilter.getValueFiltersError("")).toBeNull();
        expect(ChartFilter.getValueFiltersError("value >")).toMatch(/^Expected/);
        expect(ChartFilter.getValueFiltersError("value > 1\n\nvalu > 2")).toMatch(/^Line 3: /);
    });

    test("getValueFiltersLabel_SeparatedBySemicolons", () => {

        expect(ChartFilter.getValueFiltersLabel(["value != 0", "value > 3"]))
            .toBe("value != 0; value > 3");
    });

    test("filterRowsByValue_KeepsTheRowsMeetingEveryCondition", () => {

        const sizedRows = [
            { Size: 0 },
            { Size: "0.00" },
            { Size: 2 },
            { Size: null },
            { Size: "3" },
            { Size: 12 }
        ];

        expect(ChartFilter.filterRowsByValue(sizedRows, "Size", ["value != 0", "value < 10"]))
            .toEqual([{ Size: 2 }, { Size: "3" }]);
        expect(ChartFilter.filterRowsByValue(sizedRows, "Size", [])).toBe(sizedRows);

        // A condition that can't be compiled is passed over.
        expect(ChartFilter.filterRowsByValue(sizedRows, "Size", ["value >"])).toBe(sizedRows);
    });

    test("filterRowsByValue_RowVals_ReadByTheirKeysInTheRows", () => {

        const rows = [
            { Size: 1, col7: "Paper" },
            { Size: 2, col7: "Pens" },
            { Size: 3, col7: "Paper" }
        ];

        const filters = ["rowVals.Brand = \"Paper\"", "value > 1"];

        expect(ChartFilter.filterRowsByValue(rows, "Size", filters, { Brand: "col7" }))
            .toEqual([{ Size: 3, col7: "Paper" }]);

        // A column without a key reads as blank.
        expect(ChartFilter.filterRowsByValue(rows, "Size", filters, {})).toEqual([]);
    });

    test("getValueFilterRowKeys_KeysTheColumnsTheConditionsRead", () => {

        const columnResolver = {
            getColumnIndex: column => ({ Brand: 7, col7: 7, Size: 1 })[column] ?? null,
            getColumnIdOrHeading: columnIndex => "col" + columnIndex
        };

        const filters = ["rowVals.Brand = 'Paper'", "rowVals[\"Size\"] > 1 and rowVals.Brand != ''"];

        expect(ChartFilter.getValueFilterColumns(filters)).toEqual(["Brand", "Size"]);
        expect(ChartFilter.getValueFilterRowKeys(filters.concat("rowVals.Nope > 1"), columnResolver))
            .toEqual({ Brand: "col7", Size: "col1" });

        expect(ChartFilter.getValueFiltersError("rowVals.Nope > 1", columnResolver))
            .toBe("There's no column Nope");
        expect(ChartFilter.getValueFiltersError("rowVals.Brand = 'Paper'", columnResolver))
            .toBeNull();
    });

    test("getEntrySettings_Histogram_TestsTheNumbersItBins", () => {

        const settings = ChartFilter.getEntrySettings(
            { filterValues: ["value != 0"] },
            columnResolver,
            { type: "Number", columnKey: "Size" },
            ["__Count"]
        );

        expect(settings.valueColumnKey).toBe("Size");
        expect(settings.valueFilters).toEqual(["value != 0"]);
    });

    test("getEntrySettings_OverDates_TestsTheFirstValueColumn", () => {

        const settings = ChartFilter.getEntrySettings(
            { filterValues: ["value > 1"] },
            columnResolver,
            null,
            ["Size", "Shape"]
        );

        expect(settings.valueColumnKey).toBe("Size");
        expect(settings.valueColumnHeading).toBe("Size");
    });

    test("applyEntrySettings_KeepsTheRowsMeetingTheValueFilters", () => {

        const chartFilter = ChartFilter.getEntrySettings(
            { filterValues: ["value > 1"] },
            columnResolver,
            null,
            ["Size"]
        );

        expect(ChartFilter.applyEntrySettings(rows, chartFilter).map(row => row.Size))
            .toEqual([2, 3, 4]);
        expect(ChartFilter.applyEntrySettings(rows, null)).toBe(rows);
    });

    test("buildPredicates_ValueFilters_KeepOnlyTheRowsMeetingThem", () => {

        const predicates = ChartFilter.buildPredicates(
            { valueFilters: ["value != 0", "value % 2 = 1"] },
            "Size"
        );

        const compare = { type: "compare", column: "Size", operator: "valueExpression" };

        expect(predicates).toEqual([
            { ...compare, value: "value != 0", slot: 2 },
            { ...compare, value: "value % 2 = 1", slot: 3 }
        ]);

        const isExcluded = Ren.FilterPredicates.compileRowObjectPredicates(predicates, []);

        expect([0, 1, 2, 3, null].map(size => isExcluded({ Size: size })))
            .toEqual([true, false, true, false, true]);
    });

    test("buildPredicates_ValueFiltersReadingRowVals_TestTheWholeRow", () => {

        const predicates = ChartFilter.buildPredicates(
            { valueFilters: ["rowVals.Shape = 'Round' and value > 1"] },
            "Size"
        );

        const isExcluded = Ren.FilterPredicates.compileRowObjectPredicates(predicates, []);

        expect(isExcluded({ Size: 2, Shape: "Round" })).toBe(false);
        expect(isExcluded({ Size: 2, Shape: "Square" })).toBe(true);
        expect(isExcluded({ Size: 1, Shape: "Round" })).toBe(true);
    });
});
