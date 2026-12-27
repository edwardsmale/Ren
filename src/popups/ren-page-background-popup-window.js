/**
 * Creates a small non-modal popup window for the page's background (see Ren.PageBackground), which
 * takes effect as it is changed.  The OK button only closes the window, as do its title bar, Enter
 * and Escape.  Images are offered where the backgroundImages endpoint is configured.
 */
Ren.CreatePageBackgroundPopupWindow = (centredOnPoint) => {

    const COLOUR_PICKER_GROUP = "page-background";

    const { DEFAULT_POSITION, DEFAULT_SCALING, POSITIONS, SCALINGS } = Ren.PageBackground;

    const hasImages = Ren.Endpoints.has("backgroundImages");

    // As shown, so that the layout chosen while there is no image is used for the next one.
    const background = {

        ...Ren.GlobalReportSettingsCollection.getAllGlobalSettings().pageBackground
    };

    const change = (changes) => {

        Object.assign(background, changes);
        Ren.GlobalReportSettingsCollection.changePageBackground(background);
    };

    const renderContent = (contentContainer, popup) => {

        const content = Ren.HtmlTemplateFunctions.reifyHtmlTemplate("PageBackgroundPopup", {});
        const find = (name) => content.querySelector(".js-ren-page-background-popup-" + name);

        const swatch = find("swatch");
        const colourInput = find("colour");
        const repeatCheckbox = find("repeat");
        const scrollCheckbox = find("scroll");

        let imagePicker = null;

        const showColour = () => {

            swatch.style.background = Ren.Colours.toRgb(background.colour) ? background.colour : "";
        };

        /**
         * Sets up a setting shown as its current value, with an edit button whose menu offers the
         * others.  Hovering over one shows the page with it until the pointer leaves it.  Returns
         * a function that shows the setting as it is.
         */
        const setUpChoice = (settingName, options, defaultName) => {

            const choice = find(settingName);
            const valueElement = choice.querySelector(".js-ren-page-background-popup-value");
            const editButton = choice.querySelector(".js-ren-page-background-popup-edit");

            const getName = () => background[settingName] || defaultName;

            const showOption = (name) => {

                valueElement.textContent = options.find(option => option.name === name).text;
            };

            Ren.AddButtonMenuItems(editButton, () => options.map(option => ({
                text: option.text,
                ticked: () => option.name === getName(),
                action: () => change({ [settingName]: option.name }),
                onmouseenter: () => {

                    showOption(option.name);
                    Ren.GlobalReportSettingsApplyer.previewPageBackground({
                        ...background,
                        [settingName]: option.name
                    });
                },

                // Also called as the menu closes, once any choice has been made.
                onmouseleave: () => {

                    showOption(getName());
                    Ren.GlobalReportSettingsApplyer.previewPageBackground(null);
                }
            })));

            return () => showOption(getName());
        };

        const showScaling = setUpChoice("scaling", SCALINGS, DEFAULT_SCALING);
        const showPosition = setUpChoice("position", POSITIONS, DEFAULT_POSITION);

        const showLayout = () => {

            showScaling();
            showPosition();

            repeatCheckbox.checked = !!background.isRepeated;
            scrollCheckbox.checked = !!background.scrollsWithPage;
        };

        const setColour = (colour) => {

            change({ colour });
            showColour();
        };

        // A half-typed colour is ignored rather than applied, and none removes it.
        colourInput.addEventListener("input", () => {

            const colour = colourInput.value.trim();

            if (colour && !Ren.Colours.toRgb(colour)) return;

            setColour(colour || null);

            if (colour) {

                Ren.Messages.Requests.showColourPickerColour.notify(COLOUR_PICKER_GROUP, colour);
            }
        });

        const openColourPicker = () => Ren.Messages.Requests.colourPickerWindow.notify(
            COLOUR_PICKER_GROUP,
            "Page colour",
            background.colour || "#ffffff",
            swatch
        );

        swatch.addEventListener("click", openColourPicker);

        // A colour can still be typed, as the box keeps the focus.
        colourInput.addEventListener("click", openColourPicker);

        Ren.Messages.Events.colourPicked.handle((colourPickerGroup, colour) => {

            if (colourPickerGroup !== COLOUR_PICKER_GROUP) return;

            colourInput.value = colour;
            setColour(colour);
        });

        repeatCheckbox.addEventListener("change", () =>
            change({ isRepeated: repeatCheckbox.checked }));
        scrollCheckbox.addEventListener("change", () =>
            change({ scrollsWithPage: scrollCheckbox.checked }));

        if (hasImages) {

            imagePicker = Ren.CreateImagePicker({
                imageUrl: background.imageUrl,
                listEndpoint: "backgroundImages",
                uploadEndpoint: "uploadBackgroundImage",
                getSource: Ren.PageBackground.getImageSource,
                onChange: imageUrl => change({ imageUrl })
            });

            find("images").append(imagePicker.element);
        }

        find("reset").addEventListener("click", () => {

            change({
                colour: null,
                imageUrl: null,
                scaling: null,
                position: null,
                isRepeated: false,
                scrollsWithPage: false
            });

            colourInput.value = "";
            imagePicker?.showImage(null);
            showColour();
            showLayout();
        });

        find("ok").addEventListener("click", () => popup.closeWindow());

        content.addEventListener("keydown", e => {

            e.stopPropagation();

            if (e.key === "Escape" || (e.key === "Enter" && e.target.tagName !== "BUTTON")) {

                e.preventDefault();
                popup.closeWindow();
            }
        });

        colourInput.value = background.colour || "";
        showColour();
        showLayout();

        find("image-section").hidden = !hasImages;

        contentContainer.appendChild(content);
    };

    Ren.PopupWindow(
        "ren-page-background-popup",
        renderContent,
        "Page Background",
        {
            width: 420,
            height: hasImages ? 382 : 88,
            centred: false,
            centredOnPoint: centredOnPoint || null,
            isResizable: false,
            verticalScrollbar: false,
            horizontalScrollbar: false,
            onClose: () => {

                // One of the edit buttons' menus may be open, previewing a choice.
                Ren.ContextMenuRenderer.close();
                Ren.Messages.Requests.closeColourPickerWindow.notify(COLOUR_PICKER_GROUP);
            }
        }
    );
};
