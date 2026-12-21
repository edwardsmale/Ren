/**
 * While a popup visualisation is dragged, shows a circle at each corner of the other
 * visualisations.  Dragging the mouse over one picks up that corner, shown by an arrow from it to
 * the popup's top-left, and dropping the popup then positions it relative to that corner (see
 * Ren.PopupRelativePositioning).  Returning to the circle once the mouse has left it puts the
 * corner down again.  A popup already positioned relative to a corner starts its drag with that
 * corner picked up.
 */
Ren.PopupRelativePositioningDrag = (() => {

    // How close the mouse must come to a corner, in pixels, to be over its circle.
    const CIRCLE_RADIUS = 10;

    const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

    const overlayClass = "ren-relative-position-overlay";
    const circleClass = "ren-relative-position-overlay__circle";
    const pickedCircleClass = "ren-relative-position-overlay__circle--picked";

    /**
     * Gets the keys more than one visualisation has, which can't say which of them is meant.
     */
    const getSharedKeys = (visualisations) => {

        const seen = {};
        const shared = {};

        for (let index = 0; index < visualisations.length; index++) {

            const key = Ren.VisualisationPropertiesTransformer.getVisualisationKey(
                visualisations[index]
            );

            if (seen[key]) shared[key] = true;

            seen[key] = true;
        }

        return shared;
    };

    /**
     * Gets the visualisations the dragged one can be positioned relative to, with their boxes:
     * those on the page outside any other popup, other than it, those positioned relative to it,
     * which would then go round in a loop, and those with suppressRelativePositioningCircles.
     */
    const getAnchorCandidates = (draggedVisualisation, popupWindow) => {

        const positioning = Ren.PopupRelativePositioning;
        const visualisations = Ren.VisualisationCollection.getVisualisations();
        const sharedKeys = getSharedKeys(visualisations);

        const candidates = [];

        for (let index = 0; index < visualisations.length; index++) {

            const visualisation = visualisations[index];

            if (visualisation === draggedVisualisation) continue;
            if (visualisation.isDestroyed || visualisation.isVirtual) continue;
            if (visualisation.suppressRelativePositioningCircles === true) continue;

            // A stat bar, drawn within its grid set.
            if (visualisation.gridSetVisualisation) continue;

            const box = positioning.getBox(visualisation);

            if (!box || popupWindow.contains(box)) continue;

            // E.g. the grid in a filter module, which goes where its popup does.
            if (!visualisation.isPopup && box.closest(".ren-report-popup-window")) continue;

            const rect = positioning.getBoxRect(box);

            if (!positioning.hasBox(rect)) continue;

            const key = Ren.VisualisationPropertiesTransformer.getVisualisationKey(visualisation);

            if (sharedKeys[key]) continue;

            if (positioning.isPositionedRelativeTo(visualisation, draggedVisualisation)) continue;

            candidates.push({ visualisation, key, rect });
        }

        return candidates;
    };

    /**
     * Gets a circle for each corner of each candidate, at its point on screen.
     */
    const getCircles = (candidates) => {

        const corners = Ren.PopupRelativePositioning.CORNERS;
        const circles = [];

        for (let index = 0; index < candidates.length; index++) {

            const candidate = candidates[index];

            for (let cornerIndex = 0; cornerIndex < corners.length; cornerIndex++) {

                const corner = corners[cornerIndex];
                const point = Ren.PopupRelativePositioning.getCornerPoint(candidate.rect, corner);

                circles.push({
                    visualisation: candidate.visualisation,
                    key: candidate.key,
                    corner,
                    x: point.x,
                    y: point.y,
                    element: null
                });
            }
        }

        return circles;
    };

    /**
     * Gets the circle the mouse is over, the nearest where circles overlap, or null.
     */
    const getCircleAt = (circles, x, y) => {

        let nearest = null;
        let nearestDistance = CIRCLE_RADIUS;

        for (let index = 0; index < circles.length; index++) {

            const circle = circles[index];
            const distance = Math.hypot(circle.x - x, circle.y - y);

            if (distance <= nearestDistance) {

                nearest = circle;
                nearestDistance = distance;
            }
        }

        return nearest;
    };

    const createSvgElement = (tagName, attributes) => {

        const element = document.createElementNS(SVG_NAMESPACE, tagName);
        const names = Object.keys(attributes);

        for (let index = 0; index < names.length; index++) {
            element.setAttribute(names[index], attributes[names[index]]);
        }

        return element;
    };

    /**
     * Creates the overlay the circles and arrow are drawn on, above every popup.
     */
    const createOverlay = (circles) => {

        const overlay = Ren.HtmlUtils.create("div")._addClass(overlayClass);

        for (let index = 0; index < circles.length; index++) {

            const circle = circles[index];

            circle.element = Ren.HtmlUtils.create("div")
                ._addClass(circleClass)
                ._style("left", circle.x + "px")
                ._style("top", circle.y + "px");

            overlay.appendChild(circle.element);
        }

        const svg = createSvgElement("svg", { "class": overlayClass + "__arrow" });
        const defs = createSvgElement("defs", {});

        const marker = createSvgElement("marker", {
            id: "ren-relative-position-arrow-head",
            viewBox: "0 0 10 10",
            refX: "9",
            refY: "5",
            markerWidth: "8",
            markerHeight: "8",
            orient: "auto-start-reverse"
        });

        marker.appendChild(createSvgElement("path", { d: "M 0 0 L 10 5 L 0 10 z" }));
        defs.appendChild(marker);
        svg.appendChild(defs);

        const line = createSvgElement("line", {
            "class": overlayClass + "__arrow-line",
            "marker-end": "url(#ren-relative-position-arrow-head)"
        });

        svg.appendChild(line);
        overlay.appendChild(svg);

        Ren.HtmlUtils.getBody().appendChild(overlay);

        return { overlay, line };
    };

    /**
     * Starts showing the corners a popup window can be positioned relative to as it is dragged.
     * Gets the drag, or null where the window can't be edited (outside the report's edit mode,
     * on a page with an edit mode toggle), or when its visualisation isn't a client-side popup
     * visualisation, which is the only kind whose position is saved.
     */
    const begin = (popupWindow, mouseX, mouseY) => {

        if (!Ren.ReportEditModeModule.getIsEditableFor(popupWindow)) return null;

        const positioning = Ren.PopupRelativePositioning;
        const visualisation = positioning.getPopupWindowVisualisation(popupWindow);

        if (!visualisation || !visualisation.clientSide) return null;

        const circles = getCircles(getAnchorCandidates(visualisation, popupWindow));
        const { overlay, line } = createOverlay(circles);

        // The corner picked up, and whether the mouse has stayed in its circle since.
        let picked = null;
        let isMouseInPicked = false;

        // A corner just put down, which isn't picked up again until the mouse has left it.
        let putDown = null;

        if (positioning.isRelativelyPositioned(visualisation)) {

            for (let index = 0; index < circles.length; index++) {

                const circle = circles[index];

                if (circle.key === visualisation.positionedRelativeTo &&
                    circle.corner === visualisation.positionedRelativeToCorner) {

                    picked = circle;
                    isMouseInPicked = getCircleAt(circles, mouseX, mouseY) === circle;
                }
            }
        }

        positioning.setDraggedWindow(popupWindow);

        const draw = (windowLeft, windowTop) => {

            for (let index = 0; index < circles.length; index++) {

                const circle = circles[index];

                circle.element.classList.toggle(pickedCircleClass, circle === picked);
            }

            line.style.display = picked ? "" : "none";

            if (!picked) return;

            line.setAttribute("x1", picked.x);
            line.setAttribute("y1", picked.y);
            line.setAttribute("x2", windowLeft);
            line.setAttribute("y2", windowTop);
        };

        /**
         * Picks up or puts down a corner as the mouse moves, and draws the arrow to the window's
         * top-left, both given in client coordinates.
         */
        const move = (mouseX, mouseY, windowLeft, windowTop) => {

            const circle = getCircleAt(circles, mouseX, mouseY);

            if (putDown && circle !== putDown) putDown = null;

            if (!circle) {

                isMouseInPicked = false;
            }
            else if (circle === picked) {

                if (!isMouseInPicked) {

                    picked = null;
                    putDown = circle;
                }
            }
            else if (circle !== putDown) {

                picked = circle;
                isMouseInPicked = true;
            }

            draw(windowLeft, windowTop);
        };

        /**
         * Gets a value indicating whether a corner is picked up.
         */
        const isPicked = () => !!picked;

        /**
         * Positions the dropped window relative to the corner picked up, or stops positioning it
         * relatively if it was and none is now.  Gets a value indicating whether it is positioned
         * relatively, so that the window isn't also dropped into a tab.
         */
        const end = () => {

            overlay.remove();
            positioning.setDraggedWindow(null);

            if (picked) {

                visualisation.isTabRelative = false;

                positioning.positionRelativeTo(visualisation, picked.visualisation, picked.corner);
                positioning.scheduleUpdate();

                return true;
            }

            if (positioning.isRelativelyPositioned(visualisation)) {
                positioning.stopPositioningRelatively(visualisation);
            }

            positioning.scheduleUpdate();

            return false;
        };

        const windowRect = popupWindow.getBoundingClientRect();

        draw(windowRect.left, windowRect.top);

        return {
            move,
            isPicked,
            end
        };
    };

    return {
        begin
    };
})();
