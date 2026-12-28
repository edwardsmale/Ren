/**
 * Opens colour picker windows just below the element each was asked for from, or above it where
 * there isn't room.  A window is linked to whatever opened it by its colour picker group alone,
 * through Ren.Messages.
 */
(() => {

    // A popup's top is that of its content, with its 26px title bar drawn above it.
    const TITLE_BAR_HEIGHT = 26;

    const ANCHOR_GAP = 8;

    // Kept clear between a window and the edges of the screen.
    const SCREEN_MARGIN = 8;

    // colourPickerGroup -> { popup, picker }
    const openWindows = new Map();

    /**
     * Gets where a window of the given size goes, in page coordinates, to be wholly on screen:
     * below its anchor, above it if there is only room there, or otherwise as low as it can be.
     */
    const getPosition = (anchorBounds, width, height) => {

        // The body in quirks mode, as reports are shown in.  Its client size leaves out the page's
        // scroll bars.
        const { clientWidth, clientHeight } =
            document.scrollingElement || document.documentElement;

        const maxLeft = clientWidth - SCREEN_MARGIN - width;
        const maxTop = clientHeight - SCREEN_MARGIN - height;
        const minTop = SCREEN_MARGIN + TITLE_BAR_HEIGHT;

        const topBelow = anchorBounds.bottom + ANCHOR_GAP + TITLE_BAR_HEIGHT;
        const topAbove = anchorBounds.top - ANCHOR_GAP - height;

        let top = topBelow;

        if (topBelow > maxTop) {
            top = topAbove >= minTop && topAbove <= maxTop ? topAbove : Math.max(minTop, maxTop);
        }

        return {
            left: Math.max(SCREEN_MARGIN, Math.min(anchorBounds.left, maxLeft)) + window.scrollX,
            top: top + window.scrollY
        };
    };

    const openWindow = (colourPickerGroup, title, colour, anchorElement) => {

        const existing = openWindows.get(colourPickerGroup);

        if (existing) {

            existing.picker.setColour(colour);
            Ren.PopupWindowOrder.bringToFront(
                existing.popup.contentContainer.closest(".ren-report-popup-window")
            );

            return;
        }

        const picker = Ren.ColourPicker.create(colour, (pickedColour) => {

            Ren.Messages.Events.colourPicked.notify(colourPickerGroup, pickedColour);
        });

        const anchorBounds = anchorElement.getBoundingClientRect();

        const contentElement = Ren.HtmlTemplateFunctions.reifyHtmlTemplate(
            "ColourPickerWindow",
            {}
        );

        contentElement.querySelector(".js-ren-colour-picker-window-picker")
            .appendChild(picker.element);

        const popup = Ren.PopupWindow(
            "ren-colour-picker-window",
            (contentContainer) => contentContainer.appendChild(contentElement),
            title,
            {
                leftPos: anchorBounds.left + window.scrollX,
                topPos: anchorBounds.bottom + window.scrollY + ANCHOR_GAP + TITLE_BAR_HEIGHT,
                autoSized: true,
                isResizable: false,
                verticalScrollbar: false,
                horizontalScrollbar: false,
                onClose: () => {

                    openWindows.delete(colourPickerGroup);
                    Ren.Messages.Events.colourPickerWindowClosed.notify(colourPickerGroup);
                }
            }
        );

        // Once it has been laid out, so that it can be measured.
        const position = getPosition(anchorBounds, popup.getWidth(), popup.getHeight());

        popup.setLeftPos(position.left);
        popup.setTopPos(position.top);

        contentElement.querySelector(".js-ren-colour-picker-window-ok-button")
            .addEventListener("click", () => popup.closeWindow());

        openWindows.set(colourPickerGroup, { popup, picker });
    };

    Ren.Messages.Requests.colourPickerWindow.handle((
        colourPickerGroup,
        title,
        colour,
        anchorElement
    ) => {

        openWindow(colourPickerGroup, title, colour, anchorElement);
    });

    Ren.Messages.Requests.showColourPickerColour.handle((colourPickerGroup, colour) => {

        openWindows.get(colourPickerGroup)?.picker.setColour(colour);
    });

    Ren.Messages.Requests.closeColourPickerWindow.handle((colourPickerGroup) => {

        openWindows.get(colourPickerGroup)?.popup.closeWindow();
    });
})();
