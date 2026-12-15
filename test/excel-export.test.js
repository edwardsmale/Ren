const { createTabularData, createSalesTabularData } = require("./helpers/tabular-data");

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
        expect(sheet.columns[PRODUCT_COLUMN_INDEX].format).toBe("#,##0");
    });

    test("buildSheets_WholeNumbers_ExportsThemWithThousandSeparators", () => {

        expect(exportSheet().columns[SALES_COLUMN_INDEX].format).toBe("#,##0");
    });

    test("buildSheets_NumbersWithFractions_ExportsThemWithSeparatorsAndTwoDecimalPlaces", () => {

        tabularData = createTabularData(["Weight"], [[1234.5], [2]]);

        settings = Ren.DataGroupingSettingsFactory.createDataGroupingSettings(
            tabularData,
            { dataGroupingSettingsGroup: "test" },
            new Set(),
            true
        );

        settings.sortFilterGroup.applyGroupings({ entries: [] });

        const sheet = exportSheet();

        expect(readColumn(sheet, 1)).toEqual([1234.5, 2]);
        expect(sheet.columns[1].format).toBe("#,##0.00");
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

    // A format function that only shows the numbers its own way leaves them numbers, in the
    // matching Excel format.
    test("buildSheets_ACurrencyFormatFunction_ExportsNumbersInACurrencyFormat", () => {

        settings.setDataRowsFormatFunction("Sales", { name: "currency" });

        const sheet = exportSheet();

        expect(readColumn(sheet, SALES_COLUMN_INDEX)).toEqual([10, 5, 7, "", 20]);
        expect(sheet.columns[SALES_COLUMN_INDEX].format)
            .toBe(Ren.ValueFormatter.getExcelFormats().currency);
    });

    test("buildSheets_APercentageOf100FormatFunction_ExportsFractionsInAPercentageFormat", () => {

        settings.setDataRowsFormatFunction("Sales", { name: "percentage-div-100-2-dp" });

        const sheet = exportSheet();

        expect(readColumn(sheet, SALES_COLUMN_INDEX)).toEqual([0.1, 0.05, 0.07, "", 0.2]);
        expect(sheet.columns[SALES_COLUMN_INDEX].format).toBe("0.00%");
    });

    // Any other format function is exported as what it shows.
    test("buildSheets_AFormatFunctionGivingText_ExportsTheText", () => {

        settings.setDataRowsFormatFunction("Sales", "return value + ' units';");

        expect(readColumn(exportSheet(), SALES_COLUMN_INDEX).slice(0, 2))
            .toEqual(["10 units", "5 units"]);
    });

    test("buildSheets_AFormatFunctionShowingNulls_ExportsTheNumbersAndWhatNullsShow", () => {

        settings.setDataRowsFormatFunction("Sales", { name: "show-null-as-dash" });

        expect(readColumn(exportSheet(), SALES_COLUMN_INDEX)).toEqual([10, 5, 7, "-", 20]);
    });

    test("buildSheets_AFormatFunctionGivingALink_ExportsAHyperlink", () => {

        settings.setDataRowsFormatFunction(
            "Product",
            "return '<a href=\"https://example.com/' + value + '\">' + value + '</a>';"
        );

        expect(readColumn(exportSheet(), PRODUCT_COLUMN_INDEX)[0]).toEqual({
            formula: "HYPERLINK(\"https://example.com/Pens\", \"Pens\")",
            value: "Pens"
        });
    });

    test("buildSheets_AFormatFunctionAfterACalcFunction_FormatsTheCalculatedValues", () => {

        settings.setDataRowsCalcFunction("Product", { name: "string-length" });
        settings.setDataRowsFormatFunction("Product", "return value + ' letters';");

        expect(readColumn(exportSheet(), PRODUCT_COLUMN_INDEX).slice(0, 3))
            .toEqual(["4 letters", "4 letters", "5 letters"]);
    });

    test("buildSheets_GroupedDataWithAFormatFunction_ExportsWhatTheGroupRowsShow", () => {

        settings.sortFilterGroup.applyGroupings({
            entries: [{
                groupByColumns: ["Region"],
                columns: {
                    Sales: {
                        aggregationType: "Sum",
                        valueFormatFunction: ["return 'Total ' + value;"]
                    }
                },
                sortOrder: { column: "Sales", isDescending: true }
            }]
        });

        expect(readColumn(exportSheet(true), SALES_COLUMN_INDEX).slice(0, 2))
            .toEqual(["Total 25", "Total 17"]);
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
