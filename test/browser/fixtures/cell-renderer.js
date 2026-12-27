// The cell renderers cell-renderer.json's columns name, which record what's done to their controls.
window.controlEvents = [];

Ren.Extensions.registerCellRenderer("test-checkbox", ({ value, isGroupRow }) => {

    const checkbox = document.createElement("input");

    checkbox.type = "checkbox";
    checkbox.className = isGroupRow ? "test-group-checkbox" : "test-checkbox";

    checkbox.addEventListener("change", () => {
        window.controlEvents.push(`${value} ${checkbox.checked}`);
    });

    return checkbox;
});

// Only the first row has a button, whose icon is an SVG element, as many buttons' are.
Ren.Extensions.registerCellRenderer("test-button", ({ value, rowVals }) => {

    if (rowVals.Id !== 1) return null;

    const button = document.createElement("button");

    button.className = "test-button";
    button.innerHTML = "<svg width=\"12\" height=\"12\"><rect width=\"12\" height=\"12\" /></svg>";
    button.addEventListener("click", () => window.controlEvents.push(`Clicked ${value}`));

    return button;
});

Ren.Extensions.registerCellRenderer("test-text-box", () => {

    const input = document.createElement("input");

    input.className = "test-text-box";

    return input;
});
