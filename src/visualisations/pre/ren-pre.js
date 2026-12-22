/**
 * Shows preformatted text, such as notes about code, in a <pre> whose long lines wrap, with the
 * names in it coloured (see Ren.PreHighlighter).
 */
Ren.CreatePre = (_tabularData, visualisation) => {

    const element = Ren.HtmlUtils.create("pre")._addClass("ren-pre", "qa-ren-pre");

    if (visualisation.moduleCssClass) element._addClass(visualisation.moduleCssClass);

    Ren.HtmlUtils.setHTML(element, visualisation.contentHtml ?? "");
    Ren.PreHighlighter.highlight(element);
    Ren.ShowDataLinks.setUpElements(element);

    return {
        element
    };
};
