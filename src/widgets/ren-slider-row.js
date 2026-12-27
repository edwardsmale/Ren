/**
 * Creates a row of a label, a slider and a number field for the same value, for a settings popup.
 * It goes in an element with the ren-slider-rows class, which lines its rows up.  Double-clicking
 * the slider's knob sets the default value.
 *
 * Options: { label, unitLabel, min, max, value, defaultValue, qaClassName, onChange }.  onChange is
 * given each value the user sets.
 *
 * Returns the element, showValue, which shows a value set elsewhere, and setDisabled.
 */
Ren.CreateSliderRow = (options) => {

    const { min, max, defaultValue, onChange } = options;

    const element = Ren.HtmlTemplateFunctions.reifyHtmlTemplate("SliderRow", {
        label: options.label,
        unitLabel: options.unitLabel,
        min,
        max,
        qaClassName: options.qaClassName
    });

    const inputField = element.querySelector(".js-ren-slider-row-input");
    const slider = element.querySelector(".js-ren-slider-row-slider");

    const showValue = (value) => {

        inputField.value = value;
        slider.value = value;
    };

    showValue(options.value);

    slider.addEventListener("input", () => {

        inputField.value = slider.value;
        onChange(parseFloat(slider.value));
    });

    // Gets a value indicating whether a mouse event is over the slider's knob, which is as wide as
    // the range-slider is high.
    const isOverKnob = (e) => {

        const bounds = slider.getBoundingClientRect();
        const knobWidth = bounds.height;
        const fraction = (parseFloat(slider.value) - min) / (max - min);
        const knobCentre = bounds.left + knobWidth / 2 + fraction * (bounds.width - knobWidth);

        return Math.abs(e.clientX - knobCentre) <= knobWidth / 2;
    };

    slider.addEventListener("dblclick", e => {

        if (!isOverKnob(e)) return;

        showValue(defaultValue);
        onChange(defaultValue);
    });

    // A half-typed or out-of-range number is ignored rather than applied.
    inputField.addEventListener("input", () => {

        const value = parseFloat(inputField.value);

        if (isNaN(value) || value < min || value > max) return;

        slider.value = value;
        onChange(value);
    });

    const setDisabled = (isDisabled) => {

        inputField.disabled = isDisabled;
        slider.disabled = isDisabled;
        element.classList.toggle("ren-slider-row--disabled", isDisabled);
    };

    return {
        element,
        showValue,
        setDisabled
    };
};
