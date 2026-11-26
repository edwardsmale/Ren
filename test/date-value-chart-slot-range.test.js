describe("Ren.DateValueChart_SlotRange", () => {

    const SlotRange = Ren.DateValueChart_SlotRange;
    const SlotAxis = Ren.DateValueChart_SlotAxis;

    // Bins 10 wide from 0 to 100, showing 20 to 60.
    const histogramView = () => SlotRange.getView({
        fullExtent: [0, 100],
        shownExtent: [20, 60],
        step: 10
    });

    test("getView_InSteps", () => {

        expect(histogramView()).toEqual({ fullFrom: 0, fullTo: 10, from: 2, to: 6, step: 10 });
        expect(SlotRange.getView({ labels: [] })).toBeNull();
        expect(SlotRange.getView(null)).toBeNull();
    });

    test("zoom_In_KeepsThePointersBin", () => {

        const view = { fullFrom: 0, fullTo: 10, from: 0, to: 10, step: 1 };

        expect(SlotRange.zoom(view, 2.5, 0.5)).toEqual({ from: 2, to: 6 });

        // Zoomed right in, the pointer's bin is all that's left.
        expect(SlotRange.zoom({ ...view, from: 2, to: 4 }, 3.5, 0.1)).toEqual({ from: 3, to: 4 });
    });

    test("zoom_InBySmallNotch_StillTakesABinOff", () => {

        const view = { fullFrom: 0, fullTo: 10, from: 0, to: 10, step: 1 };

        expect(SlotRange.zoom(view, 8.5, 0.99)).toEqual({ from: 1, to: 9 });

        // At the pointer's own bin, the other end gives way.
        expect(SlotRange.zoom({ ...view, from: 3, to: 5 }, 4.99, 0.99)).toEqual({ from: 4, to: 5 });
    });

    test("zoom_Out_WidensByAtLeastABinAndStopsAtTheData", () => {

        expect(SlotRange.zoom(histogramView(), 4, 1.01)).toEqual({ from: 1, to: 7 });
        expect(SlotRange.zoom(histogramView(), 4, 100)).toEqual({ from: 0, to: 10 });
    });

    test("zoom_Out_NoWiderThanTheMostBinsDrawn", () => {

        const view = { fullFrom: 0, fullTo: 1000, from: 400, to: 600, step: 1 };

        expect(SlotRange.zoom(view, 500, 2)).toEqual({ from: 400, to: 600 });
        expect(SlotRange.zoom({ ...view, from: 450, to: 550 }, 500, 4)).toEqual({ from: 400, to: 600 });
    });

    test("canZoomOut_canShowAll_OnlyWithinTheMostBinsDrawn", () => {

        const wide = { fullExtent: [0, 1000], shownExtent: [0, 200], step: 1 };
        const narrow = { fullExtent: [0, 1000], shownExtent: [0, 100], step: 1 };
        const few = { fullExtent: [0, 100], shownExtent: [0, 40], step: 10 };

        expect(SlotRange.canZoomOut(wide)).toBe(false);
        expect(SlotRange.canZoomOut(narrow)).toBe(true);
        expect(SlotRange.canShowAll(narrow)).toBe(false);
        expect(SlotRange.canShowAll(few)).toBe(true);
    });

    test("pan_MovesByAShareButAtLeastABin_StoppingAtTheEnds", () => {

        expect(SlotRange.pan(histogramView(), 0.05)).toEqual({ from: 3, to: 7 });
        expect(SlotRange.pan(histogramView(), -0.5)).toEqual({ from: 0, to: 4 });
        expect(SlotRange.pan(histogramView(), -5)).toEqual({ from: 0, to: 4 });
        expect(SlotRange.pan(histogramView(), 5)).toEqual({ from: 6, to: 10 });
    });

    test("toStoredRange_InValues_NullWhenShowingAll", () => {

        const view = histogramView();

        expect(SlotRange.toStoredRange(view, { from: 2, to: 6 })).toEqual({ from: 20, to: 60 });
        expect(SlotRange.toStoredRange(view, { from: 0, to: 10 })).toBeNull();

        const tenths = { fullFrom: 0, fullTo: 10, from: 0, to: 10, step: 0.1 };

        expect(SlotRange.toStoredRange(tenths, { from: 3, to: 7 })).toEqual({ from: 0.3, to: 0.7 });
    });

    test("readStoredRange_OnlyARange", () => {

        expect(SlotRange.readStoredRange({ from: 1, to: 5 })).toEqual({ from: 1, to: 5 });
        expect(SlotRange.readStoredRange({ from: 5, to: 1 })).toBeNull();
        expect(SlotRange.readStoredRange({ from: "a", to: 5 })).toBeNull();
        expect(SlotRange.readStoredRange(undefined)).toBeNull();
    });

    test("isZoomed_canZoomIn_canPan", () => {

        const zoomed = { fullExtent: [0, 100], shownExtent: [0, 40], step: 10 };
        const all = { fullExtent: [0, 100], shownExtent: [0, 100], step: 10 };
        const one = { fullExtent: [0, 100], shownExtent: [30, 40], step: 10 };

        expect(SlotRange.isZoomed(zoomed)).toBe(true);
        expect(SlotRange.isZoomed(all)).toBe(false);
        expect(SlotRange.canZoomIn(all)).toBe(true);
        expect(SlotRange.canZoomIn(one)).toBe(false);
        expect(SlotRange.canPan(zoomed, -1)).toBe(false);
        expect(SlotRange.canPan(zoomed, 1)).toBe(true);
    });

    test("buildNumberSlots_Range_DrawsOnlyItsBins", () => {

        const rows = [{ X: 3 }, { X: 12 }, { X: 27 }, { X: 41 }];
        const slots = SlotAxis.buildNumberSlots(rows, "X", 10, { from: 10, to: 30 });

        expect(slots.labels).toEqual(["10–20", "20–30"]);
        expect(slots.firstEdge).toBe(10);
        expect(slots.fullExtent).toEqual([0, 50]);
        expect(slots.shownExtent).toEqual([10, 30]);
        expect(rows.map(slots.getSlotIndex)).toEqual([null, 0, 1, null]);

        // Its bins made wider, the range is still read in values.
        expect(SlotAxis.buildNumberSlots(rows, "X", 20, { from: 10, to: 30 }).labels)
            .toEqual(["0–20", "20–40"]);
    });

    test("buildNumberSlots_RangeAwayFromTheData_DrawsItAll", () => {

        const slots = SlotAxis.buildNumberSlots([{ X: 3 }, { X: 12 }], "X", 10, { from: 50, to: 60 });

        expect(slots.labels).toEqual(["0–10", "10–20"]);
    });

    test("buildCategorySlots_Range_DrawsOnlyItsCategories", () => {

        const rows = ["A", "A", "A", "A", "B", "B", "B", "C", "C", "D"].map(Letter => ({ Letter }));
        const slots = SlotAxis.buildCategorySlots(rows, "Letter", "Value", null, { from: 1, to: 3 });

        expect(slots.labels).toEqual(["B", "C"]);
        expect(slots.values).toEqual(["B", "C"]);
        expect(slots.keptValues).toEqual(["A", "B", "C", "D"]);
        expect(slots.fullExtent).toEqual([0, 4]);
        expect(slots.shownExtent).toEqual([1, 3]);
        expect(["A", "B", "C", "D"].map(Letter => slots.getSlotIndex({ Letter })))
            .toEqual([null, 0, 1, null]);
    });

    test("buildSlotPredicates_OtherWhenZoomed_ExcludesEveryNamedCategory", () => {

        const slotAxis = {
            type: "Category",
            labels: ["Beta", SlotAxis.OTHER_LABEL],
            values: ["Beta"],
            keptValues: ["Alpha", "Beta"],
            otherIndex: 1
        };

        expect(SlotAxis.buildSlotPredicates(slotAxis, "Shape", SlotAxis.getSlotDate(1)))
            .toEqual([{ type: "excludeCombinations", columns: ["Shape"], tuples: [["Alpha"], ["Beta"]] }]);
    });
});
