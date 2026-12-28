/**
 * Creates a small non-modal popup window for a font, with a row for each of its settings, showing
 * its value and a button opening a menu of its options.  The OK button only closes the window, as
 * do its title bar and Escape.
 * Options: { title, menuItems, colour, reset, point, visualisation }.  The menu items are those of
 * the rows (see Ren.MenuSettingsModel), and colour is the options of a Ren.CreateColourRow.  The
 * rows follow changes made to the visualisation elsewhere.  The window opens below and to the right
 * of the point, so that the font can be seen changing.
 */
Ren.CreateFontPopupWindow = (options) => {

    const { title, menuItems, colour, reset, point, visualisation } = options;

    const gap = 24;

    const colourRow = Ren.CreateColourRow(colour);

    let isClosed = false;

    const renderContent = (contentContainer, popup) => {

        const content = Ren.HtmlTemplateFunctions.reifyHtmlTemplate("FontPopup", {});
        const memory = new Map();

        const refresh = () => {

            form.update(Ren.MenuSettingsModel.build(menuItems, { memory }));

            // A colour being typed is left as it is.
            if (!colourRow.element.contains(document.activeElement)) colourRow.showColour();
        };

        const form = Ren.MenuSettingsForm(content.querySelector(".js-ren-font-popup-form"), {
            onChanged: () => refresh()
        });

        content.querySelector(".js-ren-font-popup-colour").appendChild(colourRow.element);

        content.querySelector(".js-ren-font-popup-reset").addEventListener("click", () => {

            reset();
            refresh();
        });

        content.querySelector(".js-ren-font-popup-ok")
            .addEventListener("click", () => popup.closeWindow());

        Ren.Messages.Events.visualisationSettingsChanged.handle((changedVisualisation) => {

            if (isClosed) return false;
            if (changedVisualisation === visualisation) refresh();
        });

        refresh();

        contentContainer.appendChild(content);
    };

    Ren.PopupWindow(
        "ren-font-popup",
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
            onClose: () => {

                isClosed = true;
                colourRow.closeColourPicker();
            }
        }
    );
};
