/**
 * Creates a small popup window of a list of checkboxes, each of which takes effect as it is
 * toggled.  A click outside the window, its title bar or Escape closes it.  Options: { title,
 * className, items, textBox, leftPos, topPos, refreshOn, onClose }.  Each of the items is { label,
 * isChecked, onToggle, onRightClick }, of which onRightClick can be left out. textBox, which can be
 * left out, is the options of a Ren.CreateTextBoxRow beneath the list.  refreshOn is the message
 * events that can change what is shown.
 */
Ren.CreateCheckboxListPopupWindow = (options) => {

    const { title, className, items, textBox, leftPos, topPos, refreshOn = [], onClose } = options;

    const renderContent = (contentContainer) => {

        const textBoxRow = textBox ? Ren.CreateTextBoxRow(textBox) : null;

        const list = Ren.CheckboxList.createList();

        const update = () => {

            // All of them, as one can depend on another.
            items.forEach((item, i) =>
                Ren.CheckboxList.showChecked(list.children[i], item.isChecked()));

            textBoxRow?.update();
        };

        items.forEach(item => {

            const element = Ren.CheckboxList.createItem(item.label, item.isChecked(), () => {

                item.onToggle();
                update();
            });

            if (item.onRightClick) {

                Ren.SuppressContextMenu(element);

                element.addEventListener("contextmenu", (e) => {

                    // Ctrl+right-click shows the browser's own menu.
                    if (e.ctrlKey) return;

                    item.onRightClick();
                    update();
                });
            }

            list.appendChild(element);
        });

        contentContainer.appendChild(list);

        if (textBoxRow) contentContainer.appendChild(textBoxRow.element);

        // Registered from here so that they go when the window closes.
        refreshOn.forEach(event => event.handle(() => update()));
    };

    return Ren.PopupWindow(
        `ren-checkbox-list-popup ${className}`,
        renderContent,
        title,
        {
            leftPos,
            topPos,
            autoSized: true,
            isResizable: false,
            verticalScrollbar: false,
            horizontalScrollbar: false,
            closeWhenFocusLost: true,
            onClose
        }
    );
};
