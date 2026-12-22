/**
 * Draws a mind map: a centre showing HTML, with branches coming off it that branch again, each with
 * its text sitting on a flat line, and labels showing HTML placed anywhere on the map.  Main
 * branches are thickest and flare out of the centre, and each level is thinner than the one it
 * comes off.  The map scrolls where it is bigger than its visualisation.  Unless the report is
 * downloaded, everything is edited on the page.  Each part's context menu edits its text, adds
 * branches to it, colours it, shapes its curve, points it left or right, moves it onto another
 * parent, sets a label's styles, or removes it.  Dragging a branch's text moves its elbow, with the
 * branches off it, dragging the handle halfway along its curve bends it, dragging a label moves it,
 * and dragging the centre moves the whole map.  A label let go just above or below a branch's text,
 * or attached to it from its menu, moves with that branch, until it is let go a long way from it.
 * Double-clicking a branch, a label or the centre edits it.  An info icon is a label that shows an
 * icon in place of its HTML, which clicking the icon shows in a popup.  It is moved and attached as
 * any other label is.
 */
Ren.CreateMindMap = (_tabularData, visualisation) => {

    const Geometry = Ren.MindMapGeometry;
    const Branches = Ren.MindMapBranches;

    // The space kept clear around the map, inside its scrolling area, which it can be moved up to.
    // The area scrolls only when the map comes closer to its edge than this.
    const EDGE_GAP = 8;

    // How far the mouse must move before a press on a branch or label drags it.
    const DRAG_THRESHOLD = 3;

    // How near a dragged label must come to a branch's text, from above it and from below it, to
    // be attached to that branch when let go.
    const ATTACH_DISTANCE_ABOVE = 8;
    const ATTACH_DISTANCE_BELOW = 16;

    // How far from its branch's text an attached label must be let go to be detached.
    const DETACH_DISTANCE = 150;

    // The space between a branch's text and the ends of its flat line, and its shortest line.
    const TEXT_INSET = 8;
    const MIN_LINE_LENGTH = 40;

    // The space between the centre's content and its outline, and its smallest radii.
    const CENTRE_PADDING_X = 28;
    const CENTRE_PADDING_Y = 18;
    const MIN_CENTRE_RADIUS_X = 70;
    const MIN_CENTRE_RADIUS_Y = 40;

    const CENTRE_OUTLINE_COLOUR = "#9B6FE0";

    // The angles new main branches are put at in turn, clockwise from the right, in degrees.
    const NEW_MAIN_BRANCH_ANGLES = [-35, 35, 145, 215, -70, 70, 110, 250];

    const PICKING_CLASS_NAME = "ren-mind-map--picking";
    const PICK_TARGET_CLASS_NAME = "ren-mind-map__pick-target";
    const MOVING_CLASS_NAME = "ren-mind-map__moving";
    const DARK_INFO_POPUP_CLASS_NAME = "ren-mind-map-info-popup--dark";

    const CENTRE_SELECTOR = ".ren-mind-map__centre, .ren-mind-map__centre-outline";

    // Downloaded reports cannot save their settings back, so there would be nothing to keep an
    // edit.
    const isEditable = !Ren.UrlContext.isDownloadedReport();

    const element = Ren.HtmlUtils.create("div")._addClass("ren-mind-map", "qa-ren-mind-map");
    // Scrolls the map where it is bigger than the visualisation, with the hint held below it.
    const viewport = Ren.HtmlUtils.create("div")._addClass("ren-mind-map__viewport");
    const surface = Ren.HtmlUtils.create("div")._addClass("ren-mind-map__surface");
    const svg = Ren.Svg.create("svg", { "class": "ren-mind-map__branches" });
    const centreElement = Ren.HtmlUtils.create("div")._addClass("ren-mind-map__centre");
    const hintElement = Ren.HtmlUtils.create("div")._addClass("ren-mind-map__hint");

    surface.appendChild(svg);
    surface.appendChild(centreElement);
    viewport.appendChild(surface);
    element.appendChild(viewport);
    element.appendChild(hintElement);

    if (!isEditable) element.classList.add("ren-mind-map--read-only");

    if (visualisation.moduleCssClass) element._addClass(visualisation.moduleCssClass);

    // The text elements of the branches, and the labels' elements, by ID, kept between renders.
    const textElements = new Map();
    const labelElements = new Map();
    const labelHtmlShown = new Map();

    // The popup open for each info icon, as { popup, content }, by the icon's label's ID.
    const infoPopups = new Map();

    let centreHtmlShown = null;

    // Where the map's origin is on the surface, and the surface's size.
    let origin = null;
    let surfaceSize = { width: 0, height: 0 };

    // The box around everything on the map, from the last render.
    let lastBounds = null;

    // While something is dragged, the origin stays put, so what is dragged stays under the mouse.
    let isOriginHeld = false;

    // The layout of each branch from the last render, by ID.
    let layouts = new Map();

    // The outline of each branch from the last render, by ID (see getOutline).
    let outlines = new Map();

    // Whether the last render turned any branches round with their parents (see layOutBranches).
    let hasMirrored = false;

    // The branch being moved onto another parent, whose new parent is being picked.
    let movingBranchId = null;

    // The label being attached to a branch, whose branch is being picked.
    let attachingLabelId = null;

    const isPicking = () => movingBranchId !== null || attachingLabelId !== null;

    // What was last right-clicked, and where on the map.
    let menuTarget = { kind: "map", point: { x: 0, y: 0 } };

    const getBranches = () => {

        if (!Array.isArray(visualisation.mindMapBranches)) visualisation.mindMapBranches = [];

        return visualisation.mindMapBranches;
    };

    const getLabels = () => {

        if (!Array.isArray(visualisation.mindMapLabels)) visualisation.mindMapLabels = [];

        return visualisation.mindMapLabels;
    };

    const getLabel = (id) => getLabels().find(label => label.id === id) ?? null;

    const createId = (prefix) => Ren.RandomUtils.generateRandomClassName(prefix);

    const notifyChanged = () => Ren.Messages.Events.visualisationSettingsChanged.notify(visualisation);

    // --- Rendering ---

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
                Math.min(depth, 2) + (textElement.classList.contains(PICK_TARGET_CLASS_NAME)
                    ? " " + PICK_TARGET_CLASS_NAME
                    : "");
            textElement.classList.toggle(MOVING_CLASS_NAME, branch.id === movingBranchId);
        }
    };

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
            infoPopups.get(id)?.popup.closeWindow();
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

            labelElement.classList.toggle(MOVING_CLASS_NAME, label.id === attachingLabelId);

            if (labelHtmlShown.get(label.id) !== (label.html ?? "")) {

                labelHtmlShown.set(label.id, label.html ?? "");

                // An info icon's HTML shows in its popup, if that is open.
                const htmlElement = label.isInfoIcon
                    ? infoPopups.get(label.id)?.content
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

    // A label attached to a branch has its x and y from that branch's elbow, so it moves with
    // the branch.  One whose branch has gone is left where it would be from the centre.

    const getAttachedLabels = (branchId) => getLabels().filter(label => label.branchId === branchId);

    /**
     * Gets the point a label's position is from: its branch's elbow, or the middle of the centre.
     */
    const getLabelOrigin = (label) => {

        const layout = label.branchId ? layouts.get(label.branchId) : null;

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

    /**
     * Works out where each branch goes, from its parent's line's end, or the centre's outline.
     */
    const layOutBranches = (orderedBranches, centreRadii) => {

        const branches = getBranches();
        const newLayouts = new Map();

        hasMirrored = false;

        for (let i = 0; i < orderedBranches.length; i++) {

            const branch = orderedBranches[i];
            const parentLayout = branch.parentId ? newLayouts.get(branch.parentId) : null;
            const attachPoint = parentLayout ? parentLayout.lineEnd : { x: 0, y: 0 };
            const elbow = {
                x: attachPoint.x + (Number(branch.x) || 0),
                y: attachPoint.y + (Number(branch.y) || 0)
            };

            let start;
            let startDirection;

            if (parentLayout) {

                start = attachPoint;
                startDirection = { x: parentLayout.side, y: 0 };
            }
            else {

                const edge = Geometry.getEllipseEdgePoint(centreRadii.x, centreRadii.y, elbow);
                const length = Math.hypot(edge.x, edge.y) || 1;

                start = edge;
                startDirection = { x: edge.x / length, y: edge.y / length };
            }

            const side = branch.side === "Left" ? -1
                : branch.side === "Right" ? 1
                    : elbow.x >= start.x ? 1 : -1;

            // A branch whose line has turned round, being dragged across to the other side of its
            // parent, say, takes its branches round with it.  Each of them then turns round in
            // turn, taking its own branches round.
            const previousSide = layouts.get(branch.id)?.side;

            if (previousSide !== undefined && previousSide !== side) {

                Branches.getChildren(branches, branch.id).forEach(Branches.mirror);
                getAttachedLabels(branch.id).forEach(mirrorLabel);
                hasMirrored = true;
            }

            const textElement = textElements.get(branch.id);
            const textWidth = textElement.offsetWidth;
            const lineLength = Math.max(textWidth + TEXT_INSET * 2, MIN_LINE_LENGTH);
            const depth = parentLayout ? parentLayout.depth + 1 : 0;

            newLayouts.set(branch.id, {
                branch,
                depth,
                start,
                startDirection,
                elbow,
                side,
                attachPoint,
                lineEnd: { x: elbow.x + side * lineLength, y: elbow.y },
                lineWidth: Geometry.getLineWidth(depth),
                colour: branch.colour || parentLayout?.colour || Branches.getColour(branches, branch.id),
                textWidth,
                textHeight: textElement.offsetHeight
            });
        }

        return newLayouts;
    };

    const getCurve = (layout, bend) => Geometry.getCurve(
        layout.start,
        layout.startDirection,
        layout.elbow,
        layout.side,
        layout.branch.curve,
        bend
    );

    /**
     * Gets a branch's outline, as { path, points, middle, drawnFrom }, middle being the middle of
     * its curve: the last render's where it would be the same, as working it out is slow and
     * dragging a branch changes few of them.
     */
    const getOutline = (id, layout, centreRadii) => {

        const curve = getCurve(layout, Number(layout.branch.bend) || 0);
        const startWidth = Geometry.getStartWidth(layout.depth);
        const centre = layout.depth === 0 ? centreRadii : null;

        const drawnFrom = [
            curve.start.x,
            curve.start.y,
            curve.control1.x,
            curve.control1.y,
            curve.control2.x,
            curve.control2.y,
            curve.end.x,
            curve.end.y,
            startWidth,
            layout.lineWidth,
            centre?.x,
            centre?.y
        ];

        const last = outlines.get(id);

        if (last && last.drawnFrom.every((value, index) => value === drawnFrom[index])) return last;

        return {
            ...Geometry.getTaperedOutline(curve, startWidth, layout.lineWidth, centre),
            middle: curve.middle,
            drawnFrom
        };
    };

    /**
     * Gets the outline of each branch, by ID.
     */
    const getOutlines = (centreRadii) => {

        const newOutlines = new Map();

        layouts.forEach((layout, id) => newOutlines.set(id, getOutline(id, layout, centreRadii)));

        outlines = newOutlines;

        return outlines;
    };

    /**
     * Gets the box around everything on the map, in its own coordinates.
     */
    const getBounds = (centreRadii, branchOutlines) => {

        const bounds = {
            left: -centreRadii.x,
            top: -centreRadii.y,
            right: centreRadii.x,
            bottom: centreRadii.y
        };

        const include = (x, y) => {

            bounds.left = Math.min(bounds.left, x);
            bounds.top = Math.min(bounds.top, y);
            bounds.right = Math.max(bounds.right, x);
            bounds.bottom = Math.max(bounds.bottom, y);
        };

        layouts.forEach(layout => {

            include(layout.lineEnd.x, layout.lineEnd.y);
            include(layout.elbow.x, layout.elbow.y - layout.textHeight - layout.lineWidth);
        });

        branchOutlines.forEach(outline => outline.points.forEach(point => include(point.x, point.y)));

        const labels = getLabels();

        for (let i = 0; i < labels.length; i++) {

            const box = getLabelBox(labels[i]);

            include(box.left, box.top);
            include(box.left + box.width, box.top + box.height);
        }

        return bounds;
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

        const width = bounds.right - bounds.left + EDGE_GAP * 2;
        const height = bounds.bottom - bounds.top + EDGE_GAP * 2;
        const isFirstPlacing = !origin;

        lastBounds = bounds;

        if (isFirstPlacing && hasSavedPosition()) {

            // Kept clear of the area's left and top, as the map is moved.
            origin = {
                x: Math.max(visualisation.mindMapCentreLeft, EDGE_GAP - bounds.left),
                y: Math.max(visualisation.mindMapCentreTop, EDGE_GAP - bounds.top)
            };
        }
        else if (isFirstPlacing) {

            const surfaceWidth = Math.max(viewport.clientWidth, width);
            const surfaceHeight = Math.max(viewport.clientHeight, height);

            origin = {
                x: Math.round((surfaceWidth - (bounds.right - bounds.left)) / 2 - bounds.left),
                y: Math.round((surfaceHeight - (bounds.bottom - bounds.top)) / 2 - bounds.top)
            };
        }
        else if (!isOriginHeld) {

            const shift = {
                x: Math.max(EDGE_GAP - (origin.x + bounds.left), 0),
                y: Math.max(EDGE_GAP - (origin.y + bounds.top), 0)
            };

            if (shift.x || shift.y) {

                origin = { x: origin.x + shift.x, y: origin.y + shift.y };

                surface.style.width = (surfaceSize.width + shift.x) + "px";
                surface.style.height = (surfaceSize.height + shift.y) + "px";

                viewport.scrollLeft += shift.x;
                viewport.scrollTop += shift.y;
            }
        }

        // Only as big as the map: the stylesheet makes it fill the area at least, so scroll bars
        // coming and going as it grows don't change its size in turn.
        surfaceSize = {
            width: origin.x + bounds.right + EDGE_GAP,
            height: origin.y + bounds.bottom + EDGE_GAP
        };

        surface.style.width = surfaceSize.width + "px";
        surface.style.height = surfaceSize.height + "px";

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

        svg.textContent = "";
        svg.setAttribute("width", surfaceSize.width);
        svg.setAttribute("height", surfaceSize.height);

        const group = Ren.Svg.create("g", {
            transform: "translate(" + origin.x + " " + origin.y + ")"
        });

        layouts.forEach((layout, id) => {

            const branchGroup = Ren.Svg.append(group, "g", {
                "class": "ren-mind-map__branch",
                "data-branch-id": id
            });

            branchGroup.style.color = layout.colour;

            if (id === movingBranchId) branchGroup.classList.add(MOVING_CLASS_NAME);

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

        Ren.Svg.append(group, "ellipse", {
            "class": "ren-mind-map__centre-outline",
            cx: 0,
            cy: 0,
            rx: centreRadii.x,
            ry: centreRadii.y,
            stroke: CENTRE_OUTLINE_COLOUR
        });

        svg.appendChild(group);
    };

    /**
     * Gets the box a branch's text is in on the map, sitting on its flat line.
     */
    const getTextBox = (layout) => ({
        left: Math.min(layout.elbow.x, layout.lineEnd.x) + TEXT_INSET,
        top: layout.elbow.y - layout.lineWidth / 2 - 1 - layout.textHeight,
        width: layout.textWidth,
        height: layout.textHeight
    });

    const placeTexts = () => {

        layouts.forEach((layout, id) => {

            const textElement = textElements.get(id);
            const box = getTextBox(layout);

            textElement.style.left = (origin.x + box.left) + "px";
            textElement.style.top = (origin.y + box.top) + "px";
        });

        const labels = getLabels();

        for (let i = 0; i < labels.length; i++) {

            const labelElement = labelElements.get(labels[i].id);
            const position = getLabelPosition(labels[i]);

            labelElement.style.left = (origin.x + position.x) + "px";
            labelElement.style.top = (origin.y + position.y) + "px";
        }

        centreElement.style.left = origin.x + "px";
        centreElement.style.top = origin.y + "px";
    };

    const getCentreRadii = () => ({
        x: Math.max(centreElement.offsetWidth / 2 + CENTRE_PADDING_X, MIN_CENTRE_RADIUS_X),
        y: Math.max(centreElement.offsetHeight / 2 + CENTRE_PADDING_Y, MIN_CENTRE_RADIUS_Y)
    });

    const render = () => {

        // Nothing can be measured until the map is shown, when it is laid out (see the
        // ResizeObserver below).
        if (!origin && !viewport.clientWidth) return;

        const orderedBranches = Branches.getInDrawingOrder(getBranches());

        showCentre();
        showTexts(orderedBranches);
        showLabels();

        const centreRadii = getCentreRadii();

        layouts = layOutBranches(orderedBranches, centreRadii);

        const outlines = getOutlines(centreRadii);

        // Everything is measured by now, as measuring anything once the map is being drawn would
        // have the browser lay the page out again.
        placeOrigin(getBounds(centreRadii, outlines));
        drawBranches(centreRadii, outlines);
        placeTexts();
    };

    // --- Editing ---

    const change = () => {

        render();
        notifyChanged();
    };

    // How much bigger the map is on screen than it is laid out, as in a zoomed popup.
    const getScale = (surfaceRect) =>
        surface.offsetWidth ? surfaceRect.width / surface.offsetWidth : 1;

    /**
     * Gets the point on the map under the mouse.
     */
    const getMapPoint = (clientX, clientY) => {

        const rect = surface.getBoundingClientRect();
        const scale = getScale(rect);

        return {
            x: (clientX - rect.left) / scale - origin.x,
            y: (clientY - rect.top) / scale - origin.y
        };
    };

    /**
     * Opens an editor of a single line of text.  setText is given the text entered, trimmed,
     * before the change is saved.
     */
    const openTextEditor = (title, text, setText) => {

        Ren.CreateOkCancelTextEditorPopupWindow(
            title,
            (value) => {

                setText(value.trim());
                change();
            },
            {
                initialText: text ?? "",
                multiline: false,
                width: 400,
                height: 110
            }
        );
    };

    /**
     * Opens an editor of HTML.  setHtml is given the HTML entered, before the change is saved.
     */
    const openHtmlEditor = (title, html, setHtml, options) => {

        Ren.CreateTextEditorPopupWindow(
            title,
            html ?? "",
            (value) => {

                setHtml(value);
                change();
            },
            {
                width: 640,
                height: 320,
                ...options
            }
        );
    };

    const openBranchTextEditor = (branch) =>
        openTextEditor("Branch text", branch.text, (text) => { branch.text = text; });

    const openCentreEditor = () => openHtmlEditor(
        "Edit centre",
        visualisation.mindMapCentreHtml,
        (html) => { visualisation.mindMapCentreHtml = html; }
    );

    /**
     * Opens a label's editor.  afterEdit, if given, is called once its HTML is shown, before the
     * change is saved.
     */
    const openLabelEditor = (label, afterEdit) => {

        openHtmlEditor(
            label.isInfoIcon ? "Edit information" : "Edit label",
            label.html,
            (html) => {

                label.html = html;

                if (!afterEdit) return;

                render();
                afterEdit();
            },
            label.isInfoIcon ? {
                label: "HTML to show in the popup.  Paste an image to embed it.",
                allowPastedImages: true
            } : null
        );
    };

    /**
     * Opens an editor of styles: CSS declarations, such as "color: red; padding: 4px", which are
     * given to the styles property of what has them, or taken from it where none are entered.
     */
    const openStylesEditor = (title, owner, propertyName) => {

        openTextEditor(title, owner[propertyName], (styles) => {

            if (styles) {
                owner[propertyName] = styles;
            }
            else {

                delete owner[propertyName];
            }
        });
    };

    /**
     * Adds a branch off another, or off the centre where parent is null, and opens its text's
     * editor.  A main branch goes at the point given, or else at the next of the angles around the
     * centre; another branch goes beside its parent's line's end, its siblings alternating above
     * and below.
     */
    const addBranch = (parent, point) => {

        const branches = getBranches();
        const siblings = Branches.getChildren(branches, parent?.id ?? null);
        let position;

        if (parent) {

            const side = layouts.get(parent.id)?.side ?? 1;
            const count = siblings.length;
            const step = 40 + 36 * Math.floor(count / 2);

            position = { x: side * 36, y: count % 2 === 0 ? -step : step };
        }
        else if (point) {

            position = { x: Math.round(point.x), y: Math.round(point.y) };
        }
        else {

            const centreRadii = getCentreRadii();
            const angle = NEW_MAIN_BRANCH_ANGLES[siblings.length % NEW_MAIN_BRANCH_ANGLES.length] *
                Math.PI / 180;

            position = {
                x: Math.round(Math.cos(angle) * (centreRadii.x + 140)),
                y: Math.round(Math.sin(angle) * (centreRadii.y + 110))
            };
        }

        const branch = {
            id: createId("branch"),
            parentId: parent?.id ?? null,
            text: "New branch",
            x: position.x,
            y: position.y
        };

        branches.push(branch);
        change();

        openBranchTextEditor(branch);
    };

    // What a new label, or a new info icon, has besides its ID and position.
    const getNewLabelContent = (isInfoIcon) => isInfoIcon
        ? { html: "", isInfoIcon: true }
        : { html: "Label" };

    const addLabel = (point, isInfoIcon) => {

        const label = {
            id: createId("label"),
            x: Math.round(point.x),
            y: Math.round(point.y),
            ...getNewLabelContent(isInfoIcon)
        };

        getLabels().push(label);
        change();

        openLabelEditor(label);
    };

    // The space between a label added to a branch and its text, or the label above which it goes.
    const BRANCH_LABEL_GAP = 2;

    /**
     * Puts a label attached to a branch just above the branch's text, lined up with its left, and
     * above any other labels of the branch already there.
     */
    const placeAboveBranchText = (label) => {

        const layout = layouts.get(label.branchId);

        if (!layout) return;

        const box = getTextBox(layout);
        const { width, height } = getLabelBox(label);

        let top = box.top;

        getAttachedLabels(label.branchId)
            .filter(other => other !== label)
            .forEach(other => {

                const otherBox = getLabelBox(other);

                // Only those beside the text, above it or overlapping it.
                const isBeside = otherBox.left < box.left + width &&
                    otherBox.left + otherBox.width > box.left;

                if (!isBeside || otherBox.top >= box.top + box.height) return;

                top = Math.min(top, otherBox.top);
            });

        setLabelPosition(label, {
            x: box.left,
            y: top - BRANCH_LABEL_GAP - height
        });
    };

    /**
     * Adds a label, or an info icon, attached to a branch, above its text, and opens its editor.  A
     * label is put there again once its HTML is entered, as that sets its size.
     */
    const addBranchLabel = (branch, isInfoIcon) => {

        const label = {
            id: createId("label"),
            branchId: branch.id,
            x: 0,
            y: 0,
            ...getNewLabelContent(isInfoIcon)
        };

        getLabels().push(label);
        render();
        placeAboveBranchText(label);
        change();

        openLabelEditor(label, isInfoIcon ? null : () => placeAboveBranchText(label));
    };

    const removeBranch = (branch) => {

        const remove = () => {

            const removedIds = new Set([branch.id, ...Branches.getDescendantIds(getBranches(), branch.id)]);

            getLabels()
                .filter(label => removedIds.has(label.branchId))
                .forEach(label => attachLabel(label, null));

            visualisation.mindMapBranches = Branches.remove(getBranches(), branch.id);
            change();
        };

        if (!Branches.getChildren(getBranches(), branch.id).length) {

            remove();
            return;
        }

        Ren.PopupConfirm(
            "Remove this branch and the branches off it?",
            "Remove branch",
            remove
        );
    };

    const removeLabel = (label) => {

        visualisation.mindMapLabels = getLabels().filter(other => other !== label);
        change();
    };

    // --- Colours ---

    const colourPickerGroupPrefix = "mind-map-" + visualisation.visualisationGuid + "-";

    const openColourPicker = (branch) => {

        Ren.Messages.Requests.colourPickerWindow.notify(
            colourPickerGroupPrefix + branch.id,
            "Branch colour",
            Branches.getColour(getBranches(), branch.id),
            textElements.get(branch.id) ?? element
        );
    };

    if (isEditable) {

        // Not tagged with the owner of any popup window being built, so it outlives one.
        Ren.Messages.withOwner(null, () => {

            Ren.Messages.Events.colourPicked.handle((colourPickerGroup, colour) => {

                if (visualisation.isDestroyed) return false;

                if (!colourPickerGroup?.startsWith(colourPickerGroupPrefix)) return;

                const branch = Branches.getById(
                    getBranches(),
                    colourPickerGroup.substring(colourPickerGroupPrefix.length)
                );

                if (!branch) return;

                branch.colour = colour;
                change();
            });
        });
    }

    // --- Moving a branch onto another parent ---

    /**
     * Gets what the mouse is over that can be picked as a branch's new parent: { id } of a branch,
     * { id: null } for the centre, or null.
     */
    const getPickTarget = (target) => {

        if (!(target instanceof Element)) return null;

        const branchElement = target.closest("[data-branch-id]");

        if (branchElement && element.contains(branchElement)) {
            return { id: branchElement.getAttribute("data-branch-id") };
        }

        if (target.closest(CENTRE_SELECTOR)) {
            return { id: null };
        }

        return null;
    };

    const clearPickTargets = () => {

        element.querySelectorAll("." + PICK_TARGET_CLASS_NAME)
            .forEach(pickTarget => pickTarget.classList.remove(PICK_TARGET_CLASS_NAME));
    };

    const showBranchAsPickTarget = (branchId) => {

        element.querySelectorAll("[data-branch-id='" + CSS.escape(branchId) + "']")
            .forEach(branchElement => branchElement.classList.add(PICK_TARGET_CLASS_NAME));
    };

    const showPickTarget = (pickTarget) => {

        clearPickTargets();

        if (!pickTarget) return;

        if (attachingLabelId !== null ? pickTarget.id === null
            : !Branches.canMove(getBranches(), movingBranchId, pickTarget.id)) {

            return;
        }

        if (pickTarget.id === null) {

            centreElement.classList.add(PICK_TARGET_CLASS_NAME);
            return;
        }

        showBranchAsPickTarget(pickTarget.id);
    };

    const stopPicking = () => {

        movingBranchId = null;
        attachingLabelId = null;
        element.classList.remove(PICKING_CLASS_NAME);
        clearPickTargets();
        document.removeEventListener("keydown", pickingKeyDownHandler, true);
        document.removeEventListener("mousedown", pickingMouseDownHandler, true);
        render();
    };

    const pickingKeyDownHandler = (e) => {

        if (e.key !== "Escape") return;

        e.stopPropagation();
        stopPicking();
    };

    // A press anywhere off the map gives up picking.
    const pickingMouseDownHandler = (e) => {

        if (!element.contains(e.target)) stopPicking();
    };

    /**
     * Moves a branch onto another parent, or onto the centre where newParentId is null, leaving
     * its elbow where it is on the map.
     */
    const moveBranch = (branch, newParentId) => {

        const layout = layouts.get(branch.id);
        const newAttachPoint = newParentId ? layouts.get(newParentId).lineEnd : { x: 0, y: 0 };

        branch.parentId = newParentId;
        branch.x = Math.round(layout.elbow.x - newAttachPoint.x);
        branch.y = Math.round(layout.elbow.y - newAttachPoint.y);
    };

    const startPicking = (hint) => {

        hintElement.textContent = hint + "  Esc cancels.";
        element.classList.add(PICKING_CLASS_NAME);
        document.addEventListener("keydown", pickingKeyDownHandler, true);
        document.addEventListener("mousedown", pickingMouseDownHandler, true);
        render();
    };

    const startMoving = (branch) => {

        movingBranchId = branch.id;
        startPicking("Click the branch to move \"" + (branch.text ?? "") + "\" onto, or the centre.");
    };

    const startAttaching = (label) => {

        attachingLabelId = label.id;
        startPicking("Click the branch to attach the " + (label.isInfoIcon ? "icon" : "label") + " to.");
    };

    // --- Dragging ---

    // Whether the click about to come is from letting go of a drag.
    let isClickFromDrag = false;

    /**
     * Follows the mouse from a press until it is let go, once it has moved far enough to be a
     * drag, holding the origin still meanwhile.  onEnd, if given, is called as it is let go,
     * before the change is saved.
     */
    const startDrag = (downEvent, onMove, onEnd) => {

        const startX = downEvent.clientX;
        const startY = downEvent.clientY;
        let isDragging = false;

        const mouseMoveHandler = (e) => {

            if (!isDragging) {

                if (Math.abs(e.clientX - startX) < DRAG_THRESHOLD &&
                    Math.abs(e.clientY - startY) < DRAG_THRESHOLD) {

                    return;
                }

                isDragging = true;
                isOriginHeld = true;
                element.classList.add("ren-mind-map--dragging");
            }

            e.preventDefault();
            onMove(getMapPoint(e.clientX, e.clientY), e);
            render();
        };

        const mouseUpHandler = () => {

            document.removeEventListener("mousemove", mouseMoveHandler);
            document.removeEventListener("mouseup", mouseUpHandler);

            if (!isDragging) return;

            isClickFromDrag = true;
            setTimeout(() => { isClickFromDrag = false; }, 0);

            onEnd?.();

            isOriginHeld = false;
            element.classList.remove("ren-mind-map--dragging");
            change();
        };

        document.addEventListener("mousemove", mouseMoveHandler);
        document.addEventListener("mouseup", mouseUpHandler);
    };

    const startBranchDrag = (e, branch) => {

        const from = getMapPoint(e.clientX, e.clientY);
        const startPosition = { x: Number(branch.x) || 0, y: Number(branch.y) || 0 };

        startDrag(e, (point) => {

            branch.x = Math.round(startPosition.x + point.x - from.x);
            branch.y = Math.round(startPosition.y + point.y - from.y);
        });
    };

    const startBendDrag = (e, branch) => {

        startDrag(e, (point) => {

            const layout = layouts.get(branch.id);

            branch.bend = Math.round(Geometry.getBendThrough(getCurve(layout, 0), point));
        });
    };

    /**
     * Gets the branch a label is near enough to be attached to: one whose text it overlaps across,
     * and comes within ATTACH_DISTANCE_ABOVE of from above, or ATTACH_DISTANCE_BELOW of from
     * below, or overlaps.  The nearest is taken, or null where there is none.
     */
    const getBranchNear = (label) => {

        const labelBox = getLabelBox(label);
        const right = labelBox.left + labelBox.width;
        const bottom = labelBox.top + labelBox.height;

        let nearest = null;
        let nearestDistance = Infinity;

        layouts.forEach((layout, id) => {

            const box = getTextBox(layout);

            if (labelBox.left >= box.left + box.width || right <= box.left) return;

            // How far above the text the label's bottom is, and below it its top.
            const gapAbove = box.top - bottom;
            const gapBelow = labelBox.top - (box.top + box.height);

            if (gapAbove > ATTACH_DISTANCE_ABOVE || gapBelow > ATTACH_DISTANCE_BELOW) return;

            const distance = Math.max(gapAbove, gapBelow, 0);

            if (distance < nearestDistance) {

                nearest = id;
                nearestDistance = distance;
            }
        });

        return nearest ? Branches.getById(getBranches(), nearest) : null;
    };

    /**
     * Gets how far a label is from its branch's text, edge to edge, or 0 where they overlap.
     */
    const getDistanceFromBranch = (label) => {

        const layout = layouts.get(label.branchId);

        if (!layout) return Infinity;

        const labelBox = getLabelBox(label);
        const box = getTextBox(layout);

        const gapAcross = Math.max(
            box.left - (labelBox.left + labelBox.width),
            labelBox.left - (box.left + box.width),
            0
        );

        const gapDown = Math.max(
            box.top - (labelBox.top + labelBox.height),
            labelBox.top - (box.top + box.height),
            0
        );

        return Math.hypot(gapAcross, gapDown);
    };

    const showAttachTarget = (branch) => {

        clearPickTargets();

        if (branch) showBranchAsPickTarget(branch.id);
    };

    /**
     * Drags a label, attaching it to the branch whose text it is let go near (see getBranchNear),
     * which is shown as it is dragged.  Let go further than DETACH_DISTANCE from the text of the
     * branch it is attached to, it is detached.
     */
    const startLabelDrag = (e, label) => {

        const from = getMapPoint(e.clientX, e.clientY);
        const startPosition = getLabelPosition(label);

        startDrag(
            e,
            (point) => {

                setLabelPosition(label, {
                    x: startPosition.x + point.x - from.x,
                    y: startPosition.y + point.y - from.y
                });

                showAttachTarget(getBranchNear(label));
            },
            () => {

                clearPickTargets();

                const branch = getBranchNear(label);

                if (branch) {
                    attachLabel(label, branch.id);
                }
                else if (label.branchId && getDistanceFromBranch(label) > DETACH_DISTANCE) {

                    attachLabel(label, null);
                }
            }
        );
    };

    /**
     * Moves the whole map by its centre: the centre, branches and labels together, keeping it
     * clear of the scrolling area's left and top.  Where it is put is saved.
     */
    const startMapMove = (e) => {

        const startOrigin = { x: origin.x, y: origin.y };
        const scale = getScale(surface.getBoundingClientRect());

        startDrag(e, (_point, moveEvent) => {

            origin = {
                x: Math.max(
                    Math.round(startOrigin.x + (moveEvent.clientX - e.clientX) / scale),
                    EDGE_GAP - lastBounds.left
                ),
                y: Math.max(
                    Math.round(startOrigin.y + (moveEvent.clientY - e.clientY) / scale),
                    EDGE_GAP - lastBounds.top
                )
            };

            visualisation.mindMapCentreLeft = origin.x;
            visualisation.mindMapCentreTop = origin.y;
        });
    };

    /**
     * Puts the map back in the middle of its area, forgetting where it was moved to.
     */
    const centreMap = () => {

        delete visualisation.mindMapCentreLeft;
        delete visualisation.mindMapCentreTop;

        // Without the scroll bars the map's size gave its area, which would take from the space
        // it is centred in.
        surface.style.width = "0";
        surface.style.height = "0";

        origin = null;
        change();
    };

    const getBranchOf = (target) => {

        const branchElement = target instanceof Element ? target.closest("[data-branch-id]") : null;

        return branchElement
            ? Branches.getById(getBranches(), branchElement.getAttribute("data-branch-id"))
            : null;
    };

    const getLabelOf = (target) => {

        const labelElement = target instanceof Element ? target.closest("[data-label-id]") : null;

        return labelElement ? getLabel(labelElement.getAttribute("data-label-id")) : null;
    };

    if (isEditable) {

        element.addEventListener("mousedown", (e) => {

            if (e.button !== 0 || isPicking()) return;

            const target = e.target;

            if (!(target instanceof Element)) return;

            const branch = getBranchOf(target);
            const label = branch ? null : getLabelOf(target);

            if (branch && target.closest(".ren-mind-map__bend-handle")) {

                startBendDrag(e, branch);
            }
            else if (branch && target.closest(".ren-mind-map__branch-text")) {

                startBranchDrag(e, branch);
            }
            else if (label) {

                // Links in a label still work.
                if (target.closest("a")) return;

                startLabelDrag(e, label);
            }
            else if (target.closest(CENTRE_SELECTOR)) {

                // The centre's links and controls still work.
                if (target.closest("a, button, input, select, textarea, label")) return;

                startMapMove(e);
            }
            else {

                return;
            }

            // Not taken as a drag of the popup the map is in, or a selection of text.
            e.preventDefault();
            e.stopPropagation();
        });

        element.addEventListener("dblclick", (e) => {

            if (isPicking()) return;

            const branch = getBranchOf(e.target);

            if (branch) {

                openBranchTextEditor(branch);
                return;
            }

            const label = getLabelOf(e.target);

            // An info icon's clicks open its popup.
            if (label?.isInfoIcon) return;

            if (label) {

                openLabelEditor(label);
                return;
            }

            if (e.target instanceof Element && e.target.closest(".ren-mind-map__centre")) {
                openCentreEditor();
            }
        });

        element.addEventListener("mouseover", (e) => {

            if (isPicking()) showPickTarget(getPickTarget(e.target));
        });

        element.addEventListener("click", (e) => {

            if (!isPicking()) return;

            e.preventDefault();
            e.stopPropagation();

            const pickTarget = getPickTarget(e.target);

            if (attachingLabelId !== null) {

                const label = getLabel(attachingLabelId);

                if (label && pickTarget?.id) {

                    attachLabel(label, pickTarget.id);
                    notifyChanged();
                }
            }
            else {

                const branch = Branches.getById(getBranches(), movingBranchId);

                if (branch && pickTarget && Branches.canMove(getBranches(), branch.id, pickTarget.id)) {

                    moveBranch(branch, pickTarget.id);
                    notifyChanged();
                }
            }

            stopPicking();

        }, true);

        // Notes what is right-clicked before the menu asks for its items.
        Ren.ContextMenuRegistry.prepareForRightClick(element, (e) => {

            const point = getMapPoint(e.clientX, e.clientY);
            const branch = getBranchOf(e.target);
            const label = branch ? null : getLabelOf(e.target);

            if (branch) {
                menuTarget = { kind: "branch", branch, point };
            }
            else if (label) {

                menuTarget = { kind: "label", label, point };
            }
            else if (e.target instanceof Element && e.target.closest(CENTRE_SELECTOR)) {

                menuTarget = { kind: "centre", point };
            }
            else {

                menuTarget = { kind: "map", point };
            }
        });
    }

    // Info icons open in downloaded reports too.
    element.addEventListener("click", (e) => {

        if (isClickFromDrag) return;

        const label = getLabelOf(e.target);

        if (!label?.isInfoIcon) return;

        // One with nothing to show yet is given something.
        if (isEditable && !label.html?.trim()) {

            openLabelEditor(label);
            return;
        }

        openInfoPopup(label);
    });

    // --- Menus ---

    const curves = ["Straight", "Smooth", "Loose"];

    const getBranchMenuItems = (branch) => {

        const isOwnColour = !!branch.colour;

        return [
            {
                section: "Branch",
                text: "Edit text...",
                id: "mind-map-edit-branch-text",
                action: () => openBranchTextEditor(branch)
            },
            {
                section: "Branch",
                text: "Add branch",
                id: "mind-map-add-branch",
                action: () => addBranch(branch, null)
            },
            {
                section: "Branch",
                text: "Add label",
                id: "mind-map-add-branch-label",
                action: () => addBranchLabel(branch, false)
            },
            {
                section: "Branch",
                text: "Add info icon",
                id: "mind-map-add-branch-info-icon",
                action: () => addBranchLabel(branch, true)
            },
            {
                section: "Branch",
                text: "Colour...",
                id: "mind-map-branch-colour",
                action: () => openColourPicker(branch)
            },
            ...(isOwnColour ? [{
                section: "Branch",
                text: branch.parentId ? "Use parent's colour" : "Use default colour",
                id: "mind-map-branch-clear-colour",
                action: () => {

                    delete branch.colour;
                    change();
                }
            }] : []),
            {
                section: "Branch",
                text: "Curve",
                id: "mind-map-branch-curve",
                submenu: [
                    ...curves.map(curve => ({
                        text: curve,
                        id: "mind-map-curve-" + curve.toLowerCase(),
                        ticked: () => (branch.curve ?? Geometry.DEFAULT_CURVE) === curve,
                        action: () => {

                            branch.curve = curve;
                            change();
                        }
                    })),
                    ...(branch.bend ? [
                        { text: "-" },
                        {
                            text: "Remove bend",
                            id: "mind-map-remove-bend",
                            action: () => {

                                delete branch.bend;
                                change();
                            }
                        }
                    ] : [])
                ]
            },
            {
                section: "Branch",
                text: "Direction",
                id: "mind-map-branch-direction",
                submenu: [
                    { text: "Automatic", side: undefined },
                    { text: "Left", side: "Left" },
                    { text: "Right", side: "Right" }
                ].map(option => ({
                    text: option.text,
                    id: "mind-map-direction-" + option.text.toLowerCase(),
                    ticked: () => branch.side === option.side,
                    action: () => {

                        if (option.side) {
                            branch.side = option.side;
                        }
                        else {

                            delete branch.side;
                        }

                        change();
                    }
                }))
            },
            {
                section: "Branch",
                text: "Move to another branch...",
                id: "mind-map-move-branch",
                action: () => startMoving(branch)
            },
            {
                section: "Branch",
                text: "Remove branch...",
                id: "mind-map-remove-branch",
                action: () => removeBranch(branch)
            }
        ];
    };

    const getLabelMenuItems = (label) => {

        const section = label.isInfoIcon ? "Info icon" : "Label";

        return [
            {
                section,
                text: label.isInfoIcon ? "Edit information..." : "Edit label...",
                id: "mind-map-edit-label",
                action: () => openLabelEditor(label)
            },
            ...(label.isInfoIcon ? [
                {
                    section,
                    text: "Info popup theme",
                    id: "mind-map-info-popup-theme",
                    submenu: ["Light", "Dark"].map(theme => ({
                        text: theme,
                        id: "mind-map-info-popup-theme-" + theme.toLowerCase(),
                        ticked: () => (label.popupTheme ?? "Light") === theme,
                        action: () => {

                            label.popupTheme = theme;
                            showInfoPopupTheme(label);
                            change();
                        }
                    }))
                }
            ] : [
                {
                    section,
                    text: "Set label styles...",
                    id: "mind-map-label-styles",
                    action: () => openStylesEditor("Label styles", label, "styles")
                },
                {
                    section,
                    text: "Set all label styles...",
                    id: "mind-map-all-label-styles",
                    action: () => openStylesEditor(
                        "All label styles",
                        visualisation,
                        "mindMapLabelStyles"
                    )
                }
            ]),
            {
                section,
                text: "Attach to branch...",
                id: "mind-map-attach-label",
                action: () => startAttaching(label)
            },
            ...(label.branchId ? [{
                section,
                text: "Detach from branch",
                id: "mind-map-detach-label",
                action: () => {

                    attachLabel(label, null);
                    change();
                }
            }] : []),
            {
                section,
                text: label.isInfoIcon ? "Remove info icon" : "Remove label",
                id: "mind-map-remove-label",
                action: () => removeLabel(label)
            }
        ];
    };

    const getMenuItems = () => {

        if (isPicking()) return [];

        const target = menuTarget;
        const items = [];

        if (target.kind === "branch") {

            items.push(...getBranchMenuItems(target.branch));
        }
        else if (target.kind === "label") {

            items.push(...getLabelMenuItems(target.label));
        }
        else if (target.kind === "centre") {

            items.push({
                section: "Centre",
                text: "Edit centre...",
                id: "mind-map-edit-centre",
                action: () => openCentreEditor()
            });
        }

        items.push(
            {
                section: "Mind map",
                text: "Add main branch",
                id: "mind-map-add-main-branch",
                action: () => addBranch(null, target.kind === "map" ? target.point : null)
            },
            // A branch's own Add label and Add info icon stand in for these on a branch.
            ...(target.kind === "branch" ? [] : [
                {
                    section: "Mind map",
                    text: "Add label",
                    id: "mind-map-add-label",
                    action: () => addLabel(target.point, false)
                },
                {
                    section: "Mind map",
                    text: "Add info icon",
                    id: "mind-map-add-info-icon",
                    action: () => addLabel(target.point, true)
                }
            ]),
            ...(hasSavedPosition() ? [{
                section: "Mind map",
                text: "Centre the map",
                id: "mind-map-centre-map",
                action: () => centreMap()
            }] : [])
        );

        return items;
    };

    if (isEditable) Ren.AddContextMenuItems(element, getMenuItems);

    // Laid out again whenever the map's size changes, which includes when it is first shown, as
    // only then can its text be measured.
    const resizeObserver = Ren.ResizeObserverUtils.create(() => {

        if (visualisation.isDestroyed) {

            resizeObserver.disconnect();
            return;
        }

        if (!element.isConnected) return;

        render();

        if (hasMirrored) notifyChanged();
    });

    resizeObserver.observe(viewport);

    if (visualisation.mindMapCentreHtml === undefined) {
        visualisation.mindMapCentreHtml = "Central idea";
    }

    return {
        element
    };
};
