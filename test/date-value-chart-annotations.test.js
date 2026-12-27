describe("Ren.DateValueChart_Annotations", () => {

    const Annotations = Ren.DateValueChart_Annotations;

    const DOMAIN = [new Date("2025-01-01T00:00:00Z"), new Date("2026-01-01T00:00:00Z")];

    const getShadedDates = (annotation) => {

        const times = Annotations.getShadedTimes(annotation, DOMAIN);

        return times && [times.start, times.end].map(
            time => new Date(time).toISOString().substring(0, 10)
        );
    };

    // Measures a character as 10 wide.
    const wrap = (text, width) => Annotations.wrapText(text, width, line => line.length * 10);

    test("getShadedTimes_FromAndTo_LastDayIncluded", () => {

        expect(getShadedDates({ from: "2025-02-01", to: "2025-02-28" }))
            .toEqual(["2025-02-01", "2025-03-01"]);
    });

    test("getShadedTimes_Reversed_SameAsInOrder", () => {

        expect(getShadedDates({ from: "2025-02-28", to: "2025-02-01" }))
            .toEqual(["2025-02-01", "2025-03-01"]);
    });

    test("getShadedTimes_BeyondDomain_CutToIt", () => {

        expect(getShadedDates({ from: "2024-06-01", to: "2025-02-28" }))
            .toEqual(["2025-01-01", "2025-03-01"]);
    });

    test("getShadedTimes_OpenEnd_RunsToDomainEnd", () => {

        expect(getShadedDates({ from: "2025-07-01" })).toEqual(["2025-07-01", "2026-01-01"]);
    });

    test("getShadedTimes_NoneInDomainOrNoDates_Null", () => {

        expect(getShadedDates({ from: "2023-01-01", to: "2023-02-01" })).toBeNull();
        expect(getShadedDates({ label: "Note" })).toBeNull();
    });

    test("wrapText_LongerThanWidth_SplitBetweenWords", () => {

        expect(wrap("one two three", 70)).toEqual(["one two", "three"]);
    });

    test("wrapText_WordWiderThanWidth_OnLineOfItsOwn", () => {

        expect(wrap("a September b", 50)).toEqual(["a", "September", "b"]);
    });

    test("wrapText_LineBreak_Kept", () => {

        expect(wrap("one\ntwo", 500)).toEqual(["one", "two"]);
    });

    test("wrapText_Nothing_NoLines", () => {

        expect(wrap(undefined, 50)).toEqual([]);
    });

    test("getConnector_NoteOverShading_None", () => {

        const box = { x: 10, y: 0, width: 50, height: 20 };

        expect(Annotations.getConnector(box, { left: 40, right: 90 })).toBeNull();
        expect(Annotations.getConnector(box, null)).toBeNull();
    });

    test("getConnector_NoteBesideShading_JoinsNearestEdges", () => {

        const shading = { left: 100, right: 200 };

        expect(Annotations.getConnector({ x: 10, y: 0, width: 50, height: 20 }, shading))
            .toEqual({ x1: 60, x2: 104, y: 10 });

        expect(Annotations.getConnector({ x: 300, y: 0, width: 50, height: 20 }, shading))
            .toEqual({ x1: 300, x2: 196, y: 10 });
    });

    test("withAnnotation_AddReplaceRemove_OriginalUntouched", () => {

        const annotations = [{ label: "a" }, { label: "b" }];

        expect(Annotations.withAnnotation(annotations, null, { label: "c" }).length).toBe(3);
        expect(Annotations.withAnnotation(annotations, 0, { label: "c" })[0].label).toBe("c");
        expect(Annotations.withAnnotation(annotations, 0, null)).toEqual([{ label: "b" }]);
        expect(annotations).toEqual([{ label: "a" }, { label: "b" }]);
    });

    const getPositionOver = (days) => {

        const start = Date.UTC(2025, 0, 1);

        return Annotations.getPositionAt({
            innerWidth: 100,
            innerHeight: 50,
            scaleX: 2,
            scaleY: 2,
            xScale: Ren.ChartScales.createTimeScale(
                [new Date(start), new Date(start + days * 24 * 60 * 60 * 1000)],
                [0, 100]
            )
        }, 50, 25);
    };

    test("getPositionAt_LongRange_ToTheDay", () => {

        expect(getPositionOver(400)).toEqual({ date: "2025-04-11", top: 0.25 });
    });

    test("getPositionAt_ShortRange_TimeReadBackAsWritten", () => {

        const position = getPositionOver(10);

        expect(position.date).toBe("2025-01-03 12:00:00");
        expect(Ren.DateUtils.parseDateTimeUniversal(position.date).toISOString())
            .toBe("2025-01-03T12:00:00.000Z");
    });

    test("getName_LabelThenTextThenDates_FirstPresentUsed", () => {

        expect(Annotations.getName({ label: "Sale", text: "Ran a week" })).toBe("Sale");
        expect(Annotations.getName({ text: "Ran a week" })).toBe("Ran a week");
        expect(Annotations.getName({ from: "2025-02-01", to: "2025-02-28" })).toContain("2025");
    });
});
