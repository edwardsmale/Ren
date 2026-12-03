describe("Ren.ChartLabels", () => {

    const ChartLabels = Ren.ChartLabels;

    // Each character 10px long, and the ellipsis 5px.
    const prefixLengths = [undefined, 15, 25, 35, 40];
    const getWidthPx = text => text.replace("…", "").length * 10 + (text.endsWith("…") ? 5 : 0);

    test("shorten_TrailingSpace_LeftOff", () => {

        expect(ChartLabels.shorten("Ab cd", 3)).toBe("Ab…");
    });

    test("fitText_Fits_Whole", () => {

        expect(ChartLabels.fitText("East", prefixLengths, 40)).toBe("East");
    });

    test("fitText_TooLong_ShortenedWithEllipsis", () => {

        expect(ChartLabels.fitText("East", prefixLengths, 30)).toBe("Ea…");
    });

    test("fitText_NoRoomForOneCharacter_Null", () => {

        expect(ChartLabels.fitText("East", prefixLengths, 10)).toBeNull();
    });

    test("shortenToFit_Fits_Whole", () => {

        expect(ChartLabels.shortenToFit("East", 40, getWidthPx)).toBe("East");
    });

    test("shortenToFit_TooLong_LongestStartThatFits", () => {

        expect(ChartLabels.shortenToFit("Eastward", 50, getWidthPx)).toBe("East…");
    });

    test("shortenToFit_NoRoomForOneCharacter_EllipsisAlone", () => {

        expect(ChartLabels.shortenToFit("East", 10, getWidthPx)).toBe("…");
    });

    test("rectsOverlap_Touching_False", () => {

        const a = { left: 0, right: 10, top: 0, bottom: 10 };

        expect(ChartLabels.rectsOverlap(a, { left: 10, right: 20, top: 0, bottom: 10 })).toBe(false);
        expect(ChartLabels.rectsOverlap(a, { left: 9, right: 20, top: 5, bottom: 15 })).toBe(true);
    });
});
