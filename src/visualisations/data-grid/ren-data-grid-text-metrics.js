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
     * theme can give them in any CSS unit.
     */
    const readCellStyle = (element, className) => {

        const cell = document.createElement("div");

        cell.className = "ren-data-grid__cell " + className;
        cell.style.visibility = "hidden";
        element.appendChild(cell);

        const { fontFamily, fontSize, fontWeight, paddingLeft } = getComputedStyle(cell);

        cell.remove();

        return {
            font: `${fontWeight} ${fontSize} ${fontFamily}`,
            padding: parseFloat(paddingLeft) || 0
        };
    };

    const createMeasureText = (font) => (text) => {

        if (!text) return 0;

        const plainText = text.startsWith("<") ? Ren.TextUtils.extractTextFromHtml(text) : text;

        measuringContext ??= document.createElement("canvas").getContext("2d");
        measuringContext.font = font;

        return measuringContext.measureText(plainText).width;
    };

    /**
     * Gets the functions measuring a grid set's cells and headings, in pixels, and its cells'
     * padding.  The signifier is the same for as long as they would measure the same.
     */
    const getTextMetrics = (visualisation) => {

        const element = visualisation.element;

        const isThemed = !!element?.isConnected &&
            fontPropertyNames.some(name => Ren.Theme.getValue(name, null, element) !== null);

        // Unthemed text is measured from a table of widths, which is quicker.
        if (!isThemed) return getDefaultTextMetrics();

        const cellStyle = readCellStyle(element, "");
        const headingStyle = readCellStyle(element, "ren-r-0");

        return {
            measureText: createMeasureText(cellStyle.font),
            measureHeading: createMeasureText(headingStyle.font),
            cellPadding: cellStyle.padding,
            signifier: [cellStyle.font, headingStyle.font, cellStyle.padding].join("|")
        };
    };

    return {
        getDefaultTextMetrics,
        getTextMetrics
    };
})();
