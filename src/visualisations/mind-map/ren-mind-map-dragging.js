/**
 * Drags the parts of a mind map with the mouse (see Ren.CreateMindMap): its branches, their
 * bends, its labels, and the whole map by its centre.
 */
Ren.MindMapDragging = (map) => {

    const Geometry = Ren.MindMapGeometry;
    const Branches = Ren.MindMapBranches;

    // How far the mouse must move before a press on a branch or label drags it.
    const DRAG_THRESHOLD = 3;

    // How near a dragged label must come to a branch's text, from above it and from below it, to
    // be attached to that branch when let go.
    const ATTACH_DISTANCE_ABOVE = 8;
    const ATTACH_DISTANCE_BELOW = 16;

    // How far from its branch's text an attached label must be let go to be detached.
    const DETACH_DISTANCE = 150;

    const { visualisation, element, surface, getBranches } = map;
    const { getLabelPosition, getLabelBox, setLabelPosition, attachLabel } = map.labels;
    const { getTextBox, getCurve } = map.layout;
    const { render } = map.renderer;
    const { change } = map.editing;
    const { clearPickTargets, showAttachTarget } = map.picking;

    // Whether the click about to come is from letting go of a drag.
    let isDragClick = false;

    const isClickFromDrag = () => isDragClick;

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
            x: (clientX - rect.left) / scale - map.origin.x,
            y: (clientY - rect.top) / scale - map.origin.y
        };
    };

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
                map.isOriginHeld = true;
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

            isDragClick = true;
            setTimeout(() => { isDragClick = false; }, 0);

            onEnd?.();

            map.isOriginHeld = false;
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

            const layout = map.layouts.get(branch.id);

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

        map.layouts.forEach((layout, id) => {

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

        const layout = map.layouts.get(label.branchId);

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

        const startOrigin = { x: map.origin.x, y: map.origin.y };
        const scale = getScale(surface.getBoundingClientRect());

        startDrag(e, (_point, moveEvent) => {

            map.origin = {
                x: Math.max(
                    Math.round(startOrigin.x + (moveEvent.clientX - e.clientX) / scale),
                    map.edgeGap - map.lastBounds.left
                ),
                y: Math.max(
                    Math.round(startOrigin.y + (moveEvent.clientY - e.clientY) / scale),
                    map.edgeGap - map.lastBounds.top
                )
            };

            visualisation.mindMapCentreLeft = map.origin.x;
            visualisation.mindMapCentreTop = map.origin.y;
        });
    };

    return {
        getMapPoint,
        startBranchDrag,
        startBendDrag,
        startLabelDrag,
        startMapMove,
        isClickFromDrag
    };
};
