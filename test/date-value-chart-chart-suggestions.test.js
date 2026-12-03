describe("Ren.DateValueChart_ChartSuggestions", () => {

    const Suggestions = Ren.DateValueChart_ChartSuggestions;
    const Period = Ren.DatePeriodEnum;

    const time = (date) => Date.parse(date + "T00:00:00Z");

    const dates = (key, datePeriod, from, to, distinctCount = 1000) =>
        ({ key, heading: key, kind: "date", datePeriod, minTime: time(from), maxTime: time(to), distinctCount });

    const measure = (key, distinctCount, settings = {}) => Object.assign(
        { key, heading: key, kind: "measure", valueCount: 100, distinctCount, min: 0, max: 50 },
        settings
    );

    const category = (key, distinctCount, topShare = 0.5) =>
        ({ key, heading: key, kind: "category", valueCount: 100, distinctCount, topShare });

    // Eleven quarters, from Q2 2024.
    const QUARTERS = dates("Quarter", Period.Quarter, "2024-04-01", "2026-10-01");

    const describeSuggestions = (profiles, options = { canCountRows: true }) => Suggestions
        .getChartSuggestions(profiles, options)
        .map(suggestion => suggestion.chartTypeName + ": " + suggestion.title);

    test("getTrendPeriods_QuarterlyDates_ByQuarterThenYear", () => {

        expect(Suggestions.getTrendPeriods(QUARTERS)).toEqual([Period.Quarter, Period.Year]);
    });

    test("getTrendPeriods_DailyDatesOverTwoYears_CoarsenedToAtMostSixtyPeriodsThenFinerAndCoarser", () => {

        const days = dates("Day", Period.Day, "2024-01-01", "2025-12-31");

        expect(Suggestions.getTrendPeriods(days)).toEqual([Period.Month, Period.Week, Period.Quarter]);
    });

    test("getTrendPeriods_MonthlyDatesOverManyYears_ByMonthThenQuarterAndYear", () => {

        const months = dates("Month", Period.Month, "2020-01-01", "2024-12-01");

        expect(Suggestions.getTrendPeriods(months)).toEqual([Period.Month, Period.Quarter, Period.Year]);
    });

    test("getTrendPeriods_FewDatesOverALongTime_CoarsenedToAboutAsManyPeriodsAsDates", () => {

        // Eight dates over most of a year span 45 weeks, but 11 months.
        const days = dates("Day", Period.Day, "2024-01-16", "2024-11-21", 8);

        expect(Suggestions.getTrendPeriods(days)).toEqual([Period.Month, Period.Quarter]);
    });

    test("getTrendPeriods_FewDatesOverAWeek_ByDay", () => {

        // Three dates span seven days but only one week.
        const days = dates("Day", Period.Day, "2024-01-12", "2024-01-18", 3);

        expect(Suggestions.getTrendPeriods(days)).toEqual([Period.Day]);
    });

    test("getTrendPeriods_GridGroupsByAPeriodTheDatesSuit_ByThatPeriod", () => {

        const days = dates("Day", Period.Day, "2024-01-01", "2025-12-31");

        expect(Suggestions.getTrendPeriods(days, "date-week-start"))
            .toEqual([Period.Week, Period.Month, Period.Quarter]);
    });

    test("getTrendPeriods_GridGroupsByAPeriodFinerThanTheDates_ByTheDatesOwn", () => {

        expect(Suggestions.getTrendPeriods(QUARTERS, "date-day-start")).toEqual([Period.Quarter, Period.Year]);
    });

    test("getTrendPeriods_DatesSpanTooFewPeriods_NoTrend", () => {

        expect(Suggestions.getTrendPeriods(dates("Quarter", Period.Quarter, "2024-01-01", "2024-04-01")))
            .toEqual([]);
    });

    test("getChartSuggestions_QuarterlyCountsOfNoughtsAndOnes_NoHistogram", () => {

        expect(describeSuggestions([QUARTERS, measure("Order Lines", 2, { max: 1 })])).toEqual([
            "Date/Value Chart: Order Lines by Quarter",
            "Date/Value Chart: Order Lines by Year"
        ]);
    });

    test("getChartSuggestions_DatesCategoriesAndValues_SuggestsTrendsComparisonsAndShares", () => {

        expect(describeSuggestions([QUARTERS, category("Region", 4), measure("Revenue", 2)])).toEqual([
            "Date/Value Chart: Revenue by Quarter",
            "Date/Value Chart: Revenue by Quarter, split by Region, stacked",
            "Date/Value Chart: Revenue by Quarter, split by Region, as stacked, shaded lines",
            "Date/Value Chart: Revenue by Quarter, subdivided by Region",
            "Date/Value Chart: Share of Revenue by Region, as a pie per year",
            "Bar Chart: Revenue by Region",
            "Date/Value Chart: Revenue by Year",
            "Horizontal Bar Chart: Revenue by Region",
            "Pie Chart: Share of Revenue by Region"
        ]);
    });

    test("getChartSuggestions_DatesAndTwoCategories_SplitAndSubdividedByEach", () => {

        const suggestions = describeSuggestions(
            [QUARTERS, category("Category", 20), category("Top-Level Category", 5), measure("Order Lines", 2)]
        );

        // Twenty categories are too many series to split by, but not to subdivide by.
        expect(suggestions).toEqual([
            "Date/Value Chart: Order Lines by Quarter",
            "Date/Value Chart: Order Lines by Quarter, split by Top-Level Category, stacked",
            "Date/Value Chart: Order Lines by Quarter, split by Top-Level Category, as stacked, shaded lines",
            "Date/Value Chart: Order Lines by Quarter, subdivided by Top-Level Category",
            "Date/Value Chart: Share of Order Lines by Top-Level Category, as a pie per year",
            "Date/Value Chart: Order Lines by Quarter, subdivided by Category",
            "Bar Chart: Order Lines by Top-Level Category",
            "Date/Value Chart: Order Lines by Year",
            "Horizontal Bar Chart: Order Lines by Top-Level Category",
            "Horizontal Bar Chart: Order Lines by Category",
            "Bar Chart: Order Lines by Category",
            "Stacked Bar Chart: Order Lines by Category, split by Top-Level Category, stacked",
            "Pie Chart: Share of Order Lines by Top-Level Category"
        ]);
    });

    test("getChartSuggestions_ManyPeriods_DrawnAsLines", () => {

        const weeks = dates("Week", Period.Week, "2024-01-01", "2024-12-30");

        expect(describeSuggestions([weeks, measure("Revenue", 2)])[0])
            .toBe("Date/Value Chart: Revenue by Week, as lines");
    });

    test("getChartSuggestions_Percentages_NeitherStackedNorSliced", () => {

        expect(describeSuggestions([QUARTERS, category("Region", 4), measure("Margin", 2, { isPercentage: true })]))
            .toEqual([
                "Date/Value Chart: Margin by Quarter, as lines",
                "Date/Value Chart: Margin by Quarter, split by Region, as lines",
                "Bar Chart: Margin by Region",
                "Date/Value Chart: Margin by Year, as lines",
            "Horizontal Bar Chart: Margin by Region"
            ]);
    });

    test("getChartSuggestions_TwoCategories_DrawnAcrossTheLargerAndStackedByTheSmaller", () => {

        expect(describeSuggestions([category("Shape", 12), category("Colour", 3), measure("Weight", 2)]))
            .toEqual([
                "Bar Chart: Weight by Shape",
                "Horizontal Bar Chart: Weight by Shape",
                "Stacked Bar Chart: Weight by Shape, split by Colour, stacked",
                "Bar Chart: Weight by Colour",
                "Pie Chart: Share of Weight by Colour"
            ]);
    });

    test("getChartSuggestions_ManyDistinctNumbers_Histogram", () => {

        expect(describeSuggestions([measure("Weight", 40)])).toEqual(["Histogram: Distribution of Weight"]);
    });

    test("getChartSuggestions_ManyDistinctNonQuantities_NoHistogram", () => {

        expect(describeSuggestions([measure("Orders", 40, { isNonQuantity: true })])).toEqual([]);
    });

    test("getChartSuggestions_NearlyAllInOneBin_NoHistogram", () => {

        expect(describeSuggestions([measure("Qty Sold", 40, { histogramTopShare: 0.97 })]))
            .toEqual([]);
        expect(describeSuggestions([measure("Weight", 40, { histogramTopShare: 0.2 })]))
            .toEqual(["Histogram: Distribution of Weight"]);
    });

    test("getChartSuggestions_ManyRowsAPeriodOfSpreadValues_AveragesAsLines", () => {

        const suggestions = describeSuggestions([
            QUARTERS,
            measure("Order Lines", 2, { max: 1 }),
            measure("Qty Sold", 40, { valueCount: 1000, histogramTopShare: 0.97 }),
            measure("Revenue", 400, { valueCount: 1000, unit: "currency" })
        ]);

        // Order Lines, being noughts and ones, isn't averaged.
        expect(suggestions)
            .toContain("Date/Value Chart: Average Qty Sold and Revenue by Quarter, as lines");
        expect(suggestions).toContain("Histogram: Distribution of Revenue");
        expect(suggestions).not.toContain("Histogram: Distribution of Qty Sold");
    });

    test("getChartSuggestions_FewRowsAPeriod_NoAverages", () => {

        const suggestions =
            describeSuggestions([QUARTERS, measure("Revenue", 40, { valueCount: 20 })]);

        expect(suggestions.some(title => title.includes("Average"))).toBe(false);
    });

    test("getCreateOptions_ValuesTypicallyOver9999_ShownAbbreviated", () => {

        // Eleven quarters of 2.2 million and 22,000 a quarter, and averages of 2,200 and 22.
        const [trend] = Suggestions.getChartSuggestions(
            [
                QUARTERS,
                measure("Revenue", 400, { valueCount: 1000, unit: "currency", total: 2200000 }),
                measure("Qty Sold", 40, { valueCount: 1000, total: 22000 })
            ],
            { canCountRows: true }
        );
        const average = Suggestions
            .getChartSuggestions(
                [QUARTERS, measure("Revenue", 400, { valueCount: 1000, unit: "currency", total: 2200000 })],
                { canCountRows: true }
            )
            .find(candidate => candidate.title.startsWith("Average"));

        expect(Suggestions.getCreateOptions(trend, key => key, "__Count").visualisationOptions
            .initialChartGroupColumnAggregations).toEqual({
            "Revenue": { valueFormatFunction: [{ name: "currency-abbreviated-auto-dp" }] },
            "Qty Sold": {}
        });
        expect(Suggestions.getCreateOptions(average, key => key, "__Count").visualisationOptions
            .initialChartGroupColumnAggregations)
            .toEqual({ "Revenue": { aggregationType: Ren.AggregationTypeEnum.Average } });
    });

    test("getChartSuggestions_BarsOrPointsAcrossTheXAxis_Counted", () => {

        const pointCounts = Object.fromEntries(Suggestions
            .getChartSuggestions(
                [QUARTERS, measure("Revenue", 400), measure("Qty Sold", 40), category("Region", 4)],
                { canCountRows: true }
            )
            .map(suggestion => [suggestion.title, suggestion.xAxisPointCount]));

        // Ten quarters, with bars side by side for each value column or subdivision, but not for
        // each stacked split.
        expect(pointCounts["Revenue and Qty Sold by Quarter"]).toBe(20);
        expect(pointCounts["Revenue by Quarter, split by Region, stacked"]).toBe(10);
        expect(pointCounts["Revenue by Quarter, subdivided by Region"]).toBe(40);
        expect(pointCounts["Revenue and Qty Sold by Region"]).toBe(8);
        expect(pointCounts["Share of Revenue by Region"]).toBeNull();
        expect(pointCounts["Distribution of Revenue"]).toBeNull();
    });

    test("getCreateOptions_ManyRowsCountedInFewBars_CountShownAbbreviated", () => {

        const profiles = [Object.assign(category("Region", 4), { valueCount: 200000 })];
        const [bars] = Suggestions.getChartSuggestions(profiles, { canCountRows: true });

        expect(bars.chartTypeName).toBe("Bar Chart");
        expect(Suggestions.getCreateOptions(bars, key => key, "__Count").visualisationOptions
            .initialChartGroupColumnAggregations)
            .toEqual({ "__Count": { valueFormatFunction: [{ name: "number-abbreviated-auto-dp" }] } });
    });

    test("getCreateOptions_ValuesTypicallyUnder10000_FormatsLeftAsTheyAre", () => {

        const [trend] = Suggestions.getChartSuggestions(
            [QUARTERS, measure("Qty Sold", 40, { valueCount: 1000, total: 22000 })],
            { canCountRows: true }
        );

        expect(Suggestions.getCreateOptions(trend, key => key, "__Count").visualisationOptions
            .initialChartGroupColumnAggregations).toBeUndefined();
    });

    test("getCreateOptions_Averages_EachValueAveragedAndDrawnAsALine", () => {

        const suggestion = Suggestions
            .getChartSuggestions(
                [
                    QUARTERS,
                    measure("Qty Sold", 40, { valueCount: 1000, total: 2000 }),
                    measure("Revenue", 400, { valueCount: 1000, unit: "currency", total: 50000 })
                ],
                { canCountRows: true }
            )
            .find(candidate => candidate.title.startsWith("Average"));

        const options = Suggestions.getCreateOptions(suggestion, key => key, "__Count");
        const average = { aggregationType: Ren.AggregationTypeEnum.Average };

        expect(options.dateGroupCalcFunction).toBe("date-quarter-start");
        expect(options.visualisationOptions.initialChartGroupColumnAggregations)
            .toEqual({ "Qty Sold": average, "Revenue": average });
        expect(options.visualisationOptions.series).toEqual([
            { chartType: Ren.SeriesChartTypeEnum.Line, valueAxis: "leftAxis" },
            { chartType: Ren.SeriesChartTypeEnum.Line, valueAxis: "rightAxis" }
        ]);
    });

    test("profileColumn_FewNumbersFarAboveTheRest_NearlyAllInTheHistogramsFirstBin", () => {

        // Ninety-five small quantities and five large ones.
        const values = Array.from({ length: 100 }, (_, i) => i < 95 ? 1 + i % 5 : 150 + i);
        const column = { key: "Qty", heading: "Qty", kind: "measure" };

        expect(Suggestions.profileColumn(column, values.length, i => values[i]).histogramTopShare)
            .toBeGreaterThan(0.5);

        const spread = Array.from({ length: 100 }, (_, i) => i);

        expect(Suggestions.profileColumn(column, spread.length, i => spread[i]).histogramTopShare)
            .toBeLessThan(0.2);
    });

    test("getChartSuggestions_TooManyCategoriesOrOnlyOne_NotDrawnAcross", () => {

        expect(describeSuggestions([category("Product", 500), category("Country", 1), measure("Weight", 2)]))
            .toEqual([]);
    });

    test("getChartSuggestions_OneColumnOfManyRepeatedWords_BarChartAndWordCloud", () => {

        const words = Object.assign(category("Product", 300), { valueCount: 5000, isText: true });

        expect(describeSuggestions([words])).toEqual([
            "Horizontal Bar Chart: Rows by Product",
            "Bar Chart: Rows by Product",
            "Pie Chart: Share of Rows by Product",
            "Pie Chart with Hole: Share of Rows by Product",
            "Word Cloud: Rows by Product"
        ]);
    });

    test("getChartSuggestions_ValuesNearlyAllDifferent_NoBarChart", () => {

        const ids = Object.assign(category("Order Ref", 900), { valueCount: 1000, isText: true });

        expect(describeSuggestions([ids])).toEqual(["Word Cloud: Rows by Order Ref"]);
    });

    test("getChartSuggestions_NotWordsOrNotAlone_NoWordCloud", () => {

        const words = Object.assign(category("Colour", 3), { isText: true });
        const isWordCloud = title => title.startsWith("Word Cloud");

        expect(describeSuggestions([category("Colour", 3)]).some(isWordCloud)).toBe(false);
        expect(describeSuggestions([words, category("Size", 4)]).some(isWordCloud)).toBe(false);
        expect(describeSuggestions([words]).some(isWordCloud)).toBe(true);
    });

    test("getChartSuggestions_OneValueAlmostEverywhere_NoPie", () => {

        expect(describeSuggestions([category("Colour", 3, 0.99), measure("Weight", 2)]))
            .toEqual(["Bar Chart: Weight by Colour", "Horizontal Bar Chart: Weight by Colour"]);
    });

    test("getChartSuggestions_NoValues_CountsRowsWhereItCan", () => {

        expect(describeSuggestions([category("Colour", 3)])).toEqual([
            "Bar Chart: Rows by Colour",
            "Horizontal Bar Chart: Rows by Colour",
            "Pie Chart: Share of Rows by Colour",
            "Pie Chart with Hole: Share of Rows by Colour"
        ]);

        expect(describeSuggestions([category("Colour", 3)], { canCountRows: false })).toEqual([]);
    });

    test("getChartSuggestions_NoValuesOverManyPeriods_RowsSplitAsLines", () => {

        const days = dates("Day", Period.Day, "2024-01-01", "2024-12-30", 365);
        const options = { canCountRows: true, existingDateGroupCalcFunction: "date-day-start" };

        expect(describeSuggestions([days, category("Job", 3)], options))
            .toContain("Date/Value Chart: Rows by Day, split by Job, as lines");
    });

    test("getValueAxes_DifferentUnits_OthersOnTheRight", () => {

        const measures = [
            measure("Order Lines", 50, { total: 8000 }),
            measure("Qty Sold", 50, { total: 20000 }),
            measure("Revenue", 50, { unit: "currency", total: 400000 })
        ];

        expect(Suggestions.getValueAxes(measures)).toEqual(["leftAxis", "leftAxis", "rightAxis"]);
    });

    test("getValueAxes_SameUnitButTenTimesTheSize_OnTheRight", () => {

        const measures = [measure("Orders", 50, { total: 900 }), measure("Units", 50, { total: 9000 })];

        expect(Suggestions.getValueAxes(measures)).toEqual(["leftAxis", "rightAxis"]);
    });

    test("getValueAxes_MiddleSizeNearerTheSmallest_OnTheRightWithIt", () => {

        // Under ten times smaller than Rows, but nearer Index's size than Rows'.
        const measures = [
            measure("Rows", 50, { total: 349000 }),
            measure("Data", 50, { total: 40400 }),
            measure("Index", 50, { total: 18500 })
        ];

        expect(Suggestions.getValueAxes(measures)).toEqual(["leftAxis", "rightAxis", "rightAxis"]);
    });

    test("getValueAxes_MiddleSizeNearerTheLargest_OnTheLeftWithIt", () => {

        const measures = [
            measure("Rows", 50, { total: 349000 }),
            measure("Data", 50, { total: 150000 }),
            measure("Index", 50, { total: 18500 })
        ];

        expect(Suggestions.getValueAxes(measures)).toEqual(["leftAxis", "leftAxis", "rightAxis"]);
    });

    test("getValueAxes_SmallestFirst_LargerOnesOnTheRight", () => {

        const measures = [
            measure("Index", 50, { total: 18500 }),
            measure("Rows", 50, { total: 349000 }),
            measure("Data", 50, { total: 40400 })
        ];

        expect(Suggestions.getValueAxes(measures)).toEqual(["leftAxis", "rightAxis", "leftAxis"]);
    });

    test("getValueAxes_SameUnitAndSimilarSizes_AllOnTheLeft", () => {

        const measures = [measure("Orders", 50, { total: 1000 }), measure("Units", 50, { total: 9000 })];

        expect(Suggestions.getValueAxes(measures)).toBeNull();
        expect(Suggestions.getValueAxes([measures[0]])).toBeNull();
    });

    test("getValueAxes_PercentageFirst_OnTheRightAsTheChartDrawsItByDefault", () => {

        const measures = [measure("Margin", 50, { isPercentage: true }), measure("Units", 50)];

        expect(Suggestions.getValueAxes(measures)).toEqual(["rightAxis", "leftAxis"]);
    });

    test("getCreateOptions_ValuesInDifferentUnits_SeriesOnTheirAxes", () => {

        const profiles = [
            QUARTERS,
            category("Region", 4),
            measure("Order Lines", 50, { total: 8000 }),
            measure("Revenue", 50, { unit: "currency", total: 400000 })
        ];

        const suggestions = Suggestions.getChartSuggestions(profiles, { canCountRows: true });
        const getSeries = (title) => Suggestions.getCreateOptions(
            suggestions.find(suggestion => suggestion.title === title),
            key => key,
            "__Count"
        ).visualisationOptions.series;

        const axes = [{ valueAxis: "leftAxis" }, { valueAxis: "rightAxis" }];

        expect(getSeries("Order Lines and Revenue by Quarter")).toEqual(axes);
        expect(getSeries("Order Lines and Revenue by Region")).toEqual(axes);

        // A split chart draws one value.
        expect(getSeries("Order Lines by Quarter, split by Region, stacked")).toBeUndefined();
    });

    test("getCreateOptions_LinesInDifferentUnits_LinesOnTheirAxes", () => {

        const weeks = dates("Week", Period.Week, "2024-01-01", "2024-12-30");

        const [line] = Suggestions.getChartSuggestions(
            [weeks, measure("Units", 50, { total: 100 }), measure("Revenue", 50, { unit: "currency" })],
            { canCountRows: true }
        );

        expect(Suggestions.getCreateOptions(line, key => key, "__Count").visualisationOptions.series)
            .toEqual([
                { chartType: Ren.SeriesChartTypeEnum.Line, valueAxis: "leftAxis" },
                { chartType: Ren.SeriesChartTypeEnum.Line, valueAxis: "rightAxis" }
            ]);
    });

    test("getCreateOptions_StackedOverTime_SplitAndStackedAtThePeriod", () => {

        const suggestion = Suggestions.getChartSuggestions(
            [QUARTERS, category("Region", 4), measure("Revenue", 2)],
            { canCountRows: true }
        )[1];

        const options = Suggestions.getCreateOptions(suggestion, key => key.toUpperCase(), "__Count");

        expect(options.dateGroupCalcFunction).toBe("date-quarter-start");
        expect(options.visualisationOptions).toEqual({
            selectedColumns: ["QUARTER", "REGION", "REVENUE"],
            initialChartSplitColumn: "REGION",
            barLayout: Ren.BarLayoutEnum.Stacked
        });
    });

    test("getCreateOptions_SubdividedOverTime_SubdividedNotSelected", () => {

        const suggestion = Suggestions.getChartSuggestions(
            [QUARTERS, category("Region", 4), measure("Revenue", 2)],
            { canCountRows: true }
        )[3];

        const options = Suggestions.getCreateOptions(suggestion, key => key.toUpperCase(), "__Count");

        expect(options.dateGroupCalcFunction).toBe("date-quarter-start");
        expect(options.visualisationOptions).toEqual({
            selectedColumns: ["QUARTER", "REVENUE"],
            initialChartSplitColumn: null,
            subdivideColumn: "REGION"
        });
    });

    test("getCreateOptions_SubdividedByATrueOrFalseColumn_SubdivisionsNamed", () => {

        const suggestion = Suggestions.getChartSuggestions(
            [QUARTERS, category("IsUrgent", 2), measure("Revenue", 2)],
            { canCountRows: true }
        )[3];

        const options = Suggestions.getCreateOptions(suggestion, key => key, "__Count");

        expect(options.visualisationOptions.subdivideColumn).toBe("IsUrgent");
        expect(options.visualisationOptions.subdivisionNameFormatFunction)
            .toEqual(Ren.DateValueChart_SeriesSubdivisions.getInitialNameFormatFunction("IsUrgent"));
    });

    test("getCreateOptions_SplitOverTimeAsLines_LinesStackedAndShaded", () => {

        const suggestion = Suggestions.getChartSuggestions(
            [QUARTERS, category("Region", 4), measure("Revenue", 2)],
            { canCountRows: true }
        )[2];

        const options = Suggestions.getCreateOptions(suggestion, key => key, "__Count");

        expect(options.dateGroupCalcFunction).toBe("date-quarter-start");
        expect(options.visualisationOptions).toEqual({
            selectedColumns: ["Quarter", "Region", "Revenue"],
            initialChartSplitColumn: "Region",
            lineLayout: Ren.LineLayoutEnum.Stacked,
            shadeLines: true,
            splitSeriesDefaults: { chartType: Ren.SeriesChartTypeEnum.Line }
        });
    });

    test("getChartSuggestions_FewNegativeValues_StackedAndSliced", () => {

        const isShared = title => title.includes("stacked") || title.startsWith("Pie Chart");

        // Refunds among sales.
        const sales = measure("Revenue", 50, { min: -40, hasNegatives: true, total: 10000, negativeTotal: 300 });
        const profits = measure("Profit", 50, { min: -40, hasNegatives: true, total: 10000, negativeTotal: 3000 });

        expect(describeSuggestions([QUARTERS, category("Region", 4), sales])).toContain(
            "Date/Value Chart: Revenue by Quarter, split by Region, as stacked, shaded lines"
        );
        expect(describeSuggestions([QUARTERS, category("Region", 4), profits]).some(isShared)).toBe(false);
    });

    test("getCreateOptions_PiesPerYear_HoledWithValuesBelowNamesTwoYearsAtATime", () => {

        const suggestion = Suggestions.getChartSuggestions(
            [QUARTERS, category("Region", 4), measure("Revenue", 2)],
            { canCountRows: true }
        )[4];

        const options = Suggestions.getCreateOptions(suggestion, key => key, "__Count");

        expect(options.dateGroupCalcFunction).toBe("date-year-start");
        expect(options.visualisationOptions).toEqual({
            selectedColumns: ["Quarter", "Region", "Revenue"],
            initialChartSplitColumn: "Region",
            pieHoleRadius: 0.4,
            pieTotalFormatFunction: [{ name: "number-abbreviated-auto-dp" }],
            pieLabelValues: true,
            pieValuePosition: "below",
            multiChartPeriod: "year",
            multiChartMaxCount: 2,
            multiChartSlider: true,
            splitSeriesDefaults: { chartType: Ren.SeriesChartTypeEnum.Pie }
        });
    });

    test("getChartSuggestions_UnderTwoYearsOrRowsCounted_NoPiesPerYear", () => {

        const isPiesPerYear = title => title.endsWith("a pie per year");
        const months = dates("Month", Period.Month, "2025-01-01", "2025-10-01");

        expect(describeSuggestions([QUARTERS, category("Region", 4)]).some(isPiesPerYear))
            .toBe(false);
        expect(describeSuggestions([months, category("Region", 4), measure("Revenue", 2)])
            .some(isPiesPerYear)).toBe(false);
    });

    test("getChartSuggestions_RowsCountedOverTime_NoStackedLines", () => {

        expect(describeSuggestions([QUARTERS, category("Region", 4)])
            .some(title => title.endsWith("as stacked, shaded lines"))).toBe(false);
    });

    test("getCreateOptions_LinesOrPies_SeriesDrawnSo", () => {

        const weeks = dates("Week", Period.Week, "2024-01-01", "2024-12-30");

        const [line] = Suggestions.getChartSuggestions([weeks, measure("Revenue", 2)], { canCountRows: true });

        expect(Suggestions.getCreateOptions(line, key => key, "__Count").visualisationOptions.series)
            .toEqual([{ chartType: Ren.SeriesChartTypeEnum.Line }]);

        const pie = Suggestions.getChartSuggestions([category("Colour", 3)], { canCountRows: true })[2];
        const pieOptions = Suggestions.getCreateOptions(pie, key => key, "__Count");

        expect(pieOptions.visualisationOptions.selectedColumns).toEqual(["Colour", "__Count"]);
        expect(pieOptions.visualisationOptions.splitSeriesDefaults)
            .toEqual({ chartType: Ren.SeriesChartTypeEnum.Pie });
        expect(pieOptions.xColumn).toBeNull();
        expect(pieOptions.dateGroupCalcFunction).toBeNull();
    });

    test("getChartSuggestions_OneCategoryAndOneValue_BarsAndPiesWithAndWithoutAHole", () => {

        expect(describeSuggestions([category("Shape", 20), measure("Weight", 2)])).toEqual([
            "Horizontal Bar Chart: Weight by Shape",
            "Bar Chart: Weight by Shape",
            "Pie Chart: Share of Weight by Shape",
            "Pie Chart with Hole: Share of Weight by Shape"
        ]);
    });

    test("getCreateOptions_PieOfManyValues_LargestSixSlicedAndTheRestGathered", () => {

        const [, , pie, holedPie] = Suggestions.getChartSuggestions(
            [category("Shape", 20), measure("Weight", 2, { unit: "currency" })],
            { canCountRows: true }
        );

        const pieOptions = Suggestions.getCreateOptions(pie, key => key).visualisationOptions;
        const holedPieOptions = Suggestions.getCreateOptions(holedPie, key => key).visualisationOptions;

        expect(pieOptions.legendSeriesLimit).toBe(6);
        expect(pieOptions.pieHoleRadius).toBeUndefined();
        expect(holedPieOptions.legendSeriesLimit).toBe(6);
        expect(holedPieOptions.pieHoleRadius).toBe(0.4);
        expect(holedPieOptions.pieTotalFormatFunction).toEqual([{ name: "currency-abbreviated-auto-dp" }]);
    });

    test("getCreateOptions_PieOfFewValues_EverySliceDrawn", () => {

        const holedPie = Suggestions.getChartSuggestions([category("Colour", 3)], { canCountRows: true })[3];
        const options = Suggestions.getCreateOptions(holedPie, key => key, "__Count").visualisationOptions;

        expect(options.legendSeriesLimit).toBeUndefined();
        expect(options.pieTotalFormatFunction).toEqual([{ name: "number-abbreviated-auto-dp" }]);
    });

    test("getChartSuggestions_CategoryAmongOthersOrOverDates_NoPieWithAHole", () => {

        const isHoled = title => title.startsWith("Pie Chart with Hole");

        expect(describeSuggestions([category("Shape", 12), category("Colour", 3), measure("Weight", 2)])
            .some(isHoled)).toBe(false);
        expect(describeSuggestions([QUARTERS, category("Region", 4), measure("Revenue", 2)]).some(isHoled))
            .toBe(false);
    });

    test("profileColumn_Dates_GranularityAndRange", () => {

        const values = ["2024-04-01", "2024-07-01", null, "2024-07-01", "2024-10-01"];

        const profile = Suggestions.profileColumn(
            { key: "Quarter", heading: "Quarter", kind: "date" },
            values.length,
            i => values[i]
        );

        expect(profile.datePeriod).toBe(Period.Quarter);
        expect(profile.distinctCount).toBe(3);
        expect(profile.valueCount).toBe(4);
        expect(new Date(profile.minTime).getMonth()).toBe(3);
        expect(new Date(profile.maxTime).getMonth()).toBe(9);
    });

    test("profileColumn_Numbers_RangeDistinctValuesAndCommonestShare", () => {

        const values = [3, "1,200", -2, 3, ""];

        const profile = Suggestions.profileColumn(
            { key: "Weight", heading: "Weight", kind: "measure" },
            values.length,
            i => values[i]
        );

        expect([profile.min, profile.max, profile.hasNegatives]).toEqual([-2, 1200, true]);
        expect(profile.total).toBe(1208);
        expect(profile.negativeTotal).toBe(2);
        expect([profile.distinctCount, profile.valueCount]).toEqual([3, 4]);
        expect(profile.topShare).toBe(0.5);
    });

    test("profileColumn_CategoriesWithFewRows_VisibleCategoryCountLeavesThemOut", () => {

        // 60 rows of A, 6 of B, and 5 each of C and D.
        const values = Array(60).fill("A").concat(Array(6).fill("B"), Array(5).fill("C"),
            Array(5).fill("D"));

        const profile = Suggestions.profileColumn(
            { key: "Name", heading: "Name", kind: "category" },
            values.length,
            i => values[i]
        );

        expect(profile.visibleCategoryCount).toBe(2);
    });

    test("getChartSuggestions_CategoriesWithFewRows_BarsLimitedToTheRest", () => {

        const name = Object.assign(category("Name", 8), { visibleCategoryCount: 3 });

        const suggestions = Suggestions.getChartSuggestions([name, measure("Orders", 40)]);
        const bar = suggestions.find(suggestion => suggestion.chartTypeName === "Bar Chart");
        const horizontal = suggestions
            .find(suggestion => suggestion.chartTypeName === "Horizontal Bar Chart");

        expect(bar.title).toBe("Orders by Name, top 3");
        expect(bar.chartSettings).toEqual({ categoryLimit: 3 });
        expect(horizontal.chartSettings.categoryLimit).toBe(3);
        expect(bar.xAxisPointCount).toBe(4);
    });

    test("getChartSuggestions_LimitGatheringOneCategory_NoLimit", () => {

        const name = Object.assign(category("Name", 4), { visibleCategoryCount: 3 });

        const bar = Suggestions.getChartSuggestions([name, measure("Orders", 40)])
            .find(suggestion => suggestion.chartTypeName === "Bar Chart");

        expect(bar.title).toBe("Orders by Name");
        expect(bar.chartSettings).toBeNull();
    });
});
