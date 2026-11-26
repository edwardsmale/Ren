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

    test("getSettings_NamesTheColumnAndValue", () => {

        expect(ChartFilter.getSettings(
            { filterBy: { column: "Colour", values: ["Teal", "Amber", "Teal", 3] } },
            columnResolver,
            "Size"
        )).toEqual({ columnKey: "Colour", columnHeading: "Colour", values: ["Amber", "Teal"] });

        // Without values, every row is shown.
        expect(ChartFilter.getSettings(
            { filterBy: { column: "Colour" } },
            columnResolver,
            "Size"
        ).values).toEqual([]);
    });

    test("getSettings_WithoutAColumnToFilterBy_IsNull", () => {

        expect(ChartFilter.getSettings({}, columnResolver, "Size")).toBeNull();
        expect(ChartFilter.getSettings(
            { filterBy: { column: "Weight" } },
            columnResolver,
            "Size"
        )).toBeNull();

        // The column binned can't filter itself.
        expect(ChartFilter.getSettings(
            { filterBy: { column: "Size" } },
            columnResolver,
            "Size"
        )).toBeNull();
    });

    test("filterRows_KeepsTheRowsHoldingTheValues", () => {

        const filter = { columnKey: "Colour", values: ["Teal"] };

        expect(ChartFilter.filterRows(rows, filter).map(row => row.Size)).toEqual([1, 3]);
        expect(ChartFilter.filterRows(rows, { ...filter, values: ["Teal", ""] })
            .map(row => row.Size)).toEqual([1, 3, 4]);
        expect(ChartFilter.filterRows(rows, { ...filter, values: [] })).toBe(rows);
        expect(ChartFilter.filterRows(rows, null)).toBe(rows);
    });

    test("getValues_InOrderOfName", () => {

        expect(ChartFilter.getValues(rows, "Colour")).toEqual(["", "Amber", "Teal"]);
    });

    test("getValuesLabel_SeparatedByCommas_OrShowAll", () => {

        expect(ChartFilter.getValuesLabel([])).toBe("Show all");
        expect(ChartFilter.getValuesLabel(["Teal"])).toBe("Teal");
        expect(ChartFilter.getValuesLabel(["Teal", "Amber"])).toBe("Teal, Amber");
    });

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
            { filterBy: { column: "Colour" }, filterValues: ["value != 0"] },
            columnResolver,
            { type: "Number", columnKey: "Size" },
            ["__Count"]
        );

        expect(settings.valueColumnKey).toBe("Size");
        expect(settings.valueFilters).toEqual(["value != 0"]);
        expect(settings.filter.columnKey).toBe("Colour");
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
        expect(settings.filter).toBeNull();
    });

    test("getEntrySettings_ByTheColumnDrawnAcross_HasNoFilter", () => {

        const settings = ChartFilter.getEntrySettings(
            { filterBy: { column: "Colour" } },
            columnResolver,
            { type: "Category", columnKey: "Colour" },
            ["Size"]
        );

        expect(settings.filter).toBeNull();
    });

    test("applyEntrySettings_ValueFiltersThenTheColumnsValues", () => {

        const chartFilter = ChartFilter.getEntrySettings(
            { filterBy: { column: "Colour", values: ["Teal"] }, filterValues: ["value > 1"] },
            columnResolver,
            null,
            ["Size"]
        );

        const filtered = ChartFilter.applyEntrySettings(rows, chartFilter);

        expect(filtered.includedRows.map(row => row.Size)).toEqual([2, 3, 4]);
        expect(filtered.rows.map(row => row.Size)).toEqual([3]);
    });

    test("buildPredicates_ValueFilters_KeepOnlyTheRowsMeetingThem", () => {

        const predicates = ChartFilter.buildPredicates(
            { filter: null, valueFilters: ["value != 0", "value % 2 = 1"] },
            "Size",
            null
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
            { filter: null, valueFilters: ["rowVals.Shape = 'Round' and value > 1"] },
            "Size",
            null
        );

        const isExcluded = Ren.FilterPredicates.compileRowObjectPredicates(predicates, []);

        expect(isExcluded({ Size: 2, Shape: "Round" })).toBe(false);
        expect(isExcluded({ Size: 2, Shape: "Square" })).toBe(true);
        expect(isExcluded({ Size: 1, Shape: "Round" })).toBe(true);
    });

    test("buildPredicates_FilterWithValues_IncludesThem", () => {

        expect(ChartFilter.buildPredicates(
            { filter: { values: ["Teal"] }, valueFilters: [] },
            "Size",
            "Colour"
        )).toEqual([{ type: "includeCombinations", columns: ["Colour"], tuples: [["Teal"]] }]);

        // Showing every row, it filters nothing.
        expect(ChartFilter.buildPredicates(
            { filter: { values: [] }, valueFilters: [] },
            "Size",
            "Colour"
        )).toEqual([]);
    });

    test("readStoredPosition_Numbers_RoundedToWholePixels", () => {

        expect(ChartFilter.readStoredPosition({ left: -12.4, top: 30.6 }))
            .toEqual({ left: -12, top: 31 });
    });

    test("readStoredPosition_MissingOrNotNumbers_Null", () => {

        expect(ChartFilter.readStoredPosition(undefined)).toBeNull();
        expect(ChartFilter.readStoredPosition({ left: 5 })).toBeNull();
        expect(ChartFilter.readStoredPosition({ left: "5", top: 5 })).toBeNull();
    });
});
