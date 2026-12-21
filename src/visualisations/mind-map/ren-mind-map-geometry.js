/**
 * The shapes a mind map is drawn with (see Ren.CreateMindMap), in the map's own coordinates, whose
 * origin is the middle of its centre.  A branch is a curve, from where it leaves its parent to its
 * elbow, then a flat line from the elbow, which its text sits on. The curve is a cubic Bézier that
 * meets the flat line level, and tapers from its parent's thickness to its own.
 */
Ren.MindMapGeometry = (() => {

    // How far each control point is from its end, as a share of the distance between the ends.
    const CURVE_REACH = {
        Straight: 0,
        Smooth: 0.45,
        Loose: 0.8
    };

    const DEFAULT_CURVE = "Smooth";

    // How many points along a curve its tapered outline is drawn through.
    const SAMPLES = 64;

    // The thickness of a branch's flat line, by its depth: main branches are 0.
    const LINE_WIDTHS = [5, 3, 2.25, 2];

    // The thickness of a main branch where it leaves the centre.
    const MAIN_BRANCH_START_WIDTH = 26;

    const getLineWidth = (depth) => LINE_WIDTHS[Math.min(depth, LINE_WIDTHS.length - 1)];

    /**
     * Gets the thickness of a branch where it leaves its parent: its parent's line's, or a main
     * branch's flare at the centre.
     */
    const getStartWidth = (depth) =>
        depth === 0 ? MAIN_BRANCH_START_WIDTH : getLineWidth(depth - 1);

    const getCurveReach = (curve) =>
        CURVE_REACH[curve] ?? CURVE_REACH[DEFAULT_CURVE];

    const getLength = (vector) => Math.hypot(vector.x, vector.y);

    const getUnit = (vector, fallback) => {

        const length = getLength(vector);

        return length < 1e-6 ? fallback : { x: vector.x / length, y: vector.y / length };
    };

    /**
     * Gets the point where a line from the middle of an ellipse towards a point leaves it.
     */
    const getEllipseEdgePoint = (radiusX, radiusY, towards) => {

        const direction = getUnit(towards, { x: 1, y: 0 });
        const scale = 1 / Math.hypot(direction.x / radiusX, direction.y / radiusY);

        return { x: direction.x * scale, y: direction.y * scale };
    };

    /**
     * Gets the normal of the line from start to end, turned a quarter clockwise on screen.
     */
    const getChordNormal = (start, end) => {

        const chord = getUnit({ x: end.x - start.x, y: end.y - start.y }, { x: 1, y: 0 });

        return { x: -chord.y, y: chord.x };
    };

    /**
     * Gets a branch's curve: its start, its elbow and the control points between, with the
     * point halfway along it.
     *
     * @param {object} start - Where the branch leaves its parent.
     * @param {object} startDirection - The way it sets off, as a unit vector: out from the centre
     *   for a main branch, or along its parent's flat line.
     * @param {object} elbow - Where its flat line starts.
     * @param {number} side - 1 where its flat line goes right from the elbow, -1 left.
     * @param {string} curve - "Straight", "Smooth" or "Loose".
     * @param {number} bend - How far the curve is pushed off its chord, at its middle, along the
     *   chord's normal (see getChordNormal), in pixels.
     */
    const getCurve = (start, startDirection, elbow, side, curve, bend) => {

        const chordLength = getLength({ x: elbow.x - start.x, y: elbow.y - start.y });
        const reach = getCurveReach(curve) * chordLength;
        const normal = getChordNormal(start, elbow);

        // A control point's offset that moves the curve's middle by bend: the middle of a cubic
        // is (start + 3 c1 + 3 c2 + end) / 8, so offsetting both moves it by three quarters.
        const offset = (bend || 0) / 0.75;

        let control1;
        let control2;

        if (reach === 0) {

            // A third and two thirds of the way along, so the line still has a direction at its
            // ends.
            control1 = {
                x: start.x + (elbow.x - start.x) / 3,
                y: start.y + (elbow.y - start.y) / 3
            };
            control2 = {
                x: start.x + (elbow.x - start.x) * 2 / 3,
                y: start.y + (elbow.y - start.y) * 2 / 3
            };
        }
        else {

            control1 = {
                x: start.x + startDirection.x * reach,
                y: start.y + startDirection.y * reach
            };
            control2 = { x: elbow.x - side * reach, y: elbow.y };
        }

        control1 = { x: control1.x + normal.x * offset, y: control1.y + normal.y * offset };
        control2 = { x: control2.x + normal.x * offset, y: control2.y + normal.y * offset };

        return {
            start,
            control1,
            control2,
            end: elbow,
            middle: getPointAt(start, control1, control2, elbow, 0.5)
        };
    };

    const getPointAt = (p0, p1, p2, p3, t) => {

        const u = 1 - t;
        const a = u * u * u;
        const b = 3 * u * u * t;
        const c = 3 * u * t * t;
        const d = t * t * t;

        return {
            x: a * p0.x + b * p1.x + c * p2.x + d * p3.x,
            y: a * p0.y + b * p1.y + c * p2.y + d * p3.y
        };
    };

    const getTangentAt = (p0, p1, p2, p3, t) => {

        const u = 1 - t;

        return {
            x: 3 * u * u * (p1.x - p0.x) + 6 * u * t * (p2.x - p1.x) + 3 * t * t * (p3.x - p2.x),
            y: 3 * u * u * (p1.y - p0.y) + 6 * u * t * (p2.y - p1.y) + 3 * t * t * (p3.y - p2.y)
        };
    };

    const round = (value) => Math.round(value * 100) / 100;

    // How far a main branch's foot reaches along the centre's outline past where its side would
    // meet it, as a share of the branch's thickness there, and how much of the curve's samples
    // the foot takes to curve into the side.
    const FOOT_REACH = 0.5;
    const FOOT_SAMPLES = 12;

    // How far into the centre the outline is closed, out of sight under the centre, as a share of
    // the way to its middle.
    const FOOT_TUCK = 0.8;

    const getEllipseAngle = (point, radii) => Math.atan2(point.y / radii.y, point.x / radii.x);

    const getAngleBetween = (from, to) => {

        const difference = (to - from) % (2 * Math.PI);

        return difference > Math.PI ? difference - 2 * Math.PI
            : difference <= -Math.PI ? difference + 2 * Math.PI
                : difference;
    };

    /**
     * Gets where a line, from a point outside an ellipse round the origin going back along a
     * direction, first meets the ellipse, or null where it misses it.
     */
    const getLineEllipseMeeting = (point, direction, radii) => {

        const a = (direction.x / radii.x) ** 2 + (direction.y / radii.y) ** 2;
        const b = -2 * (point.x * direction.x / radii.x ** 2 + point.y * direction.y / radii.y ** 2);
        const c = (point.x / radii.x) ** 2 + (point.y / radii.y) ** 2 - 1;
        const discriminant = b * b - 4 * a * c;

        if (c <= 0 || discriminant < 0) return null;

        const distance = (-b - Math.sqrt(discriminant)) / (2 * a);

        if (distance <= 0) return null;

        return { x: point.x - direction.x * distance, y: point.y - direction.y * distance };
    };

    /**
     * Spreads the start of a side of a main branch along the centre's outline, so the branch meets
     * the centre with no gap: a fillet into the corner between the side and the outline.  It runs
     * from a little along the outline past where the side, carried on straight, would meet it, to
     * a few samples along the side, curving towards that corner, so it leaves the outline along it
     * and joins the side in its own direction, only ever curving inwards.  A side that can't meet
     * the outline beside the branch is left as it is.
     */
    const spreadFoot = (sidePoints, start, radii, reach) => {

        const join = sidePoints[FOOT_SAMPLES];
        const before = sidePoints[FOOT_SAMPLES - 1];
        const after = sidePoints[FOOT_SAMPLES + 1];
        const direction = getUnit({ x: after.x - before.x, y: after.y - before.y }, { x: 1, y: 0 });
        const corner = getLineEllipseMeeting(join, direction, radii);

        if (!corner) return;

        const startAngle = getEllipseAngle(start, radii);
        const cornerTurn = getAngleBetween(startAngle, getEllipseAngle(corner, radii));
        const sideTurn = getAngleBetween(startAngle, getEllipseAngle(sidePoints[0], radii));

        // Met on the far side of the branch.
        if (Math.sign(cornerTurn) !== Math.sign(sideTurn)) return;

        const cornerAngle = startAngle + cornerTurn;
        const speed = Math.hypot(radii.x * Math.sin(cornerAngle), radii.y * Math.cos(cornerAngle)) || 1;
        const footAngle = cornerAngle + Math.sign(cornerTurn) * reach / speed;
        const foot = { x: radii.x * Math.cos(footAngle), y: radii.y * Math.sin(footAngle) };

        for (let i = 0; i < FOOT_SAMPLES; i++) {

            const t = i / FOOT_SAMPLES;
            const u = 1 - t;

            sidePoints[i] = {
                x: u * u * foot.x + 2 * u * t * corner.x + t * t * join.x,
                y: u * u * foot.y + 2 * u * t * corner.y + t * t * join.y
            };
        }
    };

    /**
     * Gets the outline of a curve drawn thicker at its start than its end, as SVG path data, with
     * the points it goes through.  It thins quickly at first, so a main branch flares out of the
     * centre.
     *
     * @param {object} centre - Optional.  The radii, { x, y }, of the ellipse round the map's
     *   origin that a main branch starts on.  Its foot is then spread along the ellipse's outline,
     *   and the outline closed inside it.
     */
    const getTaperedOutline = (curve, startWidth, endWidth, centre) => {

        const { start, control1, control2, end } = curve;
        const chord = getUnit({ x: end.x - start.x, y: end.y - start.y }, { x: 1, y: 0 });
        const left = [];
        const right = [];

        for (let i = 0; i <= SAMPLES; i++) {

            const t = i / SAMPLES;
            const point = getPointAt(start, control1, control2, end, t);
            const tangent = getUnit(getTangentAt(start, control1, control2, end, t), chord);
            const ease = 1 - (1 - t) * (1 - t);
            const halfWidth = (startWidth + (endWidth - startWidth) * ease) / 2;

            left.push({ x: point.x - tangent.y * halfWidth, y: point.y + tangent.x * halfWidth });
            right.push({ x: point.x + tangent.y * halfWidth, y: point.y - tangent.x * halfWidth });
        }

        const tuck = [];

        if (centre) {

            spreadFoot(left, start, centre, startWidth * FOOT_REACH);
            spreadFoot(right, start, centre, startWidth * FOOT_REACH);

            tuck.push({ x: start.x * FOOT_TUCK, y: start.y * FOOT_TUCK });
        }

        const points = left.concat(right.reverse(), tuck);
        const path = "M" + points.map(point => round(point.x) + " " + round(point.y)).join(" L") + " Z";

        return { path, points };
    };

    /**
     * Gets the bend that puts a curve's middle on a point, from the curve it has with no bend:
     * the point's distance from that middle along the chord's normal.
     */
    const getBendThrough = (unbentCurve, point) => {

        const normal = getChordNormal(unbentCurve.start, unbentCurve.end);

        return (point.x - unbentCurve.middle.x) * normal.x +
            (point.y - unbentCurve.middle.y) * normal.y;
    };

    return {
        DEFAULT_CURVE,
        getLineWidth,
        getStartWidth,
        getEllipseEdgePoint,
        getCurve,
        getPointAt,
        getTaperedOutline,
        getBendThrough
    };
})();
