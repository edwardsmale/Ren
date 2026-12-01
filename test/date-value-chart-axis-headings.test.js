describe("Ren.DateValueChart_Render_AxisLabel", () => {

    const AxisLabel = Ren.DateValueChart_Render_AxisLabel;

    const createProps = (valueHeading, columnSettings, axisLabel) => ({
        valueHeading,
        isMultiColumn: false,
        axes: { leftAxis: { label: axisLabel } },
        visualisation: {
            chartDataGroupingSettings: {
                groupings: { entries: [{ columns: { [valueHeading]: columnSettings } }] }
            }
        }
    });

    test("getHeadingLines_AveragedValues_HeadedAsAnAverage", () => {

        const props = createProps("Revenue", { aggregationType: Ren.AggregationTypeEnum.Average });

        expect(AxisLabel.getHeadingLines(props, "leftAxis")).toEqual(["Average Revenue"]);
    });

    test("getHeadingLines_ValuesNotAveraged_HeadedByTheColumnAlone", () => {

        const headingFor = (valueHeading, columnSettings) =>
            AxisLabel.getHeadingLines(createProps(valueHeading, columnSettings), "leftAxis")[0];

        expect(headingFor("Profit", {})).toBe("Profit");
        expect(headingFor("Profit", { aggregationType: "Sum" })).toBe("Profit");
        expect(headingFor("Revenue", { aggregationType: "Max" })).toBe("Revenue");
        expect(headingFor("Margin", {
            aggregationType: Ren.AggregationTypeEnum.Average,
            calcFunction: [{ name: "percentage-of" }]
        })).toBe("Margin");
        expect(headingFor("Average Price", { aggregationType: "Average" })).toBe("Average Price");
    });

    test("getHeadingLines_AxisWithALabelOfItsOwn_HeadedByIt", () => {

        expect(AxisLabel.getHeadingLines(createProps("Revenue", {}, "Takings"), "leftAxis"))
            .toEqual(["Takings"]);
    });

    test("getHeadingLines_LabelWithLineBreaks_ALineEach", () => {

        const props = createProps("Revenue", {}, "Revenue\r\nGross Profit\n\n");

        expect(AxisLabel.getHeadingLines(props, "leftAxis")).toEqual(["Revenue", "Gross Profit"]);
    });
});
