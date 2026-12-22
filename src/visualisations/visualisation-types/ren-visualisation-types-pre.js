/**
 * A dependency-free visualisation that shows preformatted text, as a <pre> does, with its long
 * lines wrapped and the names in it coloured (see Ren.CreatePre).
 */
Ren.VisualisationTypes_Pre = {
    visualisationTypeName: "Pre",
    tagName: "ren-pre",
    renderImmediately: true,
    availableOptions: {
        moduleCssClass: "String"
    },
    synchronisedOptions: {},
    defaultOptions: {
        suppressLoadingAnimation: true
    },
    applyNestedHTML: (visualisation, _parameters, html) => {

        // As in a <pre>, a line break straight after the opening tag isn't part of the text.  Nor
        // is white space before the closing tag, which may be on an indented line of its own.
        visualisation.contentHtml = html.replace(/^\r?\n/, "").trimEnd();
    },
    getCreateFunction: () => Ren.CreatePre
};
