/**
 * Works out where a mind map's branches go, and the shapes they are drawn with (see
 * Ren.CreateMindMap), measuring its text, centre and labels.
 */
Ren.MindMapLayout = (map) => {

    const Geometry = Ren.MindMapGeometry;
    const Branches = Ren.MindMapBranches;

    // The space between a branch's text and the ends of its flat line, and its shortest line.
    const TEXT_INSET = 8;
    const MIN_LINE_LENGTH = 40;

    // The space between the centre's content and its outline, and its smallest radii.
    const CENTRE_PADDING_X = 28;
    const CENTRE_PADDING_Y = 18;
    const MIN_CENTRE_RADIUS_X = 70;
    const MIN_CENTRE_RADIUS_Y = 40;

    const { visualisation, centreElement, textElements, getBranches, getLabels } = map;
    const { getAttachedLabels, getLabelBox, mirrorLabel } = map.labels;

    // The outline of each branch from the last render, by ID (see getOutline).
    let outlines = new Map();

    const getCentreRadii = () => ({
        x: Math.max(centreElement.offsetWidth / 2 + CENTRE_PADDING_X, MIN_CENTRE_RADIUS_X),
        y: Math.max(centreElement.offsetHeight / 2 + CENTRE_PADDING_Y, MIN_CENTRE_RADIUS_Y)
    });

    /**
     * Gets the box a branch's text is in on the map, sitting on its flat line.
     */
    const getTextBox = (layout) => ({
        left: Math.min(layout.elbow.x, layout.lineEnd.x) + TEXT_INSET,
        top: layout.elbow.y - layout.lineWidth / 2 - 1 - layout.textHeight,
        width: layout.textWidth,
        height: layout.textHeight
    });

    /**
     * Works out where each branch goes, from its parent's line's end, or the centre's outline.
     */
    const layOutBranches = (orderedBranches, centreRadii) => {

        const branches = getBranches();
        const newLayouts = new Map();

        map.hasMirrored = false;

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
            const previousSide = map.layouts.get(branch.id)?.side;

            if (previousSide !== undefined && previousSide !== side) {

                Branches.getChildren(branches, branch.id).forEach(Branches.mirror);
                getAttachedLabels(branch.id).forEach(mirrorLabel);
                map.hasMirrored = true;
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
                colour: branch.colour || parentLayout?.colour ||
                    Branches.getColour(branches, branch.id, visualisation.colourScheme),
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

        map.layouts.forEach((layout, id) => newOutlines.set(id, getOutline(id, layout, centreRadii)));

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

        map.layouts.forEach(layout => {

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

    return {
        getCentreRadii,
        getTextBox,
        getCurve,
        getOutlines,
        getBounds,
        layOutBranches
    };
};
