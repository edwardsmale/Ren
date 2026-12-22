/**
 * A mind map's labels (see Ren.CreateMindMap): their elements, their styles, and where they are,
 * on the map or by the branches they are attached to.
 */
Ren.MindMapLabels = (map) => {

    const {
        visualisation,
        element,
        surface,
        labelElements,
        getLabels
    } = map;
    const { createInfoButton, showLabelHtml, getInfoPopupContent, closeInfoPopup } = map.infoPopups;

    const labelHtmlShown = new Map();

    /**
     * Makes the label elements match the labels, leaving out those of labels gone.
     */
    const showLabels = () => {

        const labels = getLabels();
        const ids = new Set(labels.map(label => label.id));

        labelElements.forEach((labelElement, id) => {

            if (ids.has(id)) return;

            labelElement.remove();
            labelElements.delete(id);
            labelHtmlShown.delete(id);
            closeInfoPopup(id);
        });

        for (let i = 0; i < labels.length; i++) {

            const label = labels[i];
            let labelElement = labelElements.get(label.id);

            if (!labelElement) {

                labelElement = Ren.HtmlUtils.create("div")._addClass(
                    label.isInfoIcon ? "ren-mind-map__info-icon" : "ren-mind-map__label"
                );

                if (label.isInfoIcon) labelElement.appendChild(createInfoButton());

                labelElement.setAttribute("data-label-id", label.id);
                surface.appendChild(labelElement);
                labelElements.set(label.id, labelElement);
            }

            labelElement.classList.toggle(map.movingClassName, label.id === map.attachingLabelId);

            if (labelHtmlShown.get(label.id) !== (label.html ?? "")) {

                labelHtmlShown.set(label.id, label.html ?? "");

                // An info icon's HTML shows in its popup, if that is open.
                const htmlElement = label.isInfoIcon
                    ? getInfoPopupContent(label.id)
                    : labelElement;

                if (htmlElement) showLabelHtml(htmlElement, label);
            }
        }

        showLabelStyles(labels);
    };

    // The labels' styles, in a stylesheet scoped to the map by its visualisation's GUID, which is
    // removed with the visualisation.
    const labelStylesheet = Ren.DynamicStylesheets
        .setupDynamicStylesheet(visualisation.visualisationGuid, "mind-map-label-styles");

    element.classList.add(visualisation.visualisationGuid);

    // Styles entered can't close their rule and start another.
    const getDeclarations = (styles) => (styles ?? "").replace(/[{}]/g, "");

    /**
     * Gives the labels the map's styles for all of them, then each label its own, whose rule's
     * selector is more specific, so they win over them.
     */
    const showLabelStyles = (labels) => {

        const rules = [];
        const allLabelStyles = getDeclarations(visualisation.mindMapLabelStyles);

        if (allLabelStyles) rules.push(".ren-mind-map__label { " + allLabelStyles + " }");

        for (let index = 0; index < labels.length; index++) {

            const styles = getDeclarations(labels[index].styles);

            if (!styles) continue;

            rules.push(
                ".ren-mind-map__label[data-label-id=\"" + CSS.escape(labels[index].id) + "\"] { " +
                styles + " }"
            );
        }

        labelStylesheet.updateIfChanged(rules);
    };

    // --- Labels attached to branches ---

    const getAttachedLabels = (branchId) => getLabels().filter(label => label.branchId === branchId);

    /**
     * Gets the point a label's position is from: its branch's elbow, or the middle of the centre.
     */
    const getLabelOrigin = (label) => {

        const layout = label.branchId ? map.layouts.get(label.branchId) : null;

        return layout ? layout.elbow : { x: 0, y: 0 };
    };

    /**
     * Gets a label's top-left on the map.
     */
    const getLabelPosition = (label) => {

        const labelOrigin = getLabelOrigin(label);

        return {
            x: labelOrigin.x + (Number(label.x) || 0),
            y: labelOrigin.y + (Number(label.y) || 0)
        };
    };

    /**
     * Gets the box a label is in on the map.
     */
    const getLabelBox = (label) => {

        const labelElement = labelElements.get(label.id);
        const position = getLabelPosition(label);

        return {
            left: position.x,
            top: position.y,
            width: labelElement.offsetWidth,
            height: labelElement.offsetHeight
        };
    };

    /**
     * Puts a label's top-left at a point on the map.
     */
    const setLabelPosition = (label, position) => {

        const labelOrigin = getLabelOrigin(label);

        label.x = Math.round(position.x - labelOrigin.x);
        label.y = Math.round(position.y - labelOrigin.y);
    };

    /**
     * Attaches a label to a branch, or detaches it where branchId is null, leaving it where it is.
     */
    const attachLabel = (label, branchId) => {

        const position = getLabelPosition(label);

        if (branchId) {
            label.branchId = branchId;
        }
        else {

            delete label.branchId;
        }

        setLabelPosition(label, position);
    };

    /**
     * Turns a label round its branch's elbow, as the branch turns round, so it stays on the same
     * side of the branch's text.
     */
    const mirrorLabel = (label) => {

        label.x = -(Number(label.x) || 0) - labelElements.get(label.id).offsetWidth;
    };

    return {
        getAttachedLabels,
        getLabelPosition,
        getLabelBox,
        setLabelPosition,
        attachLabel,
        mirrorLabel,
        showLabels
    };
};
