/**
 * Picks a branch of a mind map (see Ren.CreateMindMap), or its centre, with the mouse: the new
 * parent of a branch being moved, or the branch a label is being attached to.
 */
Ren.MindMapPicking = (map) => {

    const Branches = Ren.MindMapBranches;

    const PICKING_CLASS_NAME = "ren-mind-map--picking";

    const {
        element,
        centreElement,
        hintElement,
        getBranches,
        getLabel,
        notifyChanged
    } = map;
    const { attachLabel } = map.labels;
    const { render } = map.renderer;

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

        if (target.closest(map.centreSelector)) {
            return { id: null };
        }

        return null;
    };

    const clearPickTargets = () => {

        element.querySelectorAll("." + map.pickTargetClassName)
            .forEach(pickTarget => pickTarget.classList.remove(map.pickTargetClassName));
    };

    const showBranchAsPickTarget = (branchId) => {

        element.querySelectorAll("[data-branch-id='" + CSS.escape(branchId) + "']")
            .forEach(branchElement => branchElement.classList.add(map.pickTargetClassName));
    };

    const showPickTarget = (pickTarget) => {

        clearPickTargets();

        if (!pickTarget) return;

        if (map.attachingLabelId !== null ? pickTarget.id === null
            : !Branches.canMove(getBranches(), map.movingBranchId, pickTarget.id)) {

            return;
        }

        if (pickTarget.id === null) {

            centreElement.classList.add(map.pickTargetClassName);
            return;
        }

        showBranchAsPickTarget(pickTarget.id);
    };

    const stopPicking = () => {

        map.movingBranchId = null;
        map.attachingLabelId = null;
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

        const layout = map.layouts.get(branch.id);
        const newAttachPoint = newParentId ? map.layouts.get(newParentId).lineEnd : { x: 0, y: 0 };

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

        map.movingBranchId = branch.id;
        startPicking("Click the branch to move \"" + (branch.text ?? "") + "\" onto, or the centre.");
    };

    const startAttaching = (label) => {

        map.attachingLabelId = label.id;
        startPicking("Click the branch to attach the " + (label.isInfoIcon ? "icon" : "label") + " to.");
    };

    const showAttachTarget = (branch) => {

        clearPickTargets();

        if (branch) showBranchAsPickTarget(branch.id);
    };

    /**
     * Shows what the mouse is over as what would be picked, where it can be.
     */
    const showPickTargetAt = (target) => showPickTarget(getPickTarget(target));

    /**
     * Moves the branch being moved, or attaches the label being attached, onto what was clicked,
     * where it can be, and stops picking.
     */
    const pickAt = (target) => {

        const pickTarget = getPickTarget(target);

        if (map.attachingLabelId !== null) {

            const label = getLabel(map.attachingLabelId);

            if (label && pickTarget?.id) {

                attachLabel(label, pickTarget.id);
                notifyChanged();
            }
        }
        else {

            const branch = Branches.getById(getBranches(), map.movingBranchId);

            if (branch && pickTarget && Branches.canMove(getBranches(), branch.id, pickTarget.id)) {

                moveBranch(branch, pickTarget.id);
                notifyChanged();
            }
        }

        stopPicking();
    };

    return {
        clearPickTargets,
        showAttachTarget,
        showPickTargetAt,
        pickAt,
        startMoving,
        startAttaching
    };
};
