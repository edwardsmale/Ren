/**
 * A list of checkboxes with their labels beside them, each toggled by pressing anywhere in its row.
 * Used by the show/hide columns window and Ren.CreateCheckboxListPopupWindow.
 */
Ren.CheckboxList = (() => {

    const ITEM_CLASS = "ren-checkbox-list__item";
    const CHECKED_CLASS = "ren-checkbox-list__item--checked";

    /**
     * Creates the list's element, which is empty.
     */
    const createList = () => Ren.HtmlUtils.create("ul")._addClass("ren-checkbox-list");

    /**
     * Shows an item as checked or not.
     */
    const showChecked = (item, isChecked) => {

        item.classList.toggle(CHECKED_CLASS, isChecked);
        item.querySelector("input").checked = isChecked;
    };

    /**
     * Creates an item, which calls onToggle when pressed, or when Space is pressed on its checkbox.
     * It is left to the caller to show the change with showChecked.
     */
    const createItem = (label, isChecked, onToggle) => {

        const item = Ren.HtmlUtils.create("li")._addClass(ITEM_CLASS);
        const checkbox = Ren.HtmlUtils.create("input")._attr("type", "checkbox");

        item.append(checkbox, document.createTextNode(` ${label}`));

        showChecked(item, isChecked);

        item.addEventListener("mousedown", (e) => {

            if (e.which === 3) return; // Ignore right-clicks.
            e.stopPropagation();

            onToggle();
        });

        // Only from the keyboard, as the checkbox ignores the mouse (see ren-checkbox-list.scss).
        checkbox.addEventListener("change", () => onToggle());

        return item;
    };

    return {
        createList,
        createItem,
        showChecked
    };
})();
