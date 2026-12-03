describe("Ren.HtmlUtils", () => {

    test("toPlainText_NullOrUndefined_Empty", () => {

        expect(Ren.HtmlUtils.toPlainText(null)).toBe("");
        expect(Ren.HtmlUtils.toPlainText(undefined)).toBe("");
    });

    test("toPlainText_PlainText_Unchanged", () => {

        expect(Ren.HtmlUtils.toPlainText(1200)).toBe("1200");
    });

    test("toPlainText_Html_TagsDroppedAndEntitiesRead", () => {

        expect(Ren.HtmlUtils.toPlainText("<b>12</b> &amp; <i>13</i>")).toBe("12 & 13");
    });
});
