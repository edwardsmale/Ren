const { createSalesTabularData } = require("./helpers/tabular-data");

const REGION_COLUMN_INDEX = 1;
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
     * Gets the one sheet exported from a grid with every column shown, holding its grouped data
     * where exportsGroups is true.
     */
    const exportSheet = (exportsGroups) => Ren.Excel.buildSheets([{
        tabularData,
        dataGroupingSettings: settings,
        gridState: { isColumnVisible: () => true },
        getRowValue: (rowModel, columnIndex) => tabularData.CompressionDictionary.decompressValue(
            rowModel.CV[columnIndex],
            columnIndex
        )
    }], exportsGroups)[0];

    const readColumn = (sheet, columnIndex) => sheet.rows.map(row => row[columnIndex]);

    /**
     * Groups the rows by region, totalling their sales, with the regions sorted by their totals,
     * highest first.
     */
    const groupByRegionSortedBySales = () => {

        settings.sortFilterGroup.applyGroupings({
            entries: [{
                groupByColumns: ["Region"],
                columns: { Sales: { aggregationType: "Sum" } },
                sortOrder: { column: "Sales", isDescending: true }
            }]
        });
    };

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

    test("buildSheets_GroupedData_ExportsAGroupRowForEachGroupInOrder", () => {

        groupByRegionSortedBySales();

        const sheet = exportSheet(true);

        expect(readColumn(sheet, REGION_COLUMN_INDEX)).toEqual(["South", "North", "East"]);
        expect(readColumn(sheet, SALES_COLUMN_INDEX)).toEqual([25, 17, ""]);
    });

    test("buildSheets_GroupedDataFiltered_TotalsOnlyTheRowsLeft", () => {

        groupByRegionSortedBySales();
        settings.sortFilterGroup.filter("Product", ["Pens"]);

        const sheet = exportSheet(true);

        expect(readColumn(sheet, REGION_COLUMN_INDEX).slice(0, 2)).toEqual(["North", "South"]);
        expect(readColumn(sheet, SALES_COLUMN_INDEX).slice(0, 2)).toEqual([10, 5]);
    });

    test("buildSheets_GroupedDataPaged_ExportsTheGroupsOnEveryPage", () => {

        groupByRegionSortedBySales();
        settings.sortFilterGroup.setPageSize(1);

        expect(readColumn(exportSheet(true), REGION_COLUMN_INDEX))
            .toEqual(["South", "North", "East"]);
    });

    test("buildSheets_GroupedGridsDataRows_ExportsEveryDataRow", () => {

        groupByRegionSortedBySales();

        expect(exportSheet(false).rows.length).toBe(5);
    });

    test("buildSheets_GroupedDataOfAnUngroupedGrid_ExportsItsDataRows", () => {

        expect(exportSheet(true).rows.length).toBe(5);
    });
});
