describe("Ren.DateValueChart_HistogramFilter", () => {

    const HistogramFilter = Ren.DateValueChart_HistogramFilter;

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

        expect(HistogramFilter.getSettings(
            { histogramFilter: { column: "Colour", values: ["Teal", "Amber", "Teal", 3] } },
            columnResolver,
            "Size"
        )).toEqual({ columnKey: "Colour", columnHeading: "Colour", values: ["Amber", "Teal"] });

        // Without values, every row is shown.
        expect(HistogramFilter.getSettings(
            { histogramFilter: { column: "Colour" } },
            columnResolver,
            "Size"
        ).values).toEqual([]);
    });

    test("getSettings_WithoutAColumnToFilterBy_IsNull", () => {

        expect(HistogramFilter.getSettings({}, columnResolver, "Size")).toBeNull();
        expect(HistogramFilter.getSettings(
            { histogramFilter: { column: "Weight" } },
            columnResolver,
            "Size"
        )).toBeNull();

        // The column binned can't filter itself.
        expect(HistogramFilter.getSettings(
            { histogramFilter: { column: "Size" } },
            columnResolver,
            "Size"
        )).toBeNull();
    });

    test("filterRows_KeepsTheRowsHoldingTheValues", () => {

        const filter = { columnKey: "Colour", values: ["Teal"] };

        expect(HistogramFilter.filterRows(rows, filter).map(row => row.Size)).toEqual([1, 3]);
        expect(HistogramFilter.filterRows(rows, { ...filter, values: ["Teal", ""] })
            .map(row => row.Size)).toEqual([1, 3, 4]);
        expect(HistogramFilter.filterRows(rows, { ...filter, values: [] })).toBe(rows);
        expect(HistogramFilter.filterRows(rows, null)).toBe(rows);
    });

    test("getValues_InOrderOfName", () => {

        expect(HistogramFilter.getValues(rows, "Colour")).toEqual(["", "Amber", "Teal"]);
    });

    test("getValuesLabel_SeparatedByCommas_OrShowAll", () => {

        expect(HistogramFilter.getValuesLabel([])).toBe("Show all");
        expect(HistogramFilter.getValuesLabel(["Teal"])).toBe("Teal");
        expect(HistogramFilter.getValuesLabel(["Teal", "Amber"])).toBe("Teal, Amber");
    });

    test("parseValueFilters_OnePerLine_EachOnce", () => {

        expect(HistogramFilter.parseValueFilters(" value != 0\n\nvalue > 3 \nvalue != 0"))
            .toEqual(["value != 0", "value > 3"]);
        expect(HistogramFilter.parseValueFilters("")).toEqual([]);
        expect(HistogramFilter.parseValueFilters(null)).toEqual([]);
    });

    test("readValueFilters_IgnoresAnythingNotAString", () => {

        expect(HistogramFilter.readValueFilters(["value > 1", 3, null, " "])).toEqual(["value > 1"]);
        expect(HistogramFilter.readValueFilters("value > 1")).toEqual([]);
    });

    test("getValueFiltersError_NamesTheLineWhereThereAreSeveral", () => {

        expect(HistogramFilter.getValueFiltersError("value != 0\nvalue * value < 100")).toBeNull();
        expect(HistogramFilter.getValueFiltersError("")).toBeNull();
        expect(HistogramFilter.getValueFiltersError("value >")).toMatch(/^Expected/);
        expect(HistogramFilter.getValueFiltersError("value > 1\n\nvalu > 2")).toMatch(/^Line 3: /);
    });

    test("getValueFiltersLabel_SeparatedBySemicolons", () => {

        expect(HistogramFilter.getValueFiltersLabel(["value != 0", "value > 3"]))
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

        expect(HistogramFilter.filterRowsByValue(sizedRows, "Size", ["value != 0", "value < 10"]))
            .toEqual([{ Size: 2 }, { Size: "3" }]);
        expect(HistogramFilter.filterRowsByValue(sizedRows, "Size", [])).toBe(sizedRows);

        // A condition that can't be compiled is passed over.
        expect(HistogramFilter.filterRowsByValue(sizedRows, "Size", ["value >"])).toBe(sizedRows);
    });

    test("filterRowsByValue_RowVals_ReadByTheirKeysInTheRows", () => {

        const rows = [
            { Size: 1, col7: "Paper" },
            { Size: 2, col7: "Pens" },
            { Size: 3, col7: "Paper" }
        ];

        const filters = ["rowVals.Brand = \"Paper\"", "value > 1"];

        expect(HistogramFilter.filterRowsByValue(rows, "Size", filters, { Brand: "col7" }))
            .toEqual([{ Size: 3, col7: "Paper" }]);

        // A column without a key reads as blank.
        expect(HistogramFilter.filterRowsByValue(rows, "Size", filters, {})).toEqual([]);
    });

    test("getValueFilterRowKeys_KeysTheColumnsTheConditionsRead", () => {

        const columnResolver = {
            getColumnIndex: column => ({ Brand: 7, col7: 7, Size: 1 })[column] ?? null,
            getColumnIdOrHeading: columnIndex => "col" + columnIndex
        };

        const filters = ["rowVals.Brand = 'Paper'", "rowVals[\"Size\"] > 1 and rowVals.Brand != ''"];

        expect(HistogramFilter.getValueFilterColumns(filters)).toEqual(["Brand", "Size"]);
        expect(HistogramFilter.getValueFilterRowKeys(filters.concat("rowVals.Nope > 1"), columnResolver))
            .toEqual({ Brand: "col7", Size: "col1" });

        expect(HistogramFilter.getValueFiltersError("rowVals.Nope > 1", columnResolver))
            .toBe("There's no column Nope");
        expect(HistogramFilter.getValueFiltersError("rowVals.Brand = 'Paper'", columnResolver))
            .toBeNull();
    });
});
