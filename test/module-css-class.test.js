describe("moduleCssClass", () => {

    const { createSalesTabularData } = require("./helpers/tabular-data.js");

    const createElement = (factoryName, moduleCssClass) => Ren[factoryName](
        createSalesTabularData(),
        { visualisationGuid: "test-guid", formatFunction: "return '';", moduleCssClass }
    ).element;

    test.each([
        ["CreateContentModule", "ren-content-module"],
        ["CreateFormatFunctionContentModule", "ren-format-function-content-module"],
        ["CreateHtmlContent", "ren-html-content"],
        ["CreateLinkTile", "ren-link-tile"],
        ["CreateTaskBoard", "ren-task-board"],
        ["CreateTaskLane", "ren-task-lane"],
        ["CreateTaskTile", "ren-task-tile"],
        ["CreateTileGroup", "ren-tile-group"]
    ])("%s_SeveralClasses_GivenEachAlongsideItsOwn", (factoryName, ownClassName) => {

        const classList = createElement(factoryName, "garden wide").classList;

        expect(classList.contains(ownClassName)).toBe(true);
        expect(classList.contains("garden")).toBe(true);
        expect(classList.contains("wide")).toBe(true);

        // Neither an empty setting nor a missing one gives it any more.
        const { className } = createElement(factoryName, undefined);

        expect(className).not.toContain("undefined");
        expect(createElement(factoryName, "").className).toBe(className);
    });
});
