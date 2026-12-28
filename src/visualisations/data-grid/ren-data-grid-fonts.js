/**
 * The fonts of a grid set's column headings and cells, from its headingFontStyle and cellFontStyle
 * settings.  Each is CSS declarations, such as "font-weight: bold; color: #1d3fa8", of which only
 * the font properties and the colour are used.
 * The cells' are applied by a style rule that all others setting a font or colour outrank, such as
 * those of the rows inside groups, the totals row and style functions.
 */
Ren.DataGridFonts = (() => {

    const FALLBACK_FAMILIES = "Arial, Helvetica, sans-serif";

    // The most a line of text is taller than its font's size, for the fonts offered.
    const LINE_HEIGHT_RATIO = 1.2;

    // Above and below a cell's text, with the borders of its row.
    const CELL_VERTICAL_SPACE = 7;

    const settingNames = {
        heading: "headingFontStyle",
        cell: "cellFontStyle"
    };

    // visualisation -> { target, fontStyle }, for a font shown while its menu item is hovered. Kept
    // apart from the settings, so that it's never saved.
    const previews = new WeakMap();

    /**
     * Gets a colour from CSS as hex, as the colour picker gives it, or as it is if it has a name.
     */
    const toHexColour = (colour) => {

        const rgb = colour.startsWith("rgb") ? Ren.Colours.toRgb(colour) : null;

        if (!rgb) return colour;

        return Ren.Colours.withOpacity(
            Ren.Colours.rgbToHex(rgb.red, rgb.green, rgb.blue),
            Ren.Colours.getOpacity(colour)
        );
    };

    /**
     * Gets the font properties and colour in CSS declarations, as a Map of the values by name.  The
     * browser leaves out any that aren't valid.
     */
    const parse = (fontStyle) => {

        const properties = new Map();

        if (typeof fontStyle !== "string" || !fontStyle) return properties;

        const { style } = document.createElement("div");

        style.cssText = fontStyle;

        for (let i = 0; i < style.length; i++) {

            const name = style[i];
            const value = style.getPropertyValue(name);

            // Values that could end the style rule are left out, even within quotes.
            if (!value || /[;{}<>\\]/.test(value)) continue;

            if (name === "color") properties.set(name, toHexColour(value));
            else if (name.startsWith("font-")) properties.set(name, value);
        }

        return properties;
    };

    const toCss = (properties) =>
        Array.from(properties, ([name, value]) => `${name}: ${value}`).join("; ");

    /**
     * Gets a value indicating whether a value is one CSS allows for a font property.
     */
    const isValid = (propertyName, value) => {

        const { style } = document.createElement("div");

        style.setProperty(propertyName, value);

        return parse(style.cssText).has(propertyName);
    };

    /**
     * Gets CSS declarations with one property changed, or removed for null, and the others kept.
     */
    const withProperty = (fontStyle, propertyName, value) => {

        const properties = parse(fontStyle);

        if (value === null) properties.delete(propertyName);
        else properties.set(propertyName, value);

        return toCss(properties) || null;
    };

    const getFontStyle = (visualisation, target) => visualisation?.[settingNames[target]] ?? null;

    /**
     * Gets the font style as it is shown: what is being previewed, or else what has been set.
     */
    const getShownFontStyle = (visualisation, target) => {

        const preview = visualisation ? previews.get(visualisation) : null;

        return preview?.target === target ? preview.fontStyle : getFontStyle(visualisation, target);
    };

    /**
     * Gets the value set for a property of a grid set's "heading" or "cell" font, or null.  A
     * family's quotes are left out, and the weights with names have them.
     */
    const getProperty = (visualisation, target, propertyName) => {

        const value = parse(getFontStyle(visualisation, target)).get(propertyName) ?? null;

        if (propertyName === "font-family") return value?.replace(/["']/g, "") ?? null;
        if (propertyName !== "font-weight") return value;

        return { 400: "normal", 700: "bold" }[value] ?? value;
    };

    const setFontStyle = (visualisation, target, fontStyle) => {

        previews.delete(visualisation);
        visualisation[settingNames[target]] = fontStyle;

        Ren.VisualisationSettingsSynchroniser.commitChange(visualisation);
    };

    /**
     * Sets a property of a grid set's "heading" or "cell" font, of which null goes back to the
     * default.
     */
    const setProperty = (visualisation, target, propertyName, value) => setFontStyle(
        visualisation,
        target,
        withProperty(getFontStyle(visualisation, target), propertyName, value)
    );

    const isPreviewing = (visualisation) => previews.has(visualisation);

    /**
     * Shows a font property, or the default for null, without setting it, until clearPreview is
     * called.
     */
    const showPreview = (visualisation, target, propertyName, value) => {

        previews.set(visualisation, {
            target,
            fontStyle: withProperty(getFontStyle(visualisation, target), propertyName, value)
        });

        Ren.Messages.Events.dataGridFontPreviewChanged.notify(visualisation);
    };

    const clearPreview = (visualisation) => {

        if (!previews.delete(visualisation)) return;

        Ren.Messages.Events.dataGridFontPreviewChanged.notify(visualisation);
    };

    /**
     * Gets the CSS declarations of a font as it is shown, or an empty string for the default.
     */
    const getDeclarations = (visualisation, target) => {

        const properties = parse(getShownFontStyle(visualisation, target));
        const family = properties.get("font-family");

        // Arial is the first of the fallbacks already.
        if (family && !family.includes(",")) {

            properties.set(
                "font-family",
                family === "Arial" ? FALLBACK_FAMILIES : family + ", " + FALLBACK_FAMILIES
            );
        }

        return toCss(properties);
    };

    /**
     * Gets a value indicating whether any of a grid set's fonts aren't the default.
     */
    const hasFonts = (visualisation) =>
        !!getDeclarations(visualisation, "heading") || !!getDeclarations(visualisation, "cell");

    /**
     * Gets the declaration that keeps a text colour while its cell is selected, if one is set.
     */
    const getSelectedColourDeclaration = (visualisation, target) => {

        const colour = getProperty(visualisation, target, "color");

        return colour ? `; --ren-selected-cell-colour: ${colour}` : "";
    };

    /**
     * Gets the style rules for the fonts that aren't the default.
     */
    const getStyles = (visualisation) => {

        const headingDeclarations = getDeclarations(visualisation, "heading");
        const cellDeclarations = getDeclarations(visualisation, "cell");
        const styles = [];

        if (cellDeclarations) {

            styles.push(`.ren-data-grid__cell:where(:not(.ren-h)) { ${cellDeclarations}` +
                `${getSelectedColourDeclaration(visualisation, "cell")} }`);
        }

        // As specific as the simple column headings' rule, which these come after.
        if (headingDeclarations) {

            styles.push(`.ren-data-grid__cell.ren-h.ren-h { ${headingDeclarations}` +
                `${getSelectedColourDeclaration(visualisation, "heading")} }`);
        }

        return styles;
    };

    /**
     * Gets the weight of a font as it is shown, as a number such as 700 for bold, or null for the
     * default.
     */
    const getShownWeight = (visualisation, target) => {

        const weight = parse(getShownFontStyle(visualisation, target)).get("font-weight");

        return { normal: 400, bold: 700, bolder: 700, lighter: 300 }[weight] ??
            (parseInt(weight, 10) || null);
    };

    /**
     * Gets an image of some text, to tell whether two fonts draw it the same.
     */
    const drawText = (family, weight) => {

        const canvas = document.createElement("canvas");

        canvas.width = 300;
        canvas.height = 50;

        const context = canvas.getContext("2d");

        context.font = `${weight} 32px ${family}`;
        context.fillText("Hamburgefons", 2, 36);

        return canvas.toDataURL();
    };

    /**
     * Gets a value indicating whether a grid set's "heading" or "cell" font has a weight of its
     * own, rather than being drawn as normal or bold for want of one, as most are when light or
     * semi-bold.
     */
    const hasWeight = (visualisation, target, weight) => {

        const family = Ren.DataGridTextMetrics.getFontFamily(visualisation, target);
        const text = drawText(family, weight);

        return text !== drawText(family, "normal") && text !== drawText(family, "bold");
    };

    /**
     * Gets the size of a font as it is shown, in pixels, or null for the default.
     */
    const getShownSize = (visualisation, target) => {

        const size = parse(getShownFontStyle(visualisation, target)).get("font-size");

        if (!size) return null;
        if (/^[\d.]+px$/.test(size)) return parseFloat(size);

        // Any other unit is measured where the grid is, as an em depends on what's around it.
        const parent = visualisation.element?.isConnected ? visualisation.element : document.body;
        const element = document.createElement("div");

        element.style.fontSize = size;
        parent.appendChild(element);

        const pixels = parseFloat(getComputedStyle(element).fontSize);

        element.remove();

        return pixels || null;
    };

    /**
     * Gets the least height that shows a row's text in full in the "heading" or "cell" font, or 0
     * where its size isn't set.
     */
    const getRowHeightToFit = (visualisation, target) => {

        const size = getShownSize(visualisation, target);

        return size ? Math.ceil(size * LINE_HEIGHT_RATIO) + CELL_VERTICAL_SPACE : 0;
    };

    return {
        isValid,
        getProperty,
        setProperty,
        setFontStyle,
        isPreviewing,
        showPreview,
        clearPreview,
        getDeclarations,
        hasFonts,
        getStyles,
        getShownWeight,
        hasWeight,
        getShownSize,
        getRowHeightToFit
    };
})();
