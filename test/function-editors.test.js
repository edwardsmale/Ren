describe("Style and tooltip function editors", () => {

    afterEach(() => {

        jest.restoreAllMocks();
    });

    test.each([
        [
            "StyleFunctionEditor",
            "style",
            "return {\n    \"color\": value < 0 ? \"Red\" : null\n};"
        ],
        ["TooltipFunctionEditor", "tooltip", "return value;"]
    ])("open_%s_RequestsTheFunctionEditorWindow", (editorName, parameterSet, template) => {

        const notify = jest.spyOn(Ren.Messages.Requests.functionEditorWindow, "notify")
            .mockImplementation(() => {});

        const setFunction = () => {};
        const restoreFunction = () => {};
        const tabularData = {};

        Ren[editorName].open("Title", "", setFunction, restoreFunction, tabularData);
        Ren[editorName].open("Title", "return 1;", setFunction, restoreFunction, tabularData);

        const [getFunction, set, left, top, options] = notify.mock.calls[0];

        expect(getFunction()).toBe(template);
        expect(notify.mock.calls[1][0]()).toBe("return 1;");
        expect(set).toBe(setFunction);
        expect(left).toBe(null);
        expect(top).toBe(null);
        expect(options.centred).toBe(true);
        expect(options.parameterSet).toBe(parameterSet);
        expect(options.title).toBe("Title");
        expect(options.restoreFunction).toBe(restoreFunction);
        expect(options.autoComplete.tabularData).toBe(tabularData);
    });
});
