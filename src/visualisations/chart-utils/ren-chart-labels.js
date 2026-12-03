/**
 * Fits a chart's labels into the room they have: cut short with an ellipsis where they are too
 * long, and kept from overlapping one another.
 */
Ren.ChartLabels = (() => {

    const ELLIPSIS = "…";

    /**
     * Gets the first count characters of a text with an ellipsis after them.  Trailing spaces are
     * left off, as they read as a gap before the ellipsis rather than as a word cut short.
     */
    const shorten = (text, count) => text.substring(0, count).replace(/\s+$/, "") + ELLIPSIS;

    /**
     * Gets an element's box, or null where it is not shown: getBBox throws for an element not
     * laid out, such as one in a hidden or detached chart, and gives a hidden one no width.
     */
    const getShownBox = (element) => {

        try {

            const box = element.getBBox();

            return box.width ? box : null;
        }
        catch (error) {

            return null;
        }
    };

    /**
     * Gets the length of each line of a text node - each of its children - from the given line.
     */
    const getLineLengths = (textNode, firstLine = 0) => {

        const lengths = [];

        for (let i = firstLine; i < textNode.children.length; i++) {

            lengths.push(textNode.children[i].getComputedTextLength());
        }

        return lengths;
    };

    /**
     * Measures each leading run of a text's characters with an ellipsis after it, for fitText,
     * from a text node showing the text with an ellipsis after it: prefixLengths[n] is the length
     * of the first n characters and the ellipsis, and the last entry, the whole text's length
     * without one, is wholeLength, the length of the text node's text, less the ellipsis's.
     */
    const measurePrefixLengths = (textNode, text, wholeLength) => {

        const ellipsisLength = textNode.getSubStringLength(text.length, 1);
        const prefixLengths = [];

        for (let i = 1; i < text.length; i++) {

            prefixLengths[i] = textNode.getSubStringLength(0, i) + ellipsisLength;
        }

        prefixLengths[text.length] = wholeLength - ellipsisLength;

        return prefixLengths;
    };

    /**
     * Measures a text node showing a text with an ellipsis after it: its height, and the
     * prefixLengths fitText shortens the text by (see measurePrefixLengths).  Gets null where the
     * text node is not shown.
     */
    const measure = (textNode, text) => {

        const box = getShownBox(textNode);

        if (!box) return null;

        return {
            height: box.height,
            prefixLengths: measurePrefixLengths(textNode, text, box.width)
        };
    };

    /**
     * Gets the text to show in a length, shortened to end in an ellipsis where the whole text is
     * too long, or null where not even one character and an ellipsis fit.  prefixLengths are as
     * measurePrefixLengths measures them.
     */
    const fitText = (fullText, prefixLengths, availableLengthPx) => {

        if (prefixLengths[fullText.length] <= availableLengthPx) return fullText;

        for (let count = fullText.length - 1; count >= 1; count--) {

            if (prefixLengths[count] <= availableLengthPx) return shorten(fullText, count);
        }

        return null;
    };

    /**
     * Gets a text as it fits in a width, measured by getWidthPx(text): whole where it fits, and
     * otherwise as long a start of it as fits with an ellipsis after it, or the ellipsis alone.
     * The longest start that fits is found by halving, as each try is a measurement.
     */
    const shortenToFit = (text, maxWidthPx, getWidthPx) => {

        if (getWidthPx(text) <= maxWidthPx) return text;

        let low = 0;
        let high = text.length - 1;

        while (low < high) {

            const middle = (low + high + 1) >> 1;

            if (getWidthPx(shorten(text, middle)) <= maxWidthPx) {
                low = middle;
            }
            else {

                high = middle - 1;
            }
        }

        return shorten(text, low);
    };

    /**
     * Gets a value indicating whether two rectangles, { left, right, top, bottom }, overlap.
     */
    const rectsOverlap = (a, b) =>
        a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

    return {
        ELLIPSIS,
        shorten,
        getShownBox,
        getLineLengths,
        measurePrefixLengths,
        measure,
        fitText,
        shortenToFit,
        rectsOverlap
    };
})();
