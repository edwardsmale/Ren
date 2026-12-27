describe("Ren.DateValueChart_ValueLabelFrequency", () => {

    const Frequency = Ren.DateValueChart_ValueLabelFrequency;
    const Period = Ren.DatePeriodEnum;

    const buildProps = (valueLabelFrequency, binPeriod = Period.Month) => ({
        valueLabelFrequency,
        binPeriod,
        dateHeading: "Date",
        series: [],
        seriesCount: 0
    });

    // Months are counted from 0, so 12 is the next year's January.
    const buildMonthRows = (firstMonth, count) => {

        const rows = [];

        for (let i = 0; i < count; i++) {
            rows.push({ Date: new Date(2025, firstMonth + i, 1) });
        }

        return rows;
    };

    const getLabelledIndexes = (props, rows) => {

        Frequency.chooseLabelledDates(props, rows);

        const indexes = [];

        for (let i = 0; i < rows.length; i++) {
            if (Frequency.isLabelled(props, rows[i].Date)) indexes.push(i);
        }

        return indexes;
    };

    const getOfferedValues = (props) =>
        Frequency.OPTIONS.filter(option => Frequency.isOffered(props, option)).map(o => o.value);

    test("isLabelled_NotSet_EveryPoint", () => {

        expect(getLabelledIndexes(buildProps("all"), buildMonthRows(0, 4))).toEqual([0, 1, 2, 3]);
    });

    test("isLabelled_Quarter_FirstMonthOfEach", () => {

        expect(getLabelledIndexes(buildProps("quarter"), buildMonthRows(0, 8)))
            .toEqual([0, 3, 6]);
    });

    test("isLabelled_StartsPartWayThroughAPeriod_FirstPointDrawnLabelled", () => {

        expect(getLabelledIndexes(buildProps("quarter"), buildMonthRows(1, 6)))
            .toEqual([0, 2, 5]);
    });

    test("isLabelled_Year_FirstMonthOfEach", () => {

        expect(getLabelledIndexes(buildProps("year"), buildMonthRows(10, 6))).toEqual([0, 2]);
    });

    test("isLabelled_RowsOutOfOrder_EarliestOfEachPeriod", () => {

        const rows = buildMonthRows(0, 3).reverse();

        expect(getLabelledIndexes(buildProps("quarter"), rows)).toEqual([2]);
    });

    test("isLabelled_DaysByMonth_FirstDayWithAPoint", () => {

        const rows = [
            { Date: new Date(2025, 5, 29) },
            { Date: new Date(2025, 5, 30) },
            { Date: new Date(2025, 6, 2) },
            { Date: new Date(2025, 6, 3) }
        ];

        expect(getLabelledIndexes(buildProps("month", Period.Day), rows)).toEqual([0, 2]);
    });

    test("chooseLabelledDates_SetBackToEveryPoint_EveryPoint", () => {

        const props = buildProps("quarter");
        const rows = buildMonthRows(0, 3);

        getLabelledIndexes(props, rows);
        props.valueLabelFrequency = "all";

        expect(getLabelledIndexes(props, rows)).toEqual([0, 1, 2]);
    });

    test("getFrequency_NoLongerThanThePoints_EveryPoint", () => {

        expect(Frequency.getFrequency(buildProps("month", Period.Month))).toBe("all");
        expect(Frequency.getFrequency(buildProps("month", Period.Quarter))).toBe("all");
        expect(Frequency.getFrequency(buildProps("month", Period.Week))).toBe("month");
    });

    test("getFrequency_UnknownOrNoDates_EveryPoint", () => {

        const allTimeProps = Object.assign(buildProps("year"), { isAllTime: true });

        expect(Frequency.getFrequency(buildProps("fortnight"))).toBe("all");
        expect(Frequency.getFrequency(allTimeProps)).toBe("all");
    });

    test("isOffered_LongerPeriodsOnly", () => {

        expect(getOfferedValues(buildProps("all", Period.Week)))
            .toEqual(["all", "month", "quarter", "year"]);
    });

    test("hasChoice_Years_None", () => {

        expect(Frequency.hasChoice(buildProps("all", Period.Year))).toBe(false);
        expect(Frequency.hasChoice(buildProps("all", Period.Quarter))).toBe(true);
    });
});
