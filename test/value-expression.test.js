describe("Ren.ValueExpression", () => {

    const ValueExpression = Ren.ValueExpression;

    // Gets whether each of the values meets a condition.
    const testValues = (text, values) => {

        const compiled = ValueExpression.compile(text);

        expect(compiled.error).toBeNull();

        return values.map(compiled.test);
    };

    const getError = (text) => ValueExpression.compile(text).error;

    test("compile_Comparisons_TestTheValue", () => {

        expect(testValues("value != 0", [-1, 0, 2])).toEqual([true, false, true]);
        expect(testValues("value <> 0", [0, 2])).toEqual([false, true]);
        expect(testValues("value = 3", [3, 4])).toEqual([true, false]);
        expect(testValues("value == 3", [3, 4])).toEqual([true, false]);
        expect(testValues("value > 3", [3, 4])).toEqual([false, true]);
        expect(testValues("value >= 3", [2, 3])).toEqual([false, true]);
        expect(testValues("value < 3", [2, 3])).toEqual([true, false]);
        expect(testValues("value <= 3", [3, 4])).toEqual([true, false]);
        expect(testValues("3 < value", [3, 4])).toEqual([false, true]);
    });

    test("compile_Arithmetic_FollowsTheUsualPrecedence", () => {

        expect(testValues("value * value < 100", [9, 10, -10])).toEqual([true, false, false]);
        expect(testValues("1 + 2 * value = 7", [3])).toEqual([true]);
        expect(testValues("(1 + 2) * value = 9", [3])).toEqual([true]);
        expect(testValues("value - 1 - 1 = 0", [2])).toEqual([true]);
        expect(testValues("value / 2 / 2 = 1", [4])).toEqual([true]);
        expect(testValues("value % 2 = 1", [3, 4])).toEqual([true, false]);
        expect(testValues("-value^2 = -9", [3])).toEqual([true]);
        expect(testValues("2^value^2 = 512", [3])).toEqual([true]);
        expect(testValues("-(-value) = value", [5])).toEqual([true]);
        expect(testValues("value > 1.5e1", [15, 16])).toEqual([false, true]);
        expect(testValues("value > .5", [0.5, 0.6])).toEqual([false, true]);
    });

    test("compile_Logic_CombinesComparisons", () => {

        expect(testValues("value > 1 and value < 5", [1, 3, 5])).toEqual([false, true, false]);
        expect(testValues("value < 1 OR value > 5", [0, 3, 6])).toEqual([true, false, true]);
        expect(testValues("value > 1 && value < 5", [3, 5])).toEqual([true, false]);
        expect(testValues("value < 1 || value > 5", [0, 3])).toEqual([true, false]);
        expect(testValues("not value = 0", [0, 1])).toEqual([false, true]);
        expect(testValues("!(value = 0)", [0, 1])).toEqual([false, true]);

        // "and" binds tighter than "or".
        expect(testValues("value = 1 or value > 2 and value < 4", [1, 3, 5]))
            .toEqual([true, true, false]);
    });

    test("compile_ChainedComparisons_HoldWhereEachPairDoes", () => {

        expect(testValues("0 < value <= 10", [0, 5, 10, 11])).toEqual([false, true, true, false]);
    });

    test("compile_Functions_ApplyToTheirArguments", () => {

        expect(testValues("abs(value) > 2", [-3, 1])).toEqual([true, false]);
        expect(testValues("round(value) = 2", [1.6, 2.4, 2.6])).toEqual([true, true, false]);
        expect(testValues("floor(value) = 2", [2.9])).toEqual([true]);
        expect(testValues("ceil(value) = 3", [2.1])).toEqual([true]);
        expect(testValues("sqrt(value) = 3", [9])).toEqual([true]);
        expect(testValues("min(value, 10) = 10", [12, 8])).toEqual([true, false]);
        expect(testValues("max(value, 10) = 10", [12, 8])).toEqual([false, true]);
    });

    test("compile_NamesIgnoreCase", () => {

        expect(testValues("Value != 0 AND ABS(VALUE) < 5", [0, 3, 6])).toEqual([false, true, false]);
    });

    test("compile_NotACondition_IsAnError", () => {

        expect(getError("value")).toMatch(/^Compare value/);
        expect(getError("value * 2")).toMatch(/^Compare value/);
        expect(getError("")).toMatch(/^Enter a condition/);
        expect(getError("   ")).toMatch(/^Enter a condition/);
    });

    test("compile_Malformed_IsAnError", () => {

        expect(getError("value >")).toBe("Expected a number or value but found the end");
        expect(getError("value > 1)")).toBe("Didn't expect \")\"");
        expect(getError("(value > 1")).toBe("Expected \")\" but found the end");
        expect(getError("value 1")).toBe("Didn't expect \"1\"");
        expect(getError("valu > 1")).toMatch(/^"valu" isn't known/);
        expect(getError("value > 1 ; 2")).toBe("\";\" isn't understood");
        expect(getError("abs(value, 2) > 1")).toBe("abs takes 1 number");
        expect(getError("min(value) > 1")).toBe("min takes 2 numbers");
        expect(getError("(value > 1) + 2 > 1")).toBe("\"+\" can't be applied to a comparison");
        expect(getError("value and value > 1")).toBe("\"and\" needs a comparison either side of it");
        expect(getError("not value")).toBe("\"not\" needs a comparison after it");
    });

    test("compile_NeverEvaluatesScript", () => {

        expect(getError("alert(1) > 0")).toMatch(/^"alert" isn't known/);
        expect(getError("value.constructor > 0")).toBe("Didn't expect \".\"");
    });

    test("compile_RowVals_ReadTheRowsOtherValues", () => {

        const compiled = ValueExpression.compile(
            "rowVals.Qty > 1 and rowVals[\"Order Qty\"] * value < 100 or rowVals['and'] = 1"
        );

        expect(compiled.error).toBeNull();
        expect(compiled.columns).toEqual(["Qty", "Order Qty", "and"]);
        expect(compiled.test(5, { "Qty": 2, "Order Qty": "10" })).toBe(true);
        expect(compiled.test(5, { "Qty": 2, "Order Qty": 20 })).toBe(false);
        expect(compiled.test(5, { "Qty": 1, "Order Qty": 10 })).toBe(false);
        expect(compiled.test(5, { "and": "1" })).toBe(true);

        // Without the row, its values read as blank.
        expect(compiled.test(5)).toBe(false);
    });

    test("compile_RowValsText_ComparesAsText", () => {

        const compiled = ValueExpression.compile("rowVals.Brand = \"Paper\" and value > 0");

        expect(compiled.test(1, { Brand: "Paper" })).toBe(true);
        expect(compiled.test(1, { Brand: "Pens" })).toBe(false);
        expect(compiled.test(1, { Brand: "  Paper " })).toBe(true);
        expect(ValueExpression.compile("rowVals.Brand < 'Q'").test(1, { Brand: "Paper" })).toBe(true);
        expect(ValueExpression.compile("rowVals.Brand > 0").test(1, { Brand: "Paper" })).toBe(false);
        expect(ValueExpression.compile("rowVals.Brand != 0").test(1, { Brand: "Paper" })).toBe(true);
    });

    test("compile_RowValsBlank_EqualsOnlyBlank", () => {

        const isBlank = ValueExpression.compile("rowVals.Qty = rowVals.Missing");
        const isPositive = ValueExpression.compile("rowVals.Qty > 0");

        expect(isBlank.test(1, { Qty: "" })).toBe(true);
        expect(isBlank.test(1, { Qty: 0 })).toBe(false);
        expect(isPositive.test(1, { Qty: null })).toBe(false);
        expect(ValueExpression.compile("rowVals.Qty + 1 > 0").test(1, { Qty: "x" })).toBe(false);
    });

    test("compile_MalformedRowVals_IsAnError", () => {

        expect(getError("rowVals > 1")).toMatch(/^Follow rowVals with a column/);
        expect(getError("rowVals.1 > 1")).toBe("Expected a column after \"rowVals.\" but found \"1\"");
        expect(getError("rowVals[Qty] > 1")).toMatch(/^Expected a column in quotes/);
        expect(getError("rowVals[\"Qty\" > 1")).toBe("Expected \"]\" but found \">\"");
        expect(getError("rowVals[\"Qty] > 1")).toBe("Text starting \" isn't closed");
        expect(getError("rowVals.Brand")).toMatch(/^Compare value/);
    });
});
