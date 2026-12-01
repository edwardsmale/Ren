describe("Ren.CreateWordCloud_PrepareData", () => {

    const PrepareData = Ren.CreateWordCloud_PrepareData;

    const props = { wordHeading: "Colour", countHeading: "Count" };

    test("prepareData_DataRowsRepeatingAWord_CountsSummedPerWord", () => {

        const rows = [
            { Colour: "Teal", Count: 2 },
            { Colour: "Red", Count: 4 },
            { Colour: "Teal", Count: 3 }
        ];

        expect(PrepareData.prepareData(rows, props)).toEqual([
            { Colour: "Teal", Count: 5 },
            { Colour: "Red", Count: 4 }
        ]);
    });

    test("prepareData_RowsCountedOnce_RowsCountedPerWord", () => {

        const rows = [
            { Colour: "Teal", Count: 1 },
            { Colour: "Red", Count: 1 },
            { Colour: "Teal", Count: 1 }
        ];

        expect(PrepareData.prepareData(rows, props)).toEqual([
            { Colour: "Teal", Count: 2 },
            { Colour: "Red", Count: 1 }
        ]);
    });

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
