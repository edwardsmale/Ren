describe("Ren.DateValueChart_ChartChoices", () => {

    const ChartChoices = Ren.DateValueChart_ChartChoices;
    const Formats = Ren.SpreadsheetColumnFormatEnum;

    const column = (ColumnIdOrHeading, ColumnFormat, Heading = ColumnIdOrHeading) =>
        ({ ColumnIdOrHeading, Heading, ColumnFormat });

    const COLUMNS = [
        column("__Count", Formats.Integer, "Count"),
        column("Shipped", Formats.Date),
        column("Shape", Formats.General),
        column("Colour", Formats.General),
        column("Size", Formats.Number),
        column("Weight", Formats.Integer),
        column("Fragile", Formats.Boolean),
        column("colour_id", Formats.General, "Colour ID")
    ];

    // The columns holding numbers, as found from the data's rows.
    const VALUE_COLUMNS = ["__Count", "Size", "Weight"];

    const describeChoices = (selectedColumns, dateColumnKey = null) => ChartChoices
        .getChartChoices(COLUMNS, selectedColumns, VALUE_COLUMNS, dateColumnKey)
        .map(choice => choice.xAxisType + " " + choice.heading);

    test("getChartChoices_DatesCategoriesAndNumbers_OffersEachInTurn", () => {

        expect(describeChoices(["Size", "Shipped", "Shape"], "Shipped"))
            .toEqual(["Date Shipped", "Category Shape", "Number Size"]);
    });

    test("getChartChoices_SeveralOfAType_OffersEachInTheOrderSelected", () => {

        expect(describeChoices(["Weight", "Colour", "Size", "Shape", "Fragile"])).toEqual([
            "Category Colour",
            "Category Shape",
            "Category Fragile",
            "Number Weight",
            "Number Size"
        ]);
    });

    test("getChartChoices_NoDateColumnGiven_OffersNoChartAcrossDates", () => {

        expect(describeChoices(["Shipped", "Size"])).toEqual(["Number Size"]);
    });

    test("getChartChoices_NamesEachByItsHeadingAndKeysItByItsId", () => {

        expect(ChartChoices.getChartChoices(COLUMNS, ["colour_id"], VALUE_COLUMNS, null))
            .toEqual([{ xAxisType: "Category", columnKey: "colour_id", heading: "Colour ID" }]);
    });

    test("getChartChoices_LeavesOutInternalAndUnknownColumns", () => {

        expect(describeChoices(["__Count", "Missing", "Size", "Size"])).toEqual(["Number Size"]);
    });

    test("isXColumn_NumberFormattedColumnOfText_IsNeitherCategoryNorNumber", () => {

        // Formatted as a number, but its rows hold no numbers, so it is no value column.
        const priceBand = column("Price Band", Formats.Currency);

        expect(ChartChoices.isXColumn(priceBand, "Category", VALUE_COLUMNS)).toBe(false);
        expect(ChartChoices.isXColumn(priceBand, "Number", VALUE_COLUMNS)).toBe(false);
    });
});
