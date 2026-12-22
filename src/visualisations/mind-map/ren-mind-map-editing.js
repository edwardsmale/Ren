/**
 * Edits a mind map (see Ren.CreateMindMap): its text, HTML, styles and colours, and which branches
 * and labels it has.
 */
Ren.MindMapEditing = (map) => {

    const Branches = Ren.MindMapBranches;

    // The angles new main branches are put at in turn, clockwise from the right, in degrees.
    const NEW_MAIN_BRANCH_ANGLES = [-35, 35, 145, 215, -70, 70, 110, 250];

    const {
        visualisation,
        isEditable,
        element,
        surface,
        textElements,
        getBranches,
        getLabels,
        notifyChanged
    } = map;
    const { getAttachedLabels, getLabelBox, setLabelPosition, attachLabel } = map.labels;
    const { getCentreRadii, getTextBox } = map.layout;
    const { render } = map.renderer;

    const createId = (prefix) => Ren.RandomUtils.generateRandomClassName(prefix);

    const change = () => {

        render();
        notifyChanged();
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

        Ren.TextPropertyEditor.open(title, owner, propertyName, change);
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

            const side = map.layouts.get(parent.id)?.side ?? 1;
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

        const layout = map.layouts.get(label.branchId);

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

    /**
     * Shows the map in a colour scheme's colours, its branches giving up any of their own.  The
     * change is left to the caller to save.
     */
    const applyColourScheme = (schemeIndex) => {

        visualisation.colourScheme = schemeIndex;
        getBranches().forEach(branch => { delete branch.colour; });
        render();
    };

    const colourPickerGroupPrefix = "mind-map-" + visualisation.visualisationGuid + "-";

    const openColourPicker = (branch) => {

        Ren.Messages.Requests.colourPickerWindow.notify(
            colourPickerGroupPrefix + branch.id,
            "Branch colour",
            Branches.getColour(getBranches(), branch.id, visualisation.colourScheme),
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

        map.origin = null;
        change();
    };

    return {
        change,
        openBranchTextEditor,
        openCentreEditor,
        openLabelEditor,
        openStylesEditor,
        addBranch,
        addLabel,
        addBranchLabel,
        removeBranch,
        removeLabel,
        applyColourScheme,
        openColourPicker,
        centreMap
    };
};
