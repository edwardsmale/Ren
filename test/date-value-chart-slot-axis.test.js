describe("Ren.DateValueChart_SlotAxis", () => {

    const SlotAxis = Ren.DateValueChart_SlotAxis;
    const GroupingEntries = Ren.DateValueChart_GroupingEntries;
    const Applyer = Ren.DateValueChart_GroupingApplyer;

    const HEADINGS = ["Date", "Shape", "Size", "Weight", "Colour"];

    const columnResolver = {
        getColumnIndex: (heading) => {

            const index = HEADINGS.indexOf(heading);

            return index === -1 ? null : index;
        },
        getColumnIdOrHeading: (index) => HEADINGS[index] ?? null,
        getColumnHeading: (index) => HEADINGS[index] ?? null
    };

    const createRows = () => [
        { Date: "2024-01-05", Shape: "Circle", Size: 3, Weight: 10, Colour: "Red" },
        { Date: "2024-02-05", Shape: "Square", Size: 12, Weight: 40, Colour: "Blue" },
        { Date: "2024-03-05", Shape: "Circle", Size: 7, Weight: 15, Colour: "Blue" },
        { Date: "2024-04-05", Shape: "Triangle", Size: 18, Weight: 5, Colour: "Red" },
        { Date: "2024-05-05", Shape: null, Size: null, Weight: 1, Colour: "Red" }
    ];

    const datedSettings = () => ({
        groupings: {
            entries: [{
                groupByColumnIndexes: [0],
                groupByColumns: ["Date"],
                groupByCalcFunctions: [{ name: "date-month-start" }],
                columns: {}
            }]
        }
    });

    const apply = (visualisation, settings, rows, valueHeadings = ["Weight"]) => {

        const slotAxis = SlotAxis.getSlotAxisSettings(visualisation, columnResolver);
        const entry = Applyer.initGroupingEntry(
            settings,
            GroupingEntries.NO_DATE_HEADING,
            valueHeadings,
            columnResolver,
            null,
            null,
            slotAxis
        );

        const result = Applyer.applyGroupingWithinPointLimit(rows, entry);

        return { entry, result };
    };

    const slotOf = (row) => SlotAxis.getSlotIndex(row[GroupingEntries.NO_DATE_HEADING]);

    test("getSlotIndex_SlotDate_RoundTrips", () => {

        for (const index of [0, 1, 30, 400]) {

            expect(SlotAxis.getSlotIndex(SlotAxis.getSlotDate(index))).toBe(index);
        }
    });

    test("getNiceBinWidth_Spans_RoundWidths", () => {

        expect(SlotAxis.getNiceBinWidth(0, 100)).toBe(10);
        expect(SlotAxis.getNiceBinWidth(0, 1)).toBe(0.1);
        expect(SlotAxis.getNiceBinWidth(0, 25, 10)).toBe(2.5);
        expect(SlotAxis.getNiceBinWidth(5, 5)).toBe(1);
    });

    test("getBinWidthChoices_RoundWidthsFromManyBinsToOne", () => {

        // From about 5,000 bins across the data, drawn 200 at a time, to one or two.
        expect(SlotAxis.getBinWidthChoices(70, 190).slice(0, 4)).toEqual([0.025, 0.05, 0.1, 0.2]);
        expect(SlotAxis.getBinWidthChoices(70, 190).slice(-4)).toEqual([25, 50, 100, 200]);
        expect(SlotAxis.getBinWidthChoices(0, 1)[0]).toBe(0.0002);
        expect(SlotAxis.getBinWidthChoices(5, 5)).toEqual([1]);
    });

    // A thousand whole numbers from 0 to 20, and three far off at 210.
    const crowdedNumbers = () => [...Array.from({ length: 1000 }, (_, i) => i % 21), 210, 210, 210];

    test("getDefaultBinWidth_EvenlySpread_AboutTwelveBinsAcross", () => {

        const numbers = Array.from({ length: 101 }, (_, i) => i);

        expect(SlotAxis.getDefaultBinWidth(numbers, 0, 100)).toBe(10);
    });

    test("getDefaultBinWidth_MostCrowdedTogetherAndAFewFarOff_NarrowerButNoMoreThan48BinsAcross", () => {

        // 2 would fit the crowd, but cut the whole span into over a hundred bins.
        expect(SlotAxis.getDefaultBinWidth(crowdedNumbers(), 0, 210)).toBe(5);
    });

    test("getDefaultBinWidth_FewValues_NoneTakenAsFarOff", () => {

        expect(SlotAxis.getDefaultBinWidth([0, 10, 20, 30, 100], 0, 100)).toBe(10);
    });

    test("getDefaultBinWidth_FractionsCrowdedTogether_NarrowerThanOne", () => {

        const numbers = [...Array.from({ length: 100 }, (_, i) => i / 100), 50];

        expect(SlotAxis.getDefaultBinWidth(numbers, 0, 50)).toBe(2);
    });

    test("getDefaultBinWidth_WholeNumbersCrowdedTogether_NoNarrowerThanOne", () => {

        const numbers = [...Array.from({ length: 1000 }, (_, i) => i % 3), 20];

        // 0.2 would fit the crowd, and 0.5 the 48 bins across.
        expect(SlotAxis.getDefaultBinWidth(numbers, 0, 20)).toBe(1);
    });

    test("buildNumberSlots_NoWidthGiven_DefaultWidth", () => {

        const slots = SlotAxis.buildNumberSlots(crowdedNumbers().map(X => ({ X })), "X", null);

        expect(slots.binWidth).toBe(5);
        expect(slots.labels.length).toBe(43);
    });

    test("buildNumberSlots_RecordsLeastAndGreatestValues", () => {

        expect(SlotAxis.buildNumberSlots(createRows(), "Size", 5).valueExtent).toEqual([3, 18]);
    });

    test("getSlotAxisSettings_DateType_IsNull", () => {

        expect(SlotAxis.getSlotAxisSettings({ xAxisType: "Date", xColumn: "Shape" }, columnResolver))
            .toBeNull();
        expect(SlotAxis.getSlotAxisSettings({ xColumn: "Shape" }, columnResolver)).toBeNull();
    });

    test("getSlotAxisSettings_UnknownColumn_IsNull", () => {

        expect(SlotAxis.getSlotAxisSettings(
            { xAxisType: "Category", xColumn: "Missing" },
            columnResolver
        )).toBeNull();
    });

    test("buildCategorySlots_ByValue_GreatestFirstBlankLabelled", () => {

        const slots = SlotAxis.buildCategorySlots(
            createRows(),
            "Shape",
            "Value",
            rows => rows.reduce((total, row) => total + row.Weight, 0)
        );

        expect(slots.labels).toEqual([
            "Square",
            "Circle",
            "Triangle",
            Ren.ValueDisplayLabel("")
        ]);
        expect(slots.getSlotIndex({ Shape: "Circle" })).toBe(1);
        expect(slots.getSlotIndex({ Shape: undefined })).toBe(3);
    });

    test("buildCategorySlots_ByName_Alphabetical", () => {

        const slots = SlotAxis.buildCategorySlots(
            createRows().filter(row => row.Shape),
            "Shape",
            "Name",
            null
        );

        expect(slots.labels).toEqual(["Circle", "Square", "Triangle"]);
    });

    test("buildCategorySlots_TooManyCategories_LeastGatheredIntoOther", () => {

        const rows = [];

        for (let i = 0; i < SlotAxis.MAX_CATEGORIES + 5; i++) {

            rows.push({ Label: "Item " + i, Amount: i });
        }

        const slots = SlotAxis.buildCategorySlots(
            rows,
            "Label",
            "Value",
            categoryRows => categoryRows[0].Amount
        );

        expect(slots.labels).toHaveLength(SlotAxis.MAX_CATEGORIES);
        expect(slots.labels[0]).toBe("Item " + (SlotAxis.MAX_CATEGORIES + 4));
        expect(slots.labels[slots.labels.length - 1]).toBe(SlotAxis.OTHER_LABEL);
        expect(slots.getSlotIndex({ Label: "Item 0" })).toBe(slots.otherIndex);
    });

    const buildTenCategories = (options) => {

        const rows = [];

        for (let i = 0; i < 10; i++) {

            rows.push({ Label: "Item " + i, Amount: i });
        }

        return SlotAxis.buildCategorySlots(
            rows,
            "Label",
            "Value",
            categoryRows => categoryRows[0].Amount,
            null,
            options
        );
    };

    test("buildCategorySlots_Limit_TopKeptRestGatheredIntoOther", () => {

        const slots = buildTenCategories({ limit: 3 });

        expect(slots.labels).toEqual(["Item 9", "Item 8", "Item 7", SlotAxis.OTHER_LABEL]);
        expect(slots.otherIndex).toBe(3);
        expect(slots.categoryCount).toBe(10);
        expect(slots.getSlotIndex({ Label: "Item 0" })).toBe(3);
    });

    test("buildCategorySlots_LimitAboveCount_NothingGathered", () => {

        const slots = buildTenCategories({ limit: 20 });

        expect(slots.labels).toHaveLength(10);
        expect(slots.otherIndex).toBeNull();
    });

    test("buildCategorySlots_OtherNotShown_GatheredRowsInNoSlot", () => {

        const slots = buildTenCategories({ limit: 3, isOtherShown: false });

        expect(slots.labels).toEqual(["Item 9", "Item 8", "Item 7"]);
        expect(slots.otherIndex).toBeNull();
        expect(slots.getSlotIndex({ Label: "Item 0" })).toBeNull();
        expect(slots.getSlotIndex({ Label: "Item 8" })).toBe(1);
    });

    test("buildNumberSlots_GivenWidth_EveryBinBetweenLeastAndGreatest", () => {

        const slots = SlotAxis.buildNumberSlots(createRows(), "Size", 5);

        expect(slots.labels).toEqual(["0–5", "5–10", "10–15", "15–20"]);
        expect(slots.getSlotIndex({ Size: 3 })).toBe(0);
        expect(slots.getSlotIndex({ Size: 10 })).toBe(2);
        expect(slots.getSlotIndex({ Size: 18 })).toBe(3);
        expect(slots.getSlotIndex({ Size: "" })).toBeNull();
    });

    test("buildNumberSlots_TooNarrowWidth_Widened", () => {

        const slots = SlotAxis.buildNumberSlots([{ X: 0 }, { X: 1000 }], "X", 0.01);

        expect(slots.labels.length).toBeLessThanOrEqual(SlotAxis.MAX_BINS);
        expect(slots.binWidth).toBeGreaterThan(0.01);
    });

    test("buildNumberSlots_MoreBinsThanAreDrawn_DrawsTheFirstOrThoseMidRange", () => {

        const rows = [{ X: 0 }, { X: 5 }, { X: 999 }];
        const slots = SlotAxis.buildNumberSlots(rows, "X", 1);

        expect(slots.binWidth).toBe(1);
        expect(slots.labels.length).toBe(SlotAxis.MAX_BINS);
        expect(slots.shownExtent).toEqual([0, 200]);
        expect(slots.fullExtent).toEqual([0, 1000]);
        expect(rows.map(slots.getSlotIndex)).toEqual([0, 5, null]);

        // A range wider than is drawn shows its middle.
        expect(SlotAxis.buildNumberSlots(rows, "X", 1, { from: 0, to: 1000 }).shownExtent)
            .toEqual([400, 600]);

        // And at the end of the data, the last.
        expect(SlotAxis.buildNumberSlots(rows, "X", 1, { from: 900, to: 1000 }).shownExtent)
            .toEqual([900, 1000]);
    });

    test("applyGroupingWithinPointLimit_Category_RowPerCategoryInValueOrder", () => {

        const { entry, result } = apply(
            { xAxisType: "Category", xColumn: "Shape" },
            datedSettings(),
            createRows()
        );

        expect(entry.isAllTime).toBe(false);
        expect(entry.hasDateColumn).toBe(false);
        expect(Applyer.hasNoDates(entry)).toBe(true);
        expect(entry.slotLabels).toEqual(["Square", "Circle", "Triangle", Ren.ValueDisplayLabel("")]);
        expect(result.map(slotOf)).toEqual([0, 1, 2, 3]);
        expect(result.map(row => row.Weight)).toEqual([40, 25, 5, 1]);
    });

    test("applyGroupingWithinPointLimit_Number_RowPerNonEmptyBin", () => {

        const { entry, result } = apply(
            { xAxisType: "Number", xColumn: "Size", xBinWidth: 5 },
            datedSettings(),
            createRows()
        );

        expect(entry.slotLabels).toEqual(["0–5", "5–10", "10–15", "15–20"]);
        expect(entry.slotBinWidth).toBe(5);
        expect(result.map(slotOf)).toEqual([0, 1, 2, 3]);
        expect(result.map(row => row.Weight)).toEqual([10, 15, 40, 5]);
    });

    test("applyGroupingWithinPointLimit_CategoryWithSplit_SeriesPerSplitValue", () => {

        const settings = {
            groupings: {
                entries: [
                    { groupByColumnIndexes: [4], groupByColumns: ["Colour"], columns: {} },
                    { groupByColumnIndexes: [] }
                ]
            }
        };

        const { entry, result } = apply(
            { xAxisType: "Category", xColumn: "Shape", categoryOrder: "Name" },
            settings,
            createRows().filter(row => row.Shape)
        );

        expect(entry.slotLabels).toEqual(["Circle", "Square", "Triangle"]);
        expect(entry.seriesColumns.map(column => column.heading).sort()).toEqual(["Blue", "Red"]);
        expect(result[0].Red).toBe(10);
        expect(result[0].Blue).toBe(15);
        expect(result[1].Blue).toBe(40);
    });

    test("getChartTickFormat_SlotAxis_LabelsSlot", () => {

        const props = { slotAxis: { labels: ["Alpha", "Beta"] }, isAllTime: true };
        const format = Ren.DateValueChart_DateTickFormat.getAxisTickFormat(props);

        expect(format(Ren.DateUtils.parseDateTimeUniversal(SlotAxis.getSlotDate(1)))).toBe("Beta");
        expect(format(Ren.DateUtils.parseDateTimeUniversal(SlotAxis.getSlotDate(5)))).toBe("");
    });

    test("getAxisTickFormat_Histogram_LabelsBinEdges", () => {

        const props = {
            slotAxis: { type: "Number", labels: ["0–5", "5–10"], binWidth: 5, firstEdge: 0 },
            isAllTime: true
        };
        const format = Ren.DateValueChart_DateTickFormat.getAxisTickFormat(props);
        const at = index => format(Ren.DateUtils.parseDateTimeUniversal(SlotAxis.getSlotDate(index)));

        expect([0, 1, 2].map(at)).toEqual(["0", "5", "10"]);
        expect(at(3)).toBe("");

        // Elsewhere, such as in tooltips, a bin is still named by its range.
        const chartFormat = Ren.DateValueChart_DateTickFormat.getChartTickFormat(props);

        expect(chartFormat(Ren.DateUtils.parseDateTimeUniversal(SlotAxis.getSlotDate(1)))).toBe("5–10");
    });

    test("isHistogram_NumberAxisOnly", () => {

        expect(SlotAxis.isHistogram({ slotAxis: { type: "Number" } })).toBe(true);
        expect(SlotAxis.isHistogram({ slotAxis: { type: "Category" } })).toBe(false);
        expect(SlotAxis.isHistogram({})).toBe(false);
    });

    test("buildSlotPredicates_Category_IncludesItsValue", () => {

        const slotAxis = { type: "Category", labels: ["Alpha", "Beta"], values: ["Alpha", "Beta"] };

        expect(SlotAxis.buildSlotPredicates(slotAxis, "Shape", SlotAxis.getSlotDate(1)))
            .toEqual([{ type: "includeCombinations", columns: ["Shape"], tuples: [["Beta"]] }]);
    });

    test("buildSlotPredicates_Other_ExcludesDrawnValues", () => {

        const slotAxis = {
            type: "Category",
            labels: ["Alpha", SlotAxis.OTHER_LABEL],
            values: ["Alpha"],
            otherIndex: 1
        };

        expect(SlotAxis.buildSlotPredicates(slotAxis, "Shape", SlotAxis.getSlotDate(1)))
            .toEqual([{ type: "excludeCombinations", columns: ["Shape"], tuples: [["Alpha"]] }]);
    });

    test("buildSlotPredicates_Number_BothEdgesInOwnSlots", () => {

        const slotAxis = { type: "Number", labels: ["0–5", "5–10"], binWidth: 5, firstEdge: 0 };
        const predicates = SlotAxis.buildSlotPredicates(slotAxis, "Size", SlotAxis.getSlotDate(1));

        expect(predicates).toEqual([
            { type: "compare", column: "Size", operator: "greaterThanOrEqual", value: "5" },
            { type: "compare", column: "Size", operator: "lessThan", value: "10", slot: 1 }
        ]);

        // ANDed rather than ORed, so only the bin's own rows are kept.
        const isExcluded = Ren.FilterPredicates.compileRowObjectPredicates(predicates, []);

        expect([3, 5, 7, 10].map(size => isExcluded({ Size: size })))
            .toEqual([true, false, false, true]);
    });
});
