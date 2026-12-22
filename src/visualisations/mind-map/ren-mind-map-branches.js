/**
 * The tree of a mind map's branches (see Ren.CreateMindMap), kept as a flat list, each branch
 * naming its parent by its ID, or naming none where it comes off the centre.
 */
Ren.MindMapBranches = (() => {

    // The colours main branches are given in turn, where they have none of their own and the map
    // has no other colour scheme.
    const PALETTE = ["#3F5FBF", "#D6204F", "#3DB83D", "#8E44AD", "#E67E22", "#16A085"];

    const getById = (branches, id) => branches.find(branch => branch.id === id) ?? null;

    const getChildren = (branches, parentId) =>
        branches.filter(branch => (branch.parentId ?? null) === (parentId ?? null));

    /**
     * Gets a branch's depth: 0 for a main branch, 1 for one off a main branch, and so on.
     */
    const getDepth = (branches, id) => {

        let depth = 0;
        let branch = getById(branches, id);

        while (branch?.parentId && depth <= branches.length) {

            branch = getById(branches, branch.parentId);
            depth++;
        }

        return depth;
    };

    /**
     * Gets the IDs of a branch's branches, theirs, and so on.
     */
    const getDescendantIds = (branches, id) => {

        const ids = [];
        const pending = [id];

        while (pending.length) {

            const children = getChildren(branches, pending.shift());

            for (let i = 0; i < children.length; i++) {

                if (ids.includes(children[i].id)) continue;

                ids.push(children[i].id);
                pending.push(children[i].id);
            }
        }

        return ids;
    };

    /**
     * Gets the branches with each one's parent before it, leaving out any whose parent isn't
     * there.
     */
    const getInDrawingOrder = (branches) => {

        const childrenByParentId = new Map();

        for (let i = 0; i < branches.length; i++) {

            const parentId = branches[i].parentId ?? null;
            const siblings = childrenByParentId.get(parentId);

            if (siblings) {
                siblings.push(branches[i]);
            }
            else {

                childrenByParentId.set(parentId, [branches[i]]);
            }
        }

        const ordered = [];

        const addChildren = (parentId) => {

            const children = childrenByParentId.get(parentId);

            if (!children) return;

            // Added once, even where two branches have the same ID.
            childrenByParentId.delete(parentId);
            ordered.push(...children);
        };

        addChildren(null);

        // Goes on to the branches added along the way.
        for (let i = 0; i < ordered.length; i++) addChildren(ordered[i].id);

        return ordered;
    };

    /**
     * Gets a value indicating whether a branch can be moved onto another parent, or onto the
     * centre where newParentId is null: not onto itself, its own branches, or the parent it has.
     */
    const canMove = (branches, id, newParentId) => {

        if (newParentId === id) return false;
        if ((getById(branches, id)?.parentId ?? null) === (newParentId ?? null)) return false;
        if (newParentId === null) return true;

        return !!getById(branches, newParentId) &&
            !getDescendantIds(branches, id).includes(newParentId);
    };

    /**
     * Gets the colour schemes a map's colourScheme chooses from: Ren.ColourSchemes, but with the
     * map's own palette as the default.
     */
    const getColourSchemes = () =>
        [{ name: "Standard", palette: PALETTE }].concat(Ren.ColourSchemes.slice(1));

    /**
     * Gets a main branch's default colour, by its place among them and the map's colour scheme.
     */
    const getDefaultColour = (index, colourScheme) => {

        const schemeIndex = Ren.ColourSchemeColours.getSchemeIndex(colourScheme);

        return schemeIndex === 0
            ? PALETTE[index % PALETTE.length]
            : Ren.ColourSchemeColours.getDefaultColour(index, schemeIndex);
    };

    /**
     * Gets the colour a branch is drawn in: its own, or else its parent's, or for a main branch
     * the colour scheme's colour for its place among them.
     */
    const getColour = (branches, id, colourScheme) => {

        let branch = getById(branches, id);
        let steps = 0;

        while (branch && steps++ <= branches.length) {

            if (branch.colour) return branch.colour;

            if (!branch.parentId) {

                const index = getChildren(branches, null).indexOf(branch);

                return getDefaultColour(Math.max(index, 0), colourScheme);
            }

            branch = getById(branches, branch.parentId);
        }

        return getDefaultColour(0, colourScheme);
    };

    /**
     * Turns a branch round left to right where it comes off its parent, as when its parent's line
     * has turned round: its elbow goes to the other side, its line the other way if it is set to go
     * one way, and its bend to the other side.
     */
    const mirror = (branch) => {

        if (Number(branch.x)) branch.x = -Number(branch.x);
        if (Number(branch.bend)) branch.bend = -Number(branch.bend);

        if (branch.side === "Left") {
            branch.side = "Right";
        }
        else if (branch.side === "Right") {

            branch.side = "Left";
        }
    };

    /**
     * Removes a branch and its branches, theirs, and so on.  Gets the branches left.
     */
    const remove = (branches, id) => {

        const removedIds = [id].concat(getDescendantIds(branches, id));

        return branches.filter(branch => !removedIds.includes(branch.id));
    };

    return {
        PALETTE,
        getById,
        getChildren,
        getDepth,
        getDescendantIds,
        getInDrawingOrder,
        canMove,
        getColourSchemes,
        getColour,
        mirror,
        remove
    };
})();
