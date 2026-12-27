/**
 * Creates a small non-modal popup window for the alignment and padding of a grid's cells or column
 * headings, which take effect as they are changed.  The OK button only closes the window, as do
 * its title bar, Enter and Escape.
 *
 * Options: { title, getAlignment, setAlignment, point }.  getAlignment returns the
 * { alignment, padding } to show, and setAlignment is given whichever of them the user has changed,
 * or nulls for both to go back to the defaults.  The window opens below and to the right of the
 * point, so that what was clicked there can be seen changing.
 */
Ren.CreateAlignmentPopupWindow = ({ title, getAlignment, setAlignment, point }) => {

    const width = 320;
    const height = 98;
    const gap = 24;

    const renderContent = (contentContainer, popup) => {

        const content = Ren.HtmlTemplateFunctions.reifyHtmlTemplate("AlignmentPopup", {});
        const buttons = content.querySelectorAll(".js-ren-alignment-popup-alignment");

        const paddingRow = Ren.CreateSliderRow({
            label: "Padding",
            unitLabel: "px",
            min: 0,
            max: Ren.DataGridAlignment.maxPadding,
            value: getAlignment().padding,
            defaultValue: 0,
            qaClassName: "qa-ren-alignment-padding",
            onChange: (value) => setAlignment({ padding: Math.round(value) })
        });

        const showAlignment = (alignment) => {

            buttons.forEach(button => {

                const isPressed = button.dataset.alignment === alignment;

                button.classList.toggle("ren-alignment-popup__alignment--selected", isPressed);
                button.setAttribute("aria-pressed", isPressed);
            });

            // Centred text has no side to pad.
            paddingRow.setDisabled(alignment === "centre");
        };

        buttons.forEach(button => button.addEventListener("click", () => {

            showAlignment(button.dataset.alignment);
            setAlignment({ alignment: button.dataset.alignment });
        }));

        content.querySelector(".js-ren-alignment-popup-reset").addEventListener("click", () => {

            setAlignment({ alignment: null, padding: null });

            const { alignment, padding } = getAlignment();

            showAlignment(alignment);
            paddingRow.showValue(padding);
        });

        content.querySelector(".js-ren-alignment-popup-ok")
            .addEventListener("click", () => popup.closeWindow());

        content.addEventListener("keydown", e => {

            e.stopPropagation();

            if (e.key === "Escape" || (e.key === "Enter" && e.target.tagName !== "BUTTON")) {

                e.preventDefault();
                popup.closeWindow();
            }
        });

        content.querySelector(".js-ren-alignment-popup-rows").append(paddingRow.element);

        showAlignment(getAlignment().alignment);

        contentContainer.appendChild(content);
    };

    Ren.PopupWindow(
        "ren-alignment-popup",
        renderContent,
        title,
        {
            width,
            height,
            centred: false,
            centredOnPoint: point
                ? { x: point.x + gap + width / 2, y: point.y + gap + height / 2 }
                : null,
            isResizable: false,
            verticalScrollbar: false,
            horizontalScrollbar: false
        }
    );
};
