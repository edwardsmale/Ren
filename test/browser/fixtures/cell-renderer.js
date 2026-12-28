// The cell renderers cell-renderer.json's columns name, which record what's done to their controls.
window.controlEvents = [];

Ren.Extensions.registerCellRenderer("test-checkbox", ({ value, isGroupRow }) => {

    const checkbox = Ren.HtmlUtils.create("input")
        ._attr("type", "checkbox")
        ._addClass(isGroupRow ? "test-group-checkbox" : "test-checkbox");

    checkbox.addEventListener("change", () => {
        window.controlEvents.push(`${value} ${checkbox.checked}`);
    });

    return checkbox;
});

// Only one row has a button, the first unless a test changes it, whose icon is an SVG element, as many buttons' are.
Ren.Extensions.registerCellRenderer("test-button", ({ value, rowVals }) => {

    if (rowVals.Id !== (window.buttonRowId ?? 1)) return null;

    const button = Ren.HtmlUtils.create("button")
        ._addClass("test-button")
        ._html("<svg width=\"12\" height=\"12\"><rect width=\"12\" height=\"12\" /></svg>");

    button.addEventListener("click", () => window.controlEvents.push(`Clicked ${value}`));

    return button;
});

Ren.Extensions.registerCellRenderer("test-text-box", () => Ren.HtmlUtils.create("input")._addClass("test-text-box"));
