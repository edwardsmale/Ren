describe("rowRenderer", () => {

    const maliciousTitle = "<img src=x onerror=\"window.titleScriptRan = true\"><script>window.titleScriptRan = true</script> & <b";

    const createModule = (options, rows) => Ren.CreateFormatFunctionContentModule(
        null,
        { visualisationGuid: "test-guid", ...options },
        rows
    ).element;

    const createRows = (count) =>
        Array.from({ length: count }, (_, index) => ({ Title: "Track " + index }));

    Ren.Extensions.registerRowRenderer("test-track", ({ rowVals, rowIndex }) => {

        if (rowVals.Title === null) return null;
        if (rowVals.Title === "throws") throw new Error("Test");
        if (rowVals.Title === "string") return "<b>Not an element</b>";

        const button = Ren.HtmlUtils.create("button")
            ._textContent(rowVals.Title)
            ._attr("data-row-index", rowIndex);

        button.addEventListener("click", () => button.classList.add("clicked"));

        return button;
    });

    test("RowRenderer_TitleOfHtml_ShownAsText", () => {

        const module = createModule({ rowRenderer: "test-track" }, [{ Title: maliciousTitle }]);

        expect(module.children.length).toBe(1);
        expect(module.firstElementChild.textContent).toBe(maliciousTitle);
        expect(module.querySelector("img, script, b")).toBe(null);
        expect(window.titleScriptRan).toBe(undefined);
    });

    test("RowRenderer_Element_KeepsItsListeners", () => {

        const button = createModule({ rowRenderer: "test-track" }, createRows(1)).firstElementChild;

        button.click();

        expect(button.classList.contains("clicked")).toBe(true);
    });

    test("RowRenderer_NullErrorOrString_LeavesTheRowOut", () => {

        const rows = [
            { Title: "First" }, { Title: null }, { Title: "throws" }, { Title: "string" }, { Title: "Last" }
        ];

        const module = createModule({ rowRenderer: "test-track" }, rows);

        expect(Array.from(module.children).map(child => child.textContent)).toEqual(["First", "Last"]);
        expect(module.lastElementChild.dataset.rowIndex).toBe("4");
    });

    test("RowRenderer_CollapsedRowCount_HidesTheMiddleRowsUntilShown", () => {

        const module = createModule({ rowRenderer: "test-track", collapsedRowCount: 2 }, createRows(7));
        const hiddenRows = module.querySelector(".ren-format-function-content-module__hidden-rows");
        const link = module.querySelector(".ren-format-function-content-module__show-more-link");

        const titles = Array.from(module.querySelectorAll("button")).map(button => button.textContent);

        expect(titles).toEqual(createRows(7).map(row => row.Title));
        expect(link.textContent).toBe("3 more");
        expect(hiddenRows.querySelectorAll("button").length).toBe(3);
        expect(hiddenRows.style.display).toBe("none");

        link.click();

        expect(hiddenRows.style.display).toBe("contents");
    });

    test("RowRenderer_NotRegistered_ShowsNothing", () => {

        expect(createModule({ rowRenderer: "test-missing" }, createRows(2)).children.length).toBe(0);
    });

    test("FormatFunction_NoRowRenderer_StillGivesHtml", () => {

        Ren.Extensions.registerFormatFunction("test-bold-title", "return '<b>' + rowVals.Title + '</b>';");

        const module = createModule({ formatFunction: "test-bold-title" }, createRows(2));

        expect(Array.from(module.querySelectorAll("b")).map(b => b.textContent)).toEqual(["Track 0", "Track 1"]);
    });
});
