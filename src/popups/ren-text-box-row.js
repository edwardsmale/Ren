/**
 * Creates a labelled text box for a popup window, as { element, update }, where update shows the
 * current text.  Options: { label, qaClassName, getValue, getPlaceholder, onChange }.  onChange is
 * called as the text is typed.
 */
Ren.CreateTextBoxRow = (options) => {

    const label = Ren.HtmlUtils.create("label")._addClass("ren-text-box-row");
    const text = Ren.HtmlUtils.create("span")._text(options.label);

    const input = Ren.HtmlUtils.create("input")
        ._attr("type", "text")
        ._addClass("ren-text-box-row__input", options.qaClassName);

    input.addEventListener("input", () => options.onChange(input.value));
    label.append(text, input);

    const update = () => {

        input.placeholder = options.getPlaceholder();

        // What is being typed is left as it is.
        if (document.activeElement !== input) input.value = options.getValue();
    };

    update();

    return { element: label, update };
};
