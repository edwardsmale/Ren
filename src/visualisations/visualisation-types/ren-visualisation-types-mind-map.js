/**
 * A dependency-free visualisation that draws a mind map: a centre, branches coming off it, which
 * branch again, each with its text on a flat line, and labels anywhere on the map.  Everything is
 * edited on the page (see Ren.CreateMindMap) and saved with the report settings.
 */
Ren.VisualisationTypes_MindMap = {
    visualisationTypeName: "MindMap",
    tagName: "ren-mind-map",
    renderImmediately: true,
    supportsEffects: true,
    standaloneCreation: {
        text: "Mind map"
    },
    availableOptions: {

        /**
         * What the centre shows, as HTML.  A <ren-mind-map> element's own HTML, if it has any.
         */
        mindMapCentreHtml: "String",

        /**
         * The branches, each { id, parentId, text, x, y, colour, curve, bend, side }.  parentId is
         * the ID of the branch it comes off, or null for a main branch, which comes off the centre.
         * x and y are where its flat line starts (its elbow), from the end of its parent's flat
         * line, or from the middle of the centre.  colour is a CSS colour, its parent's where it
         * has none.  curve is "Straight", "Smooth" (the default) or "Loose", and bend is how far
         * the curve's middle is pushed to one side, in pixels.  side is "Left" or "Right", the way
         * its flat line goes, which is otherwise the way the branch goes.
         */
        mindMapBranches: "Array",

        /**
         * The labels placed on the map, each { id, x, y, html, branchId, styles, isInfoIcon,
         * popupTheme }, x and y being its top-left from the middle of the centre, or, for a label
         * attached to a branch, which then moves with it, from the branch's elbow.  styles is CSS
         * declarations given to the label, such as "color: red; padding: 4px".  isInfoIcon makes
         * the label an icon, which shows the HTML in a popup when clicked, and isn't given styles.
         * popupTheme is that popup's colours: "Light" (the default) or "Dark".
         */
        mindMapLabels: "Array",

        /**
         * CSS declarations given to all the labels but info icons, before each label's own styles,
         * which win over them.
         */
        mindMapLabelStyles: "String",

        /**
         * Where the middle of the centre is, in pixels from the top-left of the map's area, once
         * the map has been moved by dragging its centre.  Until then, the map sits in the middle
         * of its area.
         */
        mindMapCentreLeft: "Number",
        mindMapCentreTop: "Number",

        /**
         * The index of the scheme the main branches' default colours come from (see
         * Ren.MindMapBranches.getColourSchemes), 0 by default.
         */
        colourScheme: "Number",

        moduleCssClass: "String"
    },
    synchronisedOptions: {},

    // A map declared as markup keeps its edits, which the element would otherwise undo on every
    // load (see Ren.VisualisationTypes_HtmlContent).
    persistedProperties: [
        {
            name: "mindMapCentreHtml",
            transform: (html, visualisation) =>
                html === visualisation.declaredMindMapCentreHtml ? undefined : html
        },
        {
            name: "mindMapBranches",
            transform: (branches) => branches?.length ? branches : undefined
        },
        {
            name: "mindMapLabels",
            transform: (labels) => labels?.length ? labels : undefined
        },
        "mindMapLabelStyles",
        "mindMapCentreLeft",
        "mindMapCentreTop",
        {
            name: "colourScheme",
            transform: (colourScheme) => colourScheme ? colourScheme : undefined
        }
    ],
    defaultOptions: {
        visualisationWidth: "60rem",
        visualisationHeight: "40rem",
        popupWidth: "60rem",
        popupHeight: "40rem",
        resizeToFitContentOnLoad: false,
        fillAvailableSpace: true,
        suppressLoadingAnimation: true
    },
    applyNestedHTML: (visualisation, _parameters, html) => {

        if (!html || !html.trim()) return;

        visualisation.mindMapCentreHtml = html.trim();
        visualisation.declaredMindMapCentreHtml = visualisation.mindMapCentreHtml;
    },
    getCreateFunction: () => Ren.CreateMindMap
};
