/**
 * Creates a small non-modal popup window of a slider for each of a visualisation's CSS filter
 * effects (see Ren.VisualisationEffects), which take effect as they are changed.  The OK button
 * only closes the window, as do its title bar, Enter and Escape, and the effects are committed as
 * it closes.
 */
Ren.CreateVisualisationEffectsPopupWindow = (visualisation, centredOnPoint) => {

    const effects = Ren.VisualisationEffects.EFFECTS;

    let hasChanged = false;

    const setEffectValue = (effect, value) => {

        visualisation[effect.property] = value;
        hasChanged = true;

        Ren.VisualisationEffects.applyEffects(visualisation);
    };

    /**
     * Renders the row of one effect, returning a function that shows a value set elsewhere.
     */
    const renderEffectRow = (rowsElement, effect) => {

        const row = Ren.CreateSliderRow({
            label: effect.label,
            unitLabel: effect.unitLabel,
            min: effect.min,
            max: effect.max,
            value: Ren.VisualisationEffects.getValue(visualisation, effect),
            defaultValue: Ren.VisualisationEffects.getDefaultValue(effect),
            qaClassName: "qa-ren-visualisation-effects",
            onChange: value => setEffectValue(effect, value)
        });

        rowsElement.appendChild(row.element);

        return row.showValue;
    };

    const renderContent = (contentContainer, popup) => {

        const content =
            Ren.HtmlTemplateFunctions.reifyHtmlTemplate("VisualisationEffectsPopup", {});
        const rowsElement = content.querySelector(".js-ren-visualisation-effects-popup-rows");

        const showValues = [];

        for (let i = 0; i < effects.length; i++) {

            showValues.push(renderEffectRow(rowsElement, effects[i]));
        }

        const resetButton = content.querySelector(".js-ren-visualisation-effects-popup-reset");

        resetButton.addEventListener("click", () => {

            for (let i = 0; i < effects.length; i++) {

                const defaultValue = Ren.VisualisationEffects.getDefaultValue(effects[i]);

                visualisation[effects[i].property] = defaultValue;
                showValues[i](defaultValue);
            }

            hasChanged = true;

            Ren.VisualisationEffects.applyEffects(visualisation);
        });

        content.querySelector(".js-ren-visualisation-effects-popup-ok")
            .addEventListener("click", () => popup.closeWindow());

        content.addEventListener("keydown", e => {

            e.stopPropagation();

            if (e.key === "Escape" || (e.key === "Enter" && e.target.tagName !== "BUTTON")) {

                e.preventDefault();
                popup.closeWindow();
            }
        });

        contentContainer.appendChild(content);
    };

    Ren.PopupWindow(
        "ren-visualisation-effects-popup",
        renderContent,
        "Effects",
        {
            width: 320,
            height: 248,
            centred: false,
            centredOnPoint: centredOnPoint || null,
            isResizable: false,
            verticalScrollbar: false,
            horizontalScrollbar: false,
            onClose: () => {

                if (hasChanged) Ren.VisualisationSettingsSynchroniser.commitChange(visualisation);
            }
        }
    );
};
