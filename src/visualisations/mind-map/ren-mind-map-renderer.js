/**
 * Draws a mind map (see Ren.CreateMindMap): its centre, its branches and their text, and where it
 * sits in its scrolling area.
 */
Ren.MindMapRenderer = (map) => {

    const Branches = Ren.MindMapBranches;

    const CENTRE_OUTLINE_COLOUR = "#9B6FE0";

    const {
        visualisation,
        isEditable,
        viewport,
        surface,
        svg,
        centreElement,
        textElements,
        labelElements,
        getBranches,
        getLabels
    } = map;
    const { getLabelPosition, showLabels } = map.labels;
    const {
        getCentreRadii,
        getTextBox,
        getOutlines,
        getBounds,
        layOutBranches
    } = map.layout;

    // The visualisation's effects reach the branches and the centre's outline, but not the centre's
    // background, which its text is read against.
    const effectsClassName = Ren.VisualisationEffects.EFFECTS_APPLY_CLASS_NAME;

    const mapGroup = Ren.Svg.append(svg, "g", {});
    const branchesGroup = Ren.Svg.append(mapGroup, "g", { "class": effectsClassName });
    const centreBackground = Ren.Svg.append(mapGroup, "ellipse", {
        "class": "ren-mind-map__centre-background"
    });
    const centreOutline = Ren.Svg.append(mapGroup, "ellipse", {
        "class": "ren-mind-map__centre-outline " + effectsClassName,
        stroke: CENTRE_OUTLINE_COLOUR
    });

    let centreHtmlShown = null;

    const showCentre = () => {

        const html = visualisation.mindMapCentreHtml ?? "";

        if (html === centreHtmlShown) return;

        centreHtmlShown = html;
        Ren.HtmlUtils.setHTML(centreElement, html);
        Ren.ShowDataLinks.setUpElements(centreElement);
    };

    /**
     * Makes the text elements match the branches, leaving out those of branches gone.
     */
    const showTexts = (orderedBranches) => {

        const ids = new Set(orderedBranches.map(branch => branch.id));

        textElements.forEach((textElement, id) => {

            if (ids.has(id)) return;

            textElement.remove();
            textElements.delete(id);
        });

        for (let i = 0; i < orderedBranches.length; i++) {

            const branch = orderedBranches[i];
            let textElement = textElements.get(branch.id);

            if (!textElement) {

                textElement = Ren.HtmlUtils.create("div")._addClass("ren-mind-map__branch-text");
                textElement.setAttribute("data-branch-id", branch.id);
                surface.appendChild(textElement);
                textElements.set(branch.id, textElement);
            }

            const depth = Branches.getDepth(getBranches(), branch.id);
            const text = branch.text ?? "";

            if (textElement.textContent !== text) textElement.textContent = text;

            textElement.className = "ren-mind-map__branch-text ren-mind-map__branch-text--depth-" +
                Math.min(depth, 2) + (textElement.classList.contains(map.pickTargetClassName)
                    ? " " + map.pickTargetClassName
                    : "");
            textElement.classList.toggle(map.movingClassName, branch.id === map.movingBranchId);
        }
    };

    const hasSavedPosition = () =>
        Number.isFinite(visualisation.mindMapCentreLeft) &&
        Number.isFinite(visualisation.mindMapCentreTop);

    /**
     * Places the origin, first where the map was moved to, or else so the map sits in the middle of
     * the scrolling area, then where it was, so editing the map moves nothing else on it. Where the
     * map grows past the area's left or top, the origin moves across, scrolling as much, so what is
     * shown stays still.  The area grows to hold the map, and while something is dragged it doesn't
     * move the origin.
     */
    const placeOrigin = (bounds) => {

        const width = bounds.right - bounds.left + map.edgeGap * 2;
        const height = bounds.bottom - bounds.top + map.edgeGap * 2;
        const isFirstPlacing = !map.origin;

        map.lastBounds = bounds;

        if (isFirstPlacing && hasSavedPosition()) {

            // Kept clear of the area's left and top, as the map is moved.
            map.origin = {
                x: Math.max(visualisation.mindMapCentreLeft, map.edgeGap - bounds.left),
                y: Math.max(visualisation.mindMapCentreTop, map.edgeGap - bounds.top)
            };
        }
        else if (isFirstPlacing) {

            const surfaceWidth = Math.max(viewport.clientWidth, width);
            const surfaceHeight = Math.max(viewport.clientHeight, height);

            map.origin = {
                x: Math.round((surfaceWidth - (bounds.right - bounds.left)) / 2 - bounds.left),
                y: Math.round((surfaceHeight - (bounds.bottom - bounds.top)) / 2 - bounds.top)
            };
        }
        else if (!map.isOriginHeld) {

            const shift = {
                x: Math.max(map.edgeGap - (map.origin.x + bounds.left), 0),
                y: Math.max(map.edgeGap - (map.origin.y + bounds.top), 0)
            };

            if (shift.x || shift.y) {

                map.origin = { x: map.origin.x + shift.x, y: map.origin.y + shift.y };

                surface.style.width = (map.surfaceSize.width + shift.x) + "px";
                surface.style.height = (map.surfaceSize.height + shift.y) + "px";

                viewport.scrollLeft += shift.x;
                viewport.scrollTop += shift.y;
            }
        }

        // Only as big as the map: the stylesheet makes it fill the area at least, so scroll bars
        // coming and going as it grows don't change its size in turn.
        map.surfaceSize = {
            width: map.origin.x + bounds.right + map.edgeGap,
            height: map.origin.y + bounds.bottom + map.edgeGap
        };

        surface.style.width = map.surfaceSize.width + "px";
        surface.style.height = map.surfaceSize.height + "px";

        if (isFirstPlacing) {

            viewport.scrollLeft = hasSavedPosition()
                ? 0
                : (viewport.scrollWidth - viewport.clientWidth) / 2;
            viewport.scrollTop = hasSavedPosition()
                ? 0
                : (viewport.scrollHeight - viewport.clientHeight) / 2;
        }
    };

    const drawBranches = (centreRadii, outlines) => {

        branchesGroup.textContent = "";
        svg.setAttribute("width", map.surfaceSize.width);
        svg.setAttribute("height", map.surfaceSize.height);

        mapGroup.setAttribute("transform", "translate(" + map.origin.x + " " + map.origin.y + ")");

        map.layouts.forEach((layout, id) => {

            const branchGroup = Ren.Svg.append(branchesGroup, "g", {
                "class": "ren-mind-map__branch",
                "data-branch-id": id
            });

            branchGroup.style.color = layout.colour;

            if (id === map.movingBranchId) branchGroup.classList.add(map.movingClassName);

            Ren.Svg.append(branchGroup, "path", {
                "class": "ren-mind-map__branch-curve",
                d: outlines.get(id).path
            });

            Ren.Svg.append(branchGroup, "line", {
                "class": "ren-mind-map__branch-line",
                x1: layout.elbow.x,
                y1: layout.elbow.y,
                x2: layout.lineEnd.x,
                y2: layout.lineEnd.y,
                "stroke-width": layout.lineWidth
            });

            if (isEditable) {

                const middle = outlines.get(id).middle;

                Ren.Svg.append(branchGroup, "circle", {
                    "class": "ren-mind-map__bend-handle",
                    cx: middle.x,
                    cy: middle.y,
                    r: 5
                });
            }
        });

        [centreBackground, centreOutline].forEach(ellipse => {

            ellipse.setAttribute("rx", centreRadii.x);
            ellipse.setAttribute("ry", centreRadii.y);
        });
    };

    const placeTexts = () => {

        map.layouts.forEach((layout, id) => {

            const textElement = textElements.get(id);
            const box = getTextBox(layout);

            textElement.style.left = (map.origin.x + box.left) + "px";
            textElement.style.top = (map.origin.y + box.top) + "px";
        });

        const labels = getLabels();

        for (let i = 0; i < labels.length; i++) {

            const labelElement = labelElements.get(labels[i].id);
            const position = getLabelPosition(labels[i]);

            labelElement.style.left = (map.origin.x + position.x) + "px";
            labelElement.style.top = (map.origin.y + position.y) + "px";
        }

        centreElement.style.left = map.origin.x + "px";
        centreElement.style.top = map.origin.y + "px";
    };

    const render = () => {

        // Nothing can be measured until the map is shown, when it is laid out (see
        // Ren.CreateMindMap).
        if (!map.origin && !viewport.clientWidth) return;

        const orderedBranches = Branches.getInDrawingOrder(getBranches());

        showCentre();
        showTexts(orderedBranches);
        showLabels();

        const centreRadii = getCentreRadii();

        map.layouts = layOutBranches(orderedBranches, centreRadii);

        const outlines = getOutlines(centreRadii);

        // Everything is measured by now, as measuring anything once the map is being drawn would
        // have the browser lay the page out again.
        placeOrigin(getBounds(centreRadii, outlines));
        drawBranches(centreRadii, outlines);
        placeTexts();
    };

    return {
        hasSavedPosition,
        render
    };
};
