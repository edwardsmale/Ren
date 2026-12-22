/**
 * A mind map's info icons (see Ren.CreateMindMap): the button each is, and the popup it shows its
 * HTML in.
 */
Ren.MindMapInfoPopups = (map) => {

    const DARK_INFO_POPUP_CLASS_NAME = "ren-mind-map-info-popup--dark";

    const { visualisation } = map;

    // The popup open for each info icon, as { popup, content }, by the icon's label's ID.
    const infoPopups = new Map();

    const showLabelHtml = (htmlElement, label) => {

        // Those made from <ren-*> elements in the HTML being replaced.
        Ren.VisualisationCollection.destroyAllVisualisationsInsideContainer(htmlElement);

        Ren.HtmlUtils.setHTML(htmlElement, label.html ?? "");
        Ren.ShowDataLinks.setUpElements(htmlElement);

        // <ren-*> elements, such as a <ren-pre>, are only made into visualisations by a scan.
        if (htmlElement.querySelector(Ren.VisualisationTypes.tagNames.join(","))) {
            Ren.Messages.Events.reportAddedToDom.notify();
        }
    };

    /**
     * Creates the button an info icon is: an "i" in a circle.
     */
    const createInfoButton = () => {

        const button = Ren.HtmlUtils.create("button")._addClass("ren-mind-map__info-button");
        const icon = Ren.Svg.create("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" });

        button.type = "button";
        button.title = "Show more information";
        button.setAttribute("aria-label", "Show more information");

        Ren.Svg.append(icon, "circle", { cx: 12, cy: 12, r: 11, fill: "currentColor" });
        Ren.Svg.append(icon, "circle", { cx: 12, cy: 7, r: 1.6, fill: "white" });
        Ren.Svg.append(icon, "path", {
            d: "M 12 11 V 17.5",
            stroke: "white",
            "stroke-width": 2.6,
            "stroke-linecap": "round"
        });

        button.appendChild(icon);

        return button;
    };

    /**
     * Shows an info icon's popup, if it is open, in the icon's theme.
     */
    const showInfoPopupTheme = (label) => {

        infoPopups.get(label.id)?.content.closest(".ren-mind-map-info-popup")
            ?.classList.toggle(DARK_INFO_POPUP_CLASS_NAME, label.popupTheme === "Dark");
    };

    /**
     * Shows an info icon's HTML in a popup, bringing the popup to the front where it is open.
     */
    const openInfoPopup = (label) => {

        let content = null;

        const popup = Ren.PopupWindow(
            "ren-mind-map-info-popup",
            (contentContainer) => {

                content = Ren.HtmlUtils.create("div")._addClass("ren-mind-map-info");
                showLabelHtml(content, label);
                contentContainer.appendChild(content);
            },
            "Information",
            {
                width: 680,
                height: 400,
                centred: true,
                popupReuseId: "mind-map-info-" + visualisation.visualisationGuid + "-" + label.id,
                onClose: () => infoPopups.delete(label.id)
            }
        );

        infoPopups.set(label.id, { popup, content });
        showInfoPopupTheme(label);
    };

    /**
     * Gets the element an info icon's popup shows its HTML in, where the popup is open.
     */
    const getInfoPopupContent = (labelId) => infoPopups.get(labelId)?.content;

    const closeInfoPopup = (labelId) => infoPopups.get(labelId)?.popup.closeWindow();

    return {
        createInfoButton,
        showLabelHtml,
        showInfoPopupTheme,
        getInfoPopupContent,
        openInfoPopup,
        closeInfoPopup
    };
};
