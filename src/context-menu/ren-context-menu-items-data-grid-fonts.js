/**
 * Functions for getting the menu items for changing the fonts of a grid set's column headings and
 * cells. Each opens a window for the font, whose menus of options show each on the grid while it is
 * hovered.
 */
Ren.ContextMenuItems_DataGridFonts = (visualisation) => {

    const { DataGridFonts } = Ren;

    const families = [
        "Arial",
        "Calibri",
        "Cambria",
        "Consolas",
        "Courier New",
        "Georgia",
        "Segoe UI",
        "Tahoma",
        "Times New Roman",
        "Trebuchet MS",
        "Verdana"
    ].map(family => ({ text: family, value: family }));

    const sizes = [8, 9, 10, 11, 12, 13, 14, 16, 18, 20, 24].map(size => ({
        text: size + "px",
        value: size + "px"
    }));

    // Those that few fonts have are only offered where the font has them.
    const weights = [
        { text: "Light", value: "300", isRare: true },
        { text: "Normal", value: "normal" },
        { text: "Semi-bold", value: "600", isRare: true },
        { text: "Bold", value: "bold" }
    ];

    /**
     * Gets the window's menu for a font's family, size or weight.  openCustomEditor, if given, is
     * for setting a value other than those offered.
     */
    const getChoiceMenuItem = (target, propertyName, text, choices, openCustomEditor) => {

        const id = `layout-${target}-${propertyName}`;
        const getValue = () => DataGridFonts.getProperty(visualisation, target, propertyName);

        const setValue = (value) =>
            DataGridFonts.setProperty(visualisation, target, propertyName, value);

        // Previews a value on the grid while its item is hovered.
        const getPreviewHandlers = (value) => ({
            onmouseenter: () =>
                DataGridFonts.showPreview(visualisation, target, propertyName, value),
            onmouseleave: () => DataGridFonts.clearPreview(visualisation)
        });

        const isCustom = () => {

            const value = getValue();

            return value !== null && !choices.some(choice => choice.value === value);
        };

        const submenu = [
            {
                text: "Default",
                id: id + "-default",
                ticked: () => getValue() === null,
                action: () => setValue(null),
                ...getPreviewHandlers(null)
            },
            Ren.MENU_OPTION_GROUP_SEPARATOR,
            ...choices.map(choice => ({
                text: choice.text,
                id: id + "-" + choice.value.toLowerCase().replace(/ /g, "-"),
                visible: () => !choice.isRare || getValue() === choice.value ||
                    DataGridFonts.hasWeight(visualisation, target, choice.value),
                ticked: () => getValue() === choice.value,
                action: () => setValue(choice.value),
                ...getPreviewHandlers(choice.value)
            }))
        ];

        // A weight in the settings can be another, but only these are worth offering.
        if (openCustomEditor || isCustom()) {

            submenu.push(Ren.MENU_OPTION_GROUP_SEPARATOR, {
                text: () => isCustom() ? `Custom (${getValue()})...` : "Custom...",
                id: id + "-custom",
                visible: () => !!openCustomEditor || isCustom(),
                ticked: isCustom,
                action: () => openCustomEditor?.(getValue(), setValue)
            });
        }

        return { text, id, isChoice: true, isMenu: true, submenu };
    };

    const getFontMenuItem = (target, text) => {

        const openFamilyEditor = (family, setFamily) => Ren.CreateTextEditorPopupWindow(
            text + " Family",
            family || "",
            (newFamily) => setFamily(newFamily.trim() || null),
            {
                label: "Font family, such as Garamond, serif",
                validate: (newFamily) =>
                    !newFamily.trim() || DataGridFonts.isValid("font-family", newFamily.trim())
                        ? null
                        : "This isn't a valid font family."
            }
        );

        const openSizeEditor = (_size, setSize) => Ren.CreateNumberEditorPopupWindow(
            text + " Size",
            DataGridFonts.getShownSize(visualisation, target) || 12,
            (size) => setSize(size + "px"),
            {
                label: "Size (px)",
                min: 6,
                max: 72,
                width: 200,
                centredOnPoint: Ren.LastRightClickPosition
            }
        );

        const openFontPopup = () => Ren.CreateFontPopupWindow({
            title: text.replace(/\b[a-z]/g, letter => letter.toUpperCase()),
            menuItems: [
                getChoiceMenuItem(target, "font-family", "Family", families, openFamilyEditor),
                getChoiceMenuItem(target, "font-size", "Size", sizes, openSizeEditor),
                getChoiceMenuItem(target, "font-weight", "Weight", weights, null)
            ],
            colour: {
                label: "Colour",
                placeholder: "Default",
                pickerTitle: text + " colour",
                initialPickerColour: "#000000",
                hasClearButton: true,
                qaClassName: "qa-ren-font-popup-colour",
                getColour: () => DataGridFonts.getProperty(visualisation, target, "color"),
                onChange: (colour) =>
                    DataGridFonts.setProperty(visualisation, target, "color", colour)
            },
            reset: () => DataGridFonts.setFontStyle(visualisation, target, null),
            point: Ren.LastRightClickPosition,
            visualisation
        });

        return {
            text: text + "...",
            id: `layout-${target}-font`,
            buttonText: "Set font",
            action: openFontPopup
        };
    };

    return {
        getHeadingFontMenuItem: () => getFontMenuItem("heading", "Column heading font"),
        getCellFontMenuItem: () => getFontMenuItem("cell", "Cell font")
    };
};
