Ren.CreateStatBar = (_tabularData, visualisation) => {

    const items = Ren.HtmlUtils.create("div")
        ._addClass("ren-stat-bar__items");

    // Made once, and only its values replaced, so that what is attached to it lasts.
    const container = Ren.HtmlUtils.create("div")
        ._addClass("ren-stat-bar__container")
        ._append(Ren.HtmlUtils.create("div")
            ._addClass("ren-stat-bar__contents")
            ._append(items)
        );

    const element = Ren.HtmlUtils.create("div")
        ._addClass("ren-stat-bar")
        ._append(container);

    const updateContents = (statBarValues) => {

        items.innerHTML = statBarValues
            .map((value) => `<div class="ren-stat-bar__value">${value}</div>`)
            .join("");
    };

    const gridSetVisualisation = visualisation.gridSetVisualisation;

    const mover = gridSetVisualisation
        ? Ren.StatBarMover(visualisation, gridSetVisualisation, container)
        : null;

    Ren.AddContextMenuItems(container, () => {

        const statBarMenuItems = [{
            text: "Hide Stat Bar",
            action: () => {

                if (gridSetVisualisation) {
                    gridSetVisualisation.statBar = false;
                }

                Ren.VisualisationSettingsSynchroniser.commitChange(visualisation);
            }
        }];

        if (mover?.isMoved()) {

            statBarMenuItems.push({
                text: "Reset position",
                id: "stat-bar-reset-position",
                action: mover.resetPosition
            });
        }

        return statBarMenuItems;
    });

    Ren.Messages.Events.selectedValuesChanged.handle((dataGridGuid, getStatBarValues) => {

        if (visualisation.isDestroyed) return false;

        if (dataGridGuid !== visualisation.sourceVisualisationGuid) return;

        const statBarValues = getStatBarValues();

        updateContents(statBarValues);
    });

    return {
        element
    };
};
