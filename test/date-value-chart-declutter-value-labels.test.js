describe("Ren.DateValueChart_DeclutterValueLabels", () => {

    const Declutter = Ren.DateValueChart_DeclutterValueLabels;

    // A line's label, 10px high and drawn 12px above its point, as the style updater leaves it.
    const createLabel = (x, pointY) => {

        const wrapper = document.createElementNS("http://www.w3.org/2000/svg", "g");

        wrapper.setAttribute("class", "ren-text-wrapper ren-line-value-label-wrapper");
        wrapper.setAttribute("data-x", x);
        wrapper.setAttribute("data-line-point-y", pointY);

        const rect = { left: x - 10, right: x + 10, top: pointY - 22, bottom: pointY - 12 };

        return { wrapper, rect };
    };

    const apply = (labels) => {

        const result = { placed: 0, flipped: 0, hidden: 0 };

        Declutter.apply({
            props: { scaleY: 1 },
            result,
            wrappers: labels.map(label => label.wrapper),
            rects: labels.map(label => label.rect)
        });

        return result;
    };

    const isFlipped = label => (label.wrapper.getAttribute("transform") || "").includes("translate");
    const isHidden = label => label.wrapper.style.display === "none";

    test("apply_LowerLineLabelledFirst_LowerLabelMovesBelow", () => {

        const lower = createLabel(50, 110);
        const upper = createLabel(50, 100);

        const result = apply([lower, upper]);

        expect(isFlipped(lower)).toBe(true);
        expect(isFlipped(upper)).toBe(false);
        expect(result).toEqual({ placed: 2, flipped: 1, hidden: 0 });
    });

    test("apply_UpperLineLabelledFirst_LowerLabelMovesBelow", () => {

        const upper = createLabel(50, 100);
        const lower = createLabel(50, 110);

        apply([upper, lower]);

        expect(isFlipped(upper)).toBe(false);
        expect(isFlipped(lower)).toBe(true);
    });

    test("apply_LinesFarApart_NeitherMoves", () => {

        const result = apply([createLabel(50, 200), createLabel(50, 100)]);

        expect(result).toEqual({ placed: 2, flipped: 0, hidden: 0 });
    });

    // A bar's label, which can't move.
    const createBarLabel = (x, top) => {

        const wrapper = document.createElementNS("http://www.w3.org/2000/svg", "g");
        wrapper.setAttribute("class", "ren-text-wrapper ren-bar-value-label-wrapper--inside");

        return { wrapper, rect: { left: x - 10, right: x + 10, top, bottom: top + 10 } };
    };

    test("apply_BarLabelBelowLowerLine_UpperLabelRaised", () => {

        const bar = createBarLabel(50, 125);
        const lower = createLabel(50, 110);
        const upper = createLabel(50, 104);

        const result = apply([bar, lower, upper]);

        // Raised from 82-92 to end 3px above the lower label, which starts at 88.
        expect(upper.wrapper.getAttribute("transform")).toBe(" translate(0, -7)");
        expect(lower.wrapper.getAttribute("transform")).toBeNull();
        expect(result).toEqual({ placed: 3, flipped: 0, hidden: 0 });
    });

    test("apply_BarLabelBelowLowerLineLabelledLast_UpperLabelRaised", () => {

        const bar = createBarLabel(50, 125);
        const upper = createLabel(50, 104);
        const lower = createLabel(50, 110);

        apply([bar, upper, lower]);

        expect(upper.wrapper.getAttribute("transform")).toBe(" translate(0, -7)");
        expect(lower.wrapper.getAttribute("transform")).toBeNull();
    });

    test("apply_NoRoomAboveOrBelow_UpperLabelHiddenRatherThanSwapped", () => {

        const labels = [createBarLabel(50, 125), createBarLabel(50, 70), createLabel(50, 110)];
        const upper = createLabel(50, 104);

        apply(labels.concat(upper));

        expect(isHidden(upper)).toBe(true);
    });
});
