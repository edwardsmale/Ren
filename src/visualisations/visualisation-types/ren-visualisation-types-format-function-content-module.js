Ren.VisualisationTypes_FormatFunctionContentModule = {
    visualisationTypeName: "FormatFunctionContentModule",
    tagName: "ren-format-function-content-module",
    availableOptions: {
        "formatFunction": "String",

        // Names a renderer that returns each row's element, in place of the format function (see
        // Ren.Extensions.registerRowRenderer).
        "rowRenderer": "String",
        "moduleCssClass": "String",
        "dataTabIndex": "Number",
        "maxHeight": "String",
        "fillAvailableSpace": "Boolean",
        "initialMaxHeight": "String",
        "collapsedRowCount": "Number",
        "collapsedGridRowCount": "Number"
    },
    defaultOptions: {

    },
    synchronisedOptions: {

    },
    applyDefaultLogic: () => {

    },
    getCreateFunction: () => Ren.CreateFormatFunctionContentModule
};
