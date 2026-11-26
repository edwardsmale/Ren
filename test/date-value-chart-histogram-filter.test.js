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
});
