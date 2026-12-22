/**
 * The items of a mind map's context menu (see Ren.CreateMindMap), for whichever part of it was
 * right-clicked.
 */
Ren.MindMapMenu = (map) => {

    const Geometry = Ren.MindMapGeometry;

    const { visualisation, isPicking } = map;
    const { showInfoPopupTheme } = map.infoPopups;
    const { attachLabel } = map.labels;
    const { hasSavedPosition } = map.renderer;
    const {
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
    } = map.editing;
    const { startMoving, startAttaching } = map.picking;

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

    const appearanceMenuItems = [
        Ren.ContextMenuItems_ColourScheme.getMenuItem(visualisation, {
            id: "mind-map-colour-scheme",
            schemes: Ren.MindMapBranches.getColourSchemes(),
            applyScheme: applyColourScheme,
            onChanged: change
        }),
        Ren.ContextMenuItems_VisualisationEffects.getAppearanceMenuItem(visualisation)
    ];

    const getMenuItems = () => {

        if (isPicking()) return [];

        const target = map.menuTarget;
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
            }] : []),
            ...appearanceMenuItems
        );

        return items;
    };

    return {
        getMenuItems
    };
};
