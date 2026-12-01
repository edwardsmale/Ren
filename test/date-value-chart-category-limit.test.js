describe("Ren.DateValueChart_CategoryLimit", () => {

    const CategoryLimit = Ren.DateValueChart_CategoryLimit;
    const SlotAxis = Ren.DateValueChart_SlotAxis;
    const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

    const makeProps = (categoryCount, visualisation, otherIndex) => ({
        visualisation: visualisation ?? {},
        dateHeading: "Date",
        slotAxis: {
            type: SlotAxis.XAxisType.Category,
            categoryCount,
            otherIndex: otherIndex ?? null
        }
    });

    test("describe_FewerShown_TopOfCount", () => {

        expect(CategoryLimit.describe(10, 120)).toBe("top 10 of 120 categories");
    });

    test("describe_AllShown_AllOfCount", () => {

        expect(CategoryLimit.describe(12, 12)).toBe("all 12 categories");
    });

    test("getShownCount_NoLimitFewCategories_All", () => {

        expect(CategoryLimit.getShownCount(makeProps(12))).toBe(12);
    });

    test("getShownCount_NoLimitManyCategories_DefaultGathering", () => {

        expect(CategoryLimit.getShownCount(makeProps(120))).toBe(SlotAxis.MAX_CATEGORIES - 1);
    });

    test("getShownCount_Limit_Limit", () => {

        expect(CategoryLimit.getShownCount(makeProps(120, { categoryLimit: 10 }))).toBe(10);
    });

    test("getMenuItem_DateChart_NotVisible", () => {

        const props = makeProps(12);

        props.slotAxis = null;

        expect(CategoryLimit.getMenuItem(props).visible()).toBe(false);
    });

    test("getShowOtherMenuItem_NamedAsSplitDataEquivalent", () => {

        expect(CategoryLimit.getShowOtherMenuItem(makeProps(12)).text)
            .toBe("Show \"Other\" category");
    });

    test("getShowOtherMenuItem_NothingGathered_NotVisible", () => {

        expect(CategoryLimit.getShowOtherMenuItem(makeProps(12)).visible()).toBe(false);
    });

    test("getShowOtherMenuItem_Gathered_VisibleAndTicked", () => {

        const item = CategoryLimit.getShowOtherMenuItem(makeProps(12, { categoryLimit: 5 }));

        expect(item.visible()).toBe(true);
        expect(item.ticked()).toBe(true);
    });

    test("getShowOtherMenuItem_Action_TogglesSetting", () => {

        const visualisation = { categoryLimit: 5 };
        const props = makeProps(12, visualisation);
        const commitChange = Ren.VisualisationSettingsSynchroniser.commitChange;

        Ren.VisualisationSettingsSynchroniser.commitChange = () => {};

        try {

            const item = CategoryLimit.getShowOtherMenuItem(props);

            item.action();
            expect(visualisation.showOtherCategory).toBe(false);
            expect(item.ticked()).toBe(false);

            item.action();
            expect(visualisation.showOtherCategory).toBeUndefined();
        }
        finally {

            Ren.VisualisationSettingsSynchroniser.commitChange = commitChange;
        }
    });

    test("colourOtherBars_OtherSlotBar_FilledGrey", () => {

        const props = makeProps(12, { categoryLimit: 1 }, 1);
        const svg = document.createElementNS(SVG_NAMESPACE, "svg");

        props.chartGroup = Ren.Svg.append(svg, "g", {});

        const appendBar = (slotIndex) => {

            const bar = Ren.Svg.append(props.chartGroup, "g", { "class": "ren-bar" });

            Ren.Svg.setDatum(bar, { Date: SlotAxis.getSlotDate(slotIndex) });

            return Ren.Svg.append(bar, "path", { "class": "ren-data-series__bar" });
        };

        const keptBar = appendBar(0);
        const otherBar = appendBar(1);

        CategoryLimit.colourOtherBars(props);

        expect(keptBar.style.fill).toBe("");
        expect(keptBar.parentNode.classList.contains(CategoryLimit.OTHER_CLASS_NAME)).toBe(false);
        expect(otherBar.style.fill).not.toBe("");
        expect(otherBar.parentNode.classList.contains(CategoryLimit.OTHER_CLASS_NAME)).toBe(true);
    });

    test("render_CategoryChart_PickerSaysLimit", () => {

        const container = document.createElement("div");

        CategoryLimit.render(makeProps(120, { categoryLimit: 10 }), container);

        const value = container.querySelector(
            ".ren-date-value-chart-category-limit .ren-date-value-chart-column-pickers__value"
        );

        expect(value.textContent).toBe("top 10 of 120 categories");
    });
});
