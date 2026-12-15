const { createSalesTabularData } = require("./helpers/tabular-data");

const PRODUCT_COLUMN_INDEX = 2;
const SALES_COLUMN_INDEX = 3;

describe("Excel export", () => {

    let tabularData;
    let settings;

    beforeEach(() => {

        tabularData = createSalesTabularData();

        settings = Ren.DataGroupingSettingsFactory.createDataGroupingSettings(
            tabularData,
            { dataGroupingSettingsGroup: "test" },
            new Set(),
            true
        );

        settings.sortFilterGroup.applyGroupings({ entries: [] });
    });

    /**
     * Gets the one sheet exported from a grid with every column shown.
     */
    const exportSheet = () => Ren.Excel.buildSheets([{
        tabularData,
        dataGroupingSettings: settings,
        gridState: { isColumnVisible: () => true },
        getRowValue: (rowModel, columnIndex) => tabularData.CompressionDictionary.decompressValue(
            rowModel.CV[columnIndex],
            columnIndex
        )
    }])[0];

    const readColumn = (sheet, columnIndex) => sheet.rows.map(row => row[columnIndex]);

    test("buildSheets_ACalcFunction_ExportsItsValuesAsNumbersItGives", () => {

        settings.setDataRowsCalcFunction("Product", { name: "string-length" });

        const sheet = exportSheet();

        expect(readColumn(sheet, PRODUCT_COLUMN_INDEX)).toEqual([4, 4, 5, 5, 3]);
        expect(sheet.columns[PRODUCT_COLUMN_INDEX].format).toBe("0");
    });

    // A function of the user's own says nothing of what it gives, so its column keeps its number
    // format.
    test("buildSheets_ACalcFunctionGivingSortableValues_ExportsTheTextShown", () => {

        settings.setDataRowsCalcFunction(
            "Sales",
            "return value >= 10 ? '2¬High' : '1¬Low';"
        );

        expect(readColumn(exportSheet(), SALES_COLUMN_INDEX)).toEqual([
            "High", "Low", "Low", "Low", "High"
        ]);
    });

    test("buildSheets_ACalcFunctionGivingTextInANumberColumn_ExportsTheText", () => {

        settings.setDataRowsCalcFunction("Sales", "return value ? 'Y' : 'N';");

        expect(readColumn(exportSheet(), SALES_COLUMN_INDEX)).toEqual(["Y", "Y", "Y", "N", "Y"]);
    });

    test("buildSheets_ABinningCalcFunction_ExportsTheBinsShown", () => {

        settings.setDataRowsCalcFunction("Sales", { name: "bin-0-1-10-100" });

        expect(readColumn(exportSheet(), SALES_COLUMN_INDEX)).toEqual([
            "2-10", "2-10", "2-10", "-", "11-100"
        ]);
    });

    test("buildSheets_DataRowsSorted_ExportsTheRowsInThatOrder", () => {

        settings.sortFilterGroup.sort(SALES_COLUMN_INDEX, -1, true);

        expect(readColumn(exportSheet(), SALES_COLUMN_INDEX)).toEqual([20, 10, 7, 5, ""]);
    });

    test("buildSheets_SortedThenFiltered_ExportsTheRowsLeftInOrder", () => {

        settings.sortFilterGroup.sort(PRODUCT_COLUMN_INDEX, -1, false);
        settings.sortFilterGroup.filter("Region", ["North", "South"]);

        expect(readColumn(exportSheet(), PRODUCT_COLUMN_INDEX)).toEqual([
            "Ink", "Paper", "Pens", "Pens"
        ]);
    });
});
