/**
 * Creates a small non-modal popup window of colours for a grid, and optionally checkboxes, any of
 * which enables them, all taking effect as they are changed.  The OK button only closes the window,
 * as do its title bar, Enter and Escape.
 * Options: { title, checkboxes, colours, reset, point }.  Each of the checkboxes, which can be left
 * out, is { label, qaClassName, isChecked, onChange }.  Each of the colours is the options of a
 * Ren.CreateColourRow.  The window opens below and to the right of the point, so that the grid can
 * be seen changing.
 */
Ren.CreateGridColoursPopupWindow = (options) => {

    const { title, checkboxes = [], colours, reset, point } = options;

    const gap = 24;

    let colourRows = [];

    const renderContent = (contentContainer, popup) => {

        const content = Ren.HtmlTemplateFunctions.reifyHtmlTemplate("GridColoursPopup", {

            checkboxes
        });

        const inputs = content.querySelectorAll(".js-ren-grid-colours-popup-checkbox");

        colourRows = colours.map(Ren.CreateColourRow);

        // All of them, as one can depend on another.
        const showCheckboxes = () => {

            if (!checkboxes.length) return;

            inputs.forEach((input, i) => { input.checked = checkboxes[i].isChecked(); });

            const isAnyChecked = checkboxes.some(checkbox => checkbox.isChecked());

            colourRows.forEach(row => row.setDisabled(!isAnyChecked));
        };

        inputs.forEach((input, i) => input.addEventListener("change", () => {

            checkboxes[i].onChange(input.checked);
            showCheckboxes();
        }));

        content.querySelector(".js-ren-grid-colours-popup-reset").addEventListener("click", () => {

            reset();
            showCheckboxes();
            colourRows.forEach(row => row.showColour());
        });

        content.querySelector(".js-ren-grid-colours-popup-ok")
            .addEventListener("click", () => popup.closeWindow());

        content.addEventListener("keydown", e => {

            e.stopPropagation();

            if (e.key === "Escape" || (e.key === "Enter" && e.target.tagName !== "BUTTON")) {

                e.preventDefault();
                popup.closeWindow();
            }
        });

        content.querySelector(".js-ren-grid-colours-popup-rows")
            .append(...colourRows.map(row => row.element));

        showCheckboxes();

        contentContainer.appendChild(content);
    };

    Ren.PopupWindow(
        "ren-grid-colours-popup",
        renderContent,
        title,
        {

            // As the buttons' height is up to the page's own styles.
            autoSized: true,
            centred: !point,
            leftPos: point ? point.x + gap : null,
            topPos: point ? point.y + gap : null,
            isResizable: false,
            verticalScrollbar: false,
            horizontalScrollbar: false,
            onClose: () => colourRows.forEach(row => row.closeColourPicker())
        }
    );
};
