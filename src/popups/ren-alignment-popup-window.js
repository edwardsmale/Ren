/**
 * Creates a small non-modal popup window for the alignment and padding of a grid's cells or column
 * headings, which take effect as they are changed.  The OK button only closes the window, as do
 * its title bar, Enter and Escape.
 *
 * Options: { title, hasTextStyle, getAlignment, setAlignment, point }.  getAlignment returns the
 * { alignment, padding } to show, along with { isBold, colour, background } where hasTextStyle is
 * true, which offers those too.  setAlignment is given whichever of them the user has changed, or
 * nulls for them all to go back to the defaults.  The window opens below and to the right of the
 * point, so that what was clicked there can be seen changing.
 */
Ren.CreateAlignmentPopupWindow = (options) => {

    const { title, hasTextStyle, getAlignment, setAlignment, point } = options;

    const gap = 24;

    // Set where the window has colours to pick.
    let closeColourPickers = null;

    /**
     * Sets up the text style's checkbox and colours.  Returns a function that shows them as they
     * are.
     */
    const setUpTextStyle = (content) => {

        const boldCheckbox = content.querySelector(".js-ren-alignment-popup-bold");

        boldCheckbox.addEventListener("change", () =>
            setAlignment({ isBold: boldCheckbox.checked }));

        const createColourRow = (name, label, pickerTitle, initialPickerColour) =>
            Ren.CreateColourRow({
                label,
                placeholder: "Default",
                pickerTitle,
                initialPickerColour,
                qaClassName: "qa-ren-alignment-" + name,
                getColour: () => getAlignment()[name],
                onChange: (colour) => setAlignment({ [name]: colour })
            });

        const colours = [
            createColourRow("colour", "Text", "Text colour", "#000000"),
            createColourRow("background", "Background", "Background colour", "#ffffff")
        ];

        content.querySelector(".js-ren-alignment-popup-text-style")
            .append(...colours.map(colour => colour.element));

        closeColourPickers = () => colours.forEach(colour => colour.closeColourPicker());

        return () => {

            boldCheckbox.checked = getAlignment().isBold;
            colours.forEach(colour => colour.showColour());
        };
    };

    const renderContent = (contentContainer, popup) => {

        const content = Ren.HtmlTemplateFunctions.reifyHtmlTemplate("AlignmentPopup", {
            hasTextStyle: !!hasTextStyle
        });

        const showTextStyle = hasTextStyle ? setUpTextStyle(content) : null;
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

            setAlignment({
                alignment: null,
                padding: null,
                ...(hasTextStyle && { isBold: null, colour: null, background: null })
            });

            const { alignment, padding } = getAlignment();

            showAlignment(alignment);
            paddingRow.showValue(padding);
            showTextStyle?.();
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
        showTextStyle?.();

        contentContainer.appendChild(content);
    };

    Ren.PopupWindow(
        "ren-alignment-popup",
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
            onClose: () => closeColourPickers?.()
        }
    );
};
