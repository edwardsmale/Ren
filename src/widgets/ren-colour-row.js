/**
 * Creates a row of a label, a swatch and a text field for a colour, for a settings popup.  Clicking
 * the swatch or the field opens the colour picker, and emptying the field unsets the colour.
 *
 * Options: { label, placeholder, pickerTitle, initialPickerColour, hasClearButton, qaClassName,
 * getColour, onChange }.  The placeholder shows while no colour is set, when the picker starts from
 * initialPickerColour.  onChange is given each colour the user sets, or null.
 *
 * Returns the element, showColour, which shows the colour as getColour now gives it, setDisabled,
 * and closeColourPicker, to be called as the popup closes.
 */
Ren.CreateColourRow = (options) => {

    const { getColour, onChange } = options;

    // Only this row's, as another window may be open for something else's colours.
    const pickerGroup = Ren.RandomUtils.generateRandomClassName("colour-row-");

    const element = Ren.HtmlTemplateFunctions.reifyHtmlTemplate("ColourRow", {
        label: options.label,
        placeholder: options.placeholder,
        hasClearButton: !!options.hasClearButton,
        qaClassName: options.qaClassName
    });

    const swatch = element.querySelector(".js-ren-colour-row-swatch");
    const input = element.querySelector(".js-ren-colour-row-input");
    const clearButton = element.querySelector(".js-ren-colour-row-clear");

    const setColour = (colour) => {

        swatch.style.background = colour || "";
        onChange(colour);
    };

    const showColour = () => {

        const colour = getColour();

        input.value = colour || "";
        swatch.style.background = colour || "";
    };

    // A half-typed colour is ignored rather than applied.
    input.addEventListener("input", () => {

        const colour = input.value.trim();

        if (colour && !Ren.Colours.toRgb(colour)) return;

        setColour(colour || null);

        if (colour) Ren.Messages.Requests.showColourPickerColour.notify(pickerGroup, colour);
    });

    const openColourPicker = () => Ren.Messages.Requests.colourPickerWindow.notify(
        pickerGroup,
        options.pickerTitle,
        getColour() || options.initialPickerColour,
        swatch
    );

    const closeColourPicker = () =>
        Ren.Messages.Requests.closeColourPickerWindow.notify(pickerGroup);

    swatch.addEventListener("click", openColourPicker);

    // A colour can still be typed, as the field keeps the focus.
    input.addEventListener("click", openColourPicker);

    clearButton?.addEventListener("click", () => {

        closeColourPicker();
        input.value = "";
        setColour(null);
    });

    Ren.Messages.Events.colourPicked.handle((colourPickerGroup, colour) => {

        if (colourPickerGroup !== pickerGroup) return;

        input.value = colour;
        setColour(colour);
    });

    const setDisabled = (isDisabled) => {

        if (isDisabled) closeColourPicker();

        swatch.disabled = isDisabled;
        input.disabled = isDisabled;
        if (clearButton) clearButton.disabled = isDisabled;
        element.classList.toggle("ren-colour-row--disabled", isDisabled);
    };

    showColour();

    return {
        element,
        showColour,
        setDisabled,
        closeColourPicker
    };
};
