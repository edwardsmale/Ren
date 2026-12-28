/**
 * Creates a small non-modal popup window of colours for a grid, and optionally a checkbox which
 * enables them, all taking effect as they are changed.  The OK button only closes the window, as do
 * its title bar, Enter and Escape.
 *
 * Options: { title, checkbox, colours, reset, point }.  The checkbox is { label, isChecked,
 * onChange }, or left out.  Each of the colours is the options of a Ren.CreateColourRow.  The
 * window opens below and to the right of the point, so that the grid can be seen changing.
 */
Ren.CreateGridColoursPopupWindow = (options) => {

    const { title, checkbox, colours, reset, point } = options;

    const gap = 24;

    let colourRows = [];

    const renderContent = (contentContainer, popup) => {

        const content = Ren.HtmlTemplateFunctions.reifyHtmlTemplate("GridColoursPopup", {
            checkboxLabel: checkbox?.label ?? null
        });

        const enableCheckbox = content.querySelector(".js-ren-grid-colours-popup-enable");

        colourRows = colours.map(Ren.CreateColourRow);

        const showCheckbox = () => {

            if (!checkbox) return;

            const isChecked = checkbox.isChecked();

            enableCheckbox.checked = isChecked;
            colourRows.forEach(row => row.setDisabled(!isChecked));
        };

        enableCheckbox?.addEventListener("change", () => {

            checkbox.onChange(enableCheckbox.checked);
            showCheckbox();
        });

        content.querySelector(".js-ren-grid-colours-popup-reset").addEventListener("click", () => {

            reset();
            showCheckbox();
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

        showCheckbox();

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
