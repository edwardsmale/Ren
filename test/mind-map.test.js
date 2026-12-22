/**
 * A mind map's tree of branches, and the shapes its branches are drawn with.
 */

describe("MindMapBranches", () => {

    const Branches = Ren.MindMapBranches;

    // a and d come off the centre, b and c off a, and e off c.
    const branches = () => [
        { id: "a", parentId: null },
        { id: "b", parentId: "a" },
        { id: "c", parentId: "a", colour: "#123456" },
        { id: "d", parentId: null },
        { id: "e", parentId: "c" }
    ];

    test("depths count the branches between a branch and the centre", () => {

        expect(["a", "b", "c", "d", "e"].map(id => Branches.getDepth(branches(), id)))
            .toEqual([0, 1, 1, 0, 2]);
    });

    test("descendants are the branches off a branch, theirs, and so on", () => {

        expect(Branches.getDescendantIds(branches(), "a").sort()).toEqual(["b", "c", "e"]);
        expect(Branches.getDescendantIds(branches(), "d")).toEqual([]);
    });

    test("branches are drawn with each one's parent before it", () => {

        const list = [{ id: "e", parentId: "c" }].concat(branches().filter(b => b.id !== "e"));
        const order = Branches.getInDrawingOrder(list).map(branch => branch.id);

        expect(order.indexOf("a")).toBeLessThan(order.indexOf("c"));
        expect(order.indexOf("c")).toBeLessThan(order.indexOf("e"));
    });

    test("branches are drawn a level at a time, each parent's in the order they are listed", () => {

        const list = [
            { id: "e", parentId: "c" },
            { id: "d" },
            { id: "f", parentId: "d" },
            { id: "a", parentId: null },
            { id: "c", parentId: "a" },
            { id: "b", parentId: "a" }
        ];

        expect(Branches.getInDrawingOrder(list).map(branch => branch.id))
            .toEqual(["d", "a", "f", "c", "b", "e"]);
    });

    test("branches that go round in a loop are left out of the drawing", () => {

        const order = Branches.getInDrawingOrder([
            { id: "x", parentId: "y" },
            { id: "y", parentId: "x" },
            { id: "a" }
        ]);

        expect(order.map(branch => branch.id)).toEqual(["a"]);
    });

    test("branches whose parent is missing are left out of the drawing", () => {

        const order = Branches.getInDrawingOrder([{ id: "x", parentId: "gone" }, { id: "a" }]);

        expect(order.map(branch => branch.id)).toEqual(["a"]);
    });

    test("a branch can't be moved onto itself, a branch off it or the parent it has", () => {

        expect(Branches.canMove(branches(), "a", "a")).toBe(false);
        expect(Branches.canMove(branches(), "a", "e")).toBe(false);
        expect(Branches.canMove(branches(), "b", "a")).toBe(false);
        expect(Branches.canMove(branches(), "a", null)).toBe(false);
        expect(Branches.canMove(branches(), "e", "d")).toBe(true);
        expect(Branches.canMove(branches(), "e", null)).toBe(true);
    });

    test("a branch takes its own colour, or its parent's, or its place's among main branches", () => {

        expect(Branches.getColour(branches(), "a")).toBe(Branches.PALETTE[0]);
        expect(Branches.getColour(branches(), "b")).toBe(Branches.PALETTE[0]);
        expect(Branches.getColour(branches(), "c")).toBe("#123456");
        expect(Branches.getColour(branches(), "e")).toBe("#123456");
        expect(Branches.getColour(branches(), "d")).toBe(Branches.PALETTE[1]);
    });

    test("a main branch takes the colour scheme's colour for its place among them", () => {

        const schemes = Branches.getColourSchemes();

        expect(schemes.length).toBe(Ren.ColourSchemes.length);
        expect(schemes[0].palette).toEqual(Branches.PALETTE);

        for (let i = 0; i < schemes.length; i++) {

            expect(Branches.getColour(branches(), "b", i)).toBe(schemes[i].palette[0]);
            expect(Branches.getColour(branches(), "d", i)).toBe(schemes[i].palette[1]);
            expect(Branches.getColour(branches(), "e", i)).toBe("#123456");
        }
    });

    test("a branch turned round goes to the other side, its line, set or not, and its bend too", () => {

        const turned = { x: -40, y: 30, bend: 12, side: "Left" };
        const automatic = { x: 25, y: -10 };

        Branches.mirror(turned);
        Branches.mirror(automatic);

        expect(turned).toEqual({ x: 40, y: 30, bend: -12, side: "Right" });
        expect(automatic).toEqual({ x: -25, y: -10 });
    });

    test("removing a branch removes the branches off it", () => {

        expect(Branches.remove(branches(), "c").map(branch => branch.id)).toEqual(["a", "b", "d"]);
    });
});

describe("MindMapGeometry", () => {

    const Geometry = Ren.MindMapGeometry;

    const near = (actual, expected) => {

        expect(Math.abs(actual.x - expected.x)).toBeLessThan(0.01);
        expect(Math.abs(actual.y - expected.y)).toBeLessThan(0.01);
    };

    test("a line from the centre leaves an ellipse on its outline", () => {

        near(Geometry.getEllipseEdgePoint(100, 50, { x: 10, y: 0 }), { x: 100, y: 0 });
        near(Geometry.getEllipseEdgePoint(100, 50, { x: 0, y: -3 }), { x: 0, y: -50 });

        const point = Geometry.getEllipseEdgePoint(100, 50, { x: 1, y: 1 });

        expect(Math.abs((point.x / 100) ** 2 + (point.y / 50) ** 2 - 1)).toBeLessThan(1e-9);
        expect(point.x).toBeCloseTo(point.y, 9);
    });

    test("a curve runs from its start to its elbow, meeting the flat line level", () => {

        const curve = Geometry.getCurve({ x: 0, y: 0 }, { x: 0, y: -1 }, { x: 100, y: -80 }, 1, "Smooth", 0);

        near(Geometry.getPointAt(curve.start, curve.control1, curve.control2, curve.end, 0), { x: 0, y: 0 });
        near(Geometry.getPointAt(curve.start, curve.control1, curve.control2, curve.end, 1), { x: 100, y: -80 });

        // The last control point is level with the elbow, before it on the line's side.
        expect(curve.control2.y).toBe(-80);
        expect(curve.control2.x).toBeLessThan(100);
    });

    test("a straight curve is the line from its start to its elbow", () => {

        const curve = Geometry.getCurve({ x: 0, y: 0 }, { x: 0, y: -1 }, { x: 90, y: 30 }, 1, "Straight", 0);

        near(curve.middle, { x: 45, y: 15 });
    });

    test("a bent curve's middle is the bend from the unbent one's, and the bend found again from it", () => {

        const args = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 120, y: 60 }, 1, "Loose"];
        const unbent = Geometry.getCurve(...args, 0);
        const bent = Geometry.getCurve(...args, 25);
        const shift = Math.hypot(bent.middle.x - unbent.middle.x, bent.middle.y - unbent.middle.y);

        expect(shift).toBeCloseTo(25, 6);
        expect(Geometry.getBendThrough(unbent, bent.middle)).toBeCloseTo(25, 6);
    });

    test("a tapered outline is as wide as asked at each end", () => {

        const curve = Geometry.getCurve({ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 200, y: 0 }, 1, "Straight", 0);
        const outline = Geometry.getTaperedOutline(curve, 20, 4);
        const points = outline.points;
        const half = points.length / 2;

        // The left side runs forwards and the right side back, so the ends pair up.
        expect(Math.abs(points[0].y - points[points.length - 1].y)).toBeCloseTo(20, 6);
        expect(Math.abs(points[half - 1].y - points[half].y)).toBeCloseTo(4, 6);
        expect(outline.path.startsWith("M")).toBe(true);
        expect(outline.path.endsWith("Z")).toBe(true);
    });

    test("a main branch's foot ends on the centre's outline, either side of its start", () => {

        const start = Ren.MindMapGeometry.getEllipseEdgePoint(100, 50, { x: 1, y: -2 });
        const curve = Geometry.getCurve(start, { x: 0, y: -1 }, { x: -150, y: -160 }, -1, "Smooth", 0);
        const points = Geometry.getTaperedOutline(curve, 26, 5, { x: 100, y: 50 }).points;
        const onOutline = (point) => (point.x / 100) ** 2 + (point.y / 50) ** 2;
        const feet = [points[0], points[points.length - 2]];

        feet.forEach(foot => expect(Math.abs(onOutline(foot) - 1)).toBeLessThan(1e-9));

        // As far apart as half as much again as the branch is thick there, along the outline.
        expect(Math.hypot(feet[0].x - feet[1].x, feet[0].y - feet[1].y)).toBeGreaterThan(26);

        // Closed inside the centre, out of sight.
        expect(onOutline(points[points.length - 1])).toBeLessThan(1);
    });

    test("a main branch's foot curves inwards from the centre's outline, with no bulge", () => {

        // Leaving the centre at a slant, as most main branches do.
        const start = Ren.MindMapGeometry.getEllipseEdgePoint(100, 50, { x: -1, y: -2 });
        const curve = Geometry.getCurve(start, { x: -0.45, y: -0.9 }, { x: -260, y: -120 }, -1, "Smooth", 0);
        const points = Geometry.getTaperedOutline(curve, 26, 5, { x: 100, y: 50 }).points;
        const sides = [
            points.slice(0, 13),
            points.slice(points.length - 14, points.length - 1).reverse()
        ];

        // Which side of the line from a to b a point is.
        const sideOf = (a, b, point) =>
            Math.sign((b.x - a.x) * (point.y - a.y) - (b.y - a.y) * (point.x - a.x));

        sides.forEach(side => {

            const foot = side[0];
            const join = side[side.length - 1];

            // The branch's own middle is inside the curve, and the side never crosses to the
            // outside of the straight line from its foot to where it joins the branch.
            const inside = sideOf(foot, join, curve.start);

            side.slice(1, -1).forEach(point =>
                expect(sideOf(foot, join, point)).not.toBe(-inside));
        });
    });

    test("each level of branch is no thicker than the one it comes off", () => {

        for (let depth = 0; depth < 5; depth++) {

            expect(Geometry.getStartWidth(depth)).toBeGreaterThanOrEqual(Geometry.getLineWidth(depth));

            if (depth > 0) {
                expect(Geometry.getStartWidth(depth)).toBe(Geometry.getLineWidth(depth - 1));
            }
        }
    });
});
