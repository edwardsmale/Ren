/**
 * Converts HTML cell values into text.
 */
Ren.DataGridCellSelection_CellValueTextualiser = (() => {

    const newlineRegex = /\r?\n|\r/g;

    // Elements whose content isn't shown as text.
    const UNSHOWN_TAG_NAMES = new Set([
        "HEAD", "NOSCRIPT", "SCRIPT", "STYLE", "TEMPLATE", "TITLE"
    ]);

    // Elements that start and end a line of their own.
    const BLOCK_TAG_NAMES = new Set([
        "ADDRESS", "ARTICLE", "ASIDE", "BLOCKQUOTE", "CAPTION", "CENTER", "DD", "DIV", "DL", "DT",
        "FIELDSET", "FIGCAPTION", "FIGURE", "FOOTER", "FORM", "HEADER", "HR", "LI", "MAIN", "NAV",
        "OL", "PRE", "SECTION", "TABLE", "TBODY", "TFOOT", "THEAD", "TR", "UL"
    ]);

    // Elements that, like a block, are on lines of their own, but are also set apart from the
    // lines around them by a blank line, as their margins set them apart on the page.
    const PARAGRAPH_TAG_NAMES = new Set(["H1", "H2", "H3", "H4", "H5", "H6", "P"]);

    // Elements set apart from those beside them in the same line, as a table's cells are.
    const CELL_TAG_NAMES = new Set(["TD", "TH"]);

    const parser = new DOMParser();

    // The text of each value of HTML, as a selection often has the same value in many cells.
    const textCache = new Map();
    const TEXT_CACHE_SIZE = 10000;

    /**
     * Gets the text of HTML as it reads on the page: its white space collapsed, a line for each
     * line break and block, such as a paragraph or a <div>, and a blank line between paragraphs.
     * What isn't shown, such as a <style>'s rules, is left out.  The HTML is parsed without being
     * put in the page, so none of its images are fetched, nor its styles applied to the page.
     */
    const getTextOfHtml = (body) => {

        // Pieces of text, with the line breaks between them: a number, the most breaks there are
        // to be at that point, so that blocks next to each other don't leave empty lines.
        const pieces = [];

        const addBreaks = (count) => {

            const last = pieces[pieces.length - 1];

            if (typeof last === "number") pieces[pieces.length - 1] = Math.max(last, count);
            else pieces.push(count);
        };

        const addText = (text) => {

            const last = pieces[pieces.length - 1];

            // Collapsed white space at the start of a line isn't shown.
            if (typeof last !== "string") text = text.replace(/^ /, "");

            if (!text) return;

            // A space after a space is collapsed into it, as the page does.
            if (typeof last === "string" && last.endsWith(" ") && text.startsWith(" ")) {

                text = text.slice(1);
            }

            if (text) pieces.push(text);
        };

        const walk = (node, isPreformatted) => {

            if (node.nodeType === Node.TEXT_NODE) {

                addText(isPreformatted ? node.data : node.data.replace(/\s+/g, " "));
                return;
            }

            if (node.nodeType !== Node.ELEMENT_NODE) return;

            const tagName = node.tagName;

            if (UNSHOWN_TAG_NAMES.has(tagName)) return;

            if (tagName === "BR") {

                // A <br> breaks the line even after another, unlike a block's edge.
                pieces.push("");
                addBreaks(1);
                return;
            }

            const breaks = PARAGRAPH_TAG_NAMES.has(tagName) ? 2
                : BLOCK_TAG_NAMES.has(tagName) ? 1
                    : 0;

            if (breaks) addBreaks(breaks);

            if (CELL_TAG_NAMES.has(tagName) && typeof pieces[pieces.length - 1] === "string") {

                addText(" ");
            }

            const isChildPreformatted = isPreformatted || tagName === "PRE";

            for (let child = node.firstChild; child; child = child.nextSibling) {

                walk(child, isChildPreformatted);
            }

            if (breaks) addBreaks(breaks);
        };

        walk(body, false);

        let text = "";

        for (let index = 0; index < pieces.length; index++) {

            const piece = pieces[index];

            if (typeof piece === "string") {

                text += piece;
            }
            else if (index > 0 && index < pieces.length - 1) {

                // Collapsed white space at the end of a line isn't shown either.
                text = text.replace(/ +$/, "") + "\n".repeat(piece);
            }
        }

        return text.replace(/ +$/, "");
    };

    /**
     * Gets the URL of the link a value of HTML is, or null where it is more than a link: has text
     * outside it, or more links.
     */
    const getLinkUrl = (body) => {

        const links = body.querySelectorAll("a[href]");

        if (links.length !== 1) return null;

        const linkText = links[0].textContent.trim();

        return linkText && linkText === body.textContent.trim()
            ? links[0].getAttribute("href")
            : null;
    };

    /**
     * Gets the text of HTML, such as a grid cell's, as it reads on the page, on its lines.
     */
    const getHtmlText = (html) => getTextOfHtml(parser.parseFromString(html, "text/html").body);

    const textualise = (cellValue, options) => {

        // A format function can return a number, or anything else.
        if (typeof cellValue !== "string") {
            cellValue = cellValue == null ? "" : cellValue.toString();
        }

        if (!cellValue) return cellValue;

        if (typeof Ren.IndexedStringUtils !== 'undefined' && Ren.IndexedStringUtils.isIndexedString(cellValue)) {

            cellValue = Ren.IndexedStringUtils.getText(cellValue);
        }
        else if (cellValue.includes("¬")) {

            const sepIndex = cellValue.indexOf("¬");
            cellValue = cellValue.substring(sepIndex + 1);
        }

        if (cellValue.includes("<")) {

            let text = textCache.get(cellValue);

            if (text === undefined) {

                const body = parser.parseFromString(cellValue, "text/html").body;

                // A link stands for where it goes, such as a cell showing an order's number that
                // links to the order.
                text = getLinkUrl(body) ?? getTextOfHtml(body);

                if (textCache.size >= TEXT_CACHE_SIZE) textCache.clear();
                textCache.set(cellValue, text);
            }

            cellValue = text;
        }

        return options?.escapeNewlines
            ? cellValue.replace(newlineRegex, "\\n")
            : cellValue.replace(newlineRegex, " ");
    };

    return {
        getHtmlText,
        textualise
    };
})();
