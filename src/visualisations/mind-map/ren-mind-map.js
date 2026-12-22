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

    const Branches = Ren.MindMapBranches;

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

    const getBranches = () => {

        if (!Array.isArray(visualisation.mindMapBranches)) visualisation.mindMapBranches = [];

        return visualisation.mindMapBranches;
    };

    const getLabels = () => {

        if (!Array.isArray(visualisation.mindMapLabels)) visualisation.mindMapLabels = [];

        return visualisation.mindMapLabels;
    };

    const getLabel = (id) => getLabels().find(label => label.id === id) ?? null;

    const notifyChanged = () => Ren.Messages.Events.visualisationSettingsChanged.notify(visualisation);

    const isPicking = () => map.movingBranchId !== null || map.attachingLabelId !== null;

    // What the parts of the map share.  Each part is made with this, and added to it for those made
    // after it.
    const map = {
        visualisation,
        isEditable,
        element,
        viewport,
        surface,
        svg,
        centreElement,
        hintElement,
        getBranches,
        getLabels,
        getLabel,
        notifyChanged,
        isPicking,

        // Selects the centre, including its outline.
        centreSelector: ".ren-mind-map__centre, .ren-mind-map__centre-outline",

        // On what is being moved onto another branch, or attached to one, and on what would be
        // picked for it.
        movingClassName: "ren-mind-map__moving",
        pickTargetClassName: "ren-mind-map__pick-target",

        // The space kept clear around the map, inside its scrolling area, which it can be moved up
        // to.  The area scrolls only when the map comes closer to its edge than this.
        edgeGap: 8,

        // The text elements of the branches, and the labels' elements, by ID, kept between renders.
        textElements: new Map(),
        labelElements: new Map(),

        // Where the map's origin is on the surface, and the surface's size.
        origin: null,
        surfaceSize: { width: 0, height: 0 },

        // The box around everything on the map, from the last render.
        lastBounds: null,

        // While something is dragged, the origin stays put, so what is dragged stays under the
        // mouse.
        isOriginHeld: false,

        // The layout of each branch from the last render, by ID.
        layouts: new Map(),

        // Whether the last render turned any branches round with their parents (see
        // Ren.MindMapLayout).
        hasMirrored: false,

        // The branch being moved onto another parent, whose new parent is being picked.
        movingBranchId: null,

        // The label being attached to a branch, whose branch is being picked.
        attachingLabelId: null,

        // What was last right-clicked, and where on the map.
        menuTarget: { kind: "map", point: { x: 0, y: 0 } }
    };

    map.infoPopups = Ren.MindMapInfoPopups(map);
    map.labels = Ren.MindMapLabels(map);
    map.layout = Ren.MindMapLayout(map);
    map.renderer = Ren.MindMapRenderer(map);
    map.editing = Ren.MindMapEditing(map);
    map.picking = Ren.MindMapPicking(map);
    map.dragging = Ren.MindMapDragging(map);

    const { openInfoPopup } = map.infoPopups;
    const { render } = map.renderer;
    const { openBranchTextEditor, openCentreEditor, openLabelEditor } = map.editing;
    const { showPickTargetAt, pickAt } = map.picking;
    const {
        getMapPoint,
        startBranchDrag,
        startBendDrag,
        startLabelDrag,
        startMapMove,
        isClickFromDrag
    } = map.dragging;
    const { getMenuItems } = Ren.MindMapMenu(map);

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
            else if (target.closest(map.centreSelector)) {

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

            if (isPicking()) showPickTargetAt(e.target);
        });

        element.addEventListener("click", (e) => {

            if (!isPicking()) return;

            e.preventDefault();
            e.stopPropagation();

            pickAt(e.target);

        }, true);

        // Notes what is right-clicked before the menu asks for its items.
        Ren.ContextMenuRegistry.prepareForRightClick(element, (e) => {

            const point = getMapPoint(e.clientX, e.clientY);
            const branch = getBranchOf(e.target);
            const label = branch ? null : getLabelOf(e.target);

            if (branch) {
                map.menuTarget = { kind: "branch", branch, point };
            }
            else if (label) {

                map.menuTarget = { kind: "label", label, point };
            }
            else if (e.target instanceof Element && e.target.closest(map.centreSelector)) {

                map.menuTarget = { kind: "centre", point };
            }
            else {

                map.menuTarget = { kind: "map", point };
            }
        });
    }

    // Info icons open in downloaded reports too.
    element.addEventListener("click", (e) => {

        if (isClickFromDrag()) return;

        const label = getLabelOf(e.target);

        if (!label?.isInfoIcon) return;

        // One with nothing to show yet is given something.
        if (isEditable && !label.html?.trim()) {

            openLabelEditor(label);
            return;
        }

        openInfoPopup(label);
    });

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

        if (map.hasMirrored) notifyChanged();
    });

    resizeObserver.observe(viewport);

    if (visualisation.mindMapCentreHtml === undefined) {
        visualisation.mindMapCentreHtml = "Central idea";
    }

    return {
        element
    };
};
