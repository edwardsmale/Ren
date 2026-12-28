/**
 * Measures text as a grid set's cells show it, to fit its columns to their contents.
 */
Ren.DataGridTextMetrics = (() => {

    // The theme properties that change how wide a cell's text is.
    const fontPropertyNames = [
        "data-grid-font-family",
        "data-grid-font-size",
        "data-grid-cell-padding",
        "data-grid-heading-row-font-weight"
    ];

    let measuringContext = null;

    const getDefaultTextMetrics = () => ({
        measureText: Ren.TextUtils.measureText,
        measureHeading: Ren.TextUtils.measureText,
        cellPadding: Ren.DataGridConstants.cellPadding,
        signifier: ""
    });

    /**
     * Gets the font and padding of a cell in the element, by adding one to it for a moment, as a
     * theme can give them in any CSS unit.  fontDeclarations are those of the grid set's own font.
     */
    const readCellStyle = (element, className, fontDeclarations) => {

        const cell = document.createElement("div");

        cell.className = "ren-data-grid__cell " + className;
        cell.style.cssText = fontDeclarations;
        cell.style.visibility = "hidden";
        element.appendChild(cell);

        const { fontFamily, fontSize, fontWeight, paddingLeft } = getComputedStyle(cell);

        cell.remove();

        return {
            font: `${fontWeight} ${fontSize} ${fontFamily}`,
            fontFamily,
            padding: parseFloat(paddingLeft) || 0
        };
    };

    /**
     * Gets the font and padding of a grid set's headings, given the declarations of their own font.
     * Simple column headings are measured as heavy as they are when sorted by, which is heavier
     * than they are otherwise, so that there is room for it.
     */
    const readHeadingStyle = (visualisation, fontDeclarations) => {

        const { DataGridSimpleHeadings } = Ren;

        const weight = DataGridSimpleHeadings.isEnabled(visualisation)
            ? `; font-weight: ${DataGridSimpleHeadings.getSortedWeight(visualisation)}`
            : "";

        return readCellStyle(visualisation.element, "ren-r-0", fontDeclarations + weight);
    };

    const createMeasureText = (font) => (text) => {

        if (!text) return 0;

        const plainText = text.startsWith("<") ? Ren.TextUtils.extractTextFromHtml(text) : text;

        measuringContext ??= document.createElement("canvas").getContext("2d");
        measuringContext.font = font;

        return measuringContext.measureText(plainText).width;
    };

    /**
     * Gets a function measuring text in a font set in place of the default one. The default's table
     * of widths is only close to them, so it is scaled by how much wider the font is, so that a
     * font no different from the default measures the same.
     */
    const createScaledMeasureText = (font, defaultFont) => {

        if (font === defaultFont) return Ren.TextUtils.measureText;

        const measureText = createMeasureText(font);
        const measureDefaultText = createMeasureText(defaultFont);

        return (text) => {

            const defaultWidth = measureDefaultText(text);

            if (!defaultWidth) return Ren.TextUtils.measureText(text);

            return Ren.TextUtils.measureText(text) * measureText(text) / defaultWidth;
        };
    };

    /**
     * Gets the functions measuring a grid set's cells and headings, in pixels, and its cells'
     * padding.  The signifier is the same for as long as they would measure the same.
     */
    const getTextMetrics = (visualisation) => {

        const element = visualisation.element;

        if (!element?.isConnected) return getDefaultTextMetrics();

        const isThemed = fontPropertyNames.some(name => Ren.Theme.getValue(name, null, element) !== null);

        // Text in the default font is measured from a table of widths, which is quicker.
        if (!isThemed && !Ren.DataGridFonts.hasFonts(visualisation)) return getDefaultTextMetrics();

        const cellStyle = readCellStyle(
            element,
            "",
            Ren.DataGridFonts.getDeclarations(visualisation, "cell")
        );

        const headingStyle = readHeadingStyle(
            visualisation,
            Ren.DataGridFonts.getDeclarations(visualisation, "heading")
        );

        const signifier = [cellStyle.font, headingStyle.font, cellStyle.padding].join("|");

        if (isThemed) {

            return {
                measureText: createMeasureText(cellStyle.font),
                measureHeading: createMeasureText(headingStyle.font),
                cellPadding: cellStyle.padding,
                signifier
            };
        }

        const defaultCellFont = readCellStyle(element, "", "").font;
        const defaultHeadingFont = readHeadingStyle(visualisation, "").font;

        if (cellStyle.font === defaultCellFont && headingStyle.font === defaultHeadingFont) {
            return getDefaultTextMetrics();
        }

        return {
            ...getDefaultTextMetrics(),
            measureText: createScaledMeasureText(cellStyle.font, defaultCellFont),
            measureHeading: createScaledMeasureText(headingStyle.font, defaultHeadingFont),
            signifier
        };
    };

    /**
     * Gets the font family of a grid set's "heading" or "cell" font, from its settings, its theme
     * or the default.
     */
    const getFontFamily = (visualisation, target) => readCellStyle(
        visualisation.element,
        target === "heading" ? "ren-r-0" : "",
        Ren.DataGridFonts.getDeclarations(visualisation, target)
    ).fontFamily;

    return {
        getFontFamily,
        getDefaultTextMetrics,
        getTextMetrics
    };
})();
