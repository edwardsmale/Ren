describe("Ren.CreateWordCloud_PrepareData", () => {

    const PrepareData = Ren.CreateWordCloud_PrepareData;

    test("hasWords_RowsWithWordsOrNulls_True", () => {

        expect(PrepareData.hasWords([{ Colour: "" }, { Colour: "Teal" }], "Colour")).toBe(true);
        expect(PrepareData.hasWords([{ Colour: Ren.NullSentinel }], "Colour")).toBe(true);
    });

    test("hasWords_RowsWithoutWords_False", () => {

        // As a grid's group rows are, where it is grouped by another column.
        expect(PrepareData.hasWords([{ Colour: "" }, { Shape: "Circle" }], "Colour")).toBe(false);
        expect(PrepareData.hasWords([], "Colour")).toBe(false);
        expect(PrepareData.hasWords(null, "Colour")).toBe(false);
    });
});
