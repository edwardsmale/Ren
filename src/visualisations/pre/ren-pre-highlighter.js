/**
 * Finds names in the content of a <ren-pre>, and wraps each in a span whose class says what it is,
 * which the stylesheet colours.
 */
Ren.PreHighlighter = (() => {

    const CLASS_NAMES = {
        fileLine: "ren-pre__file-line",
        dotted: "ren-pre__dotted-expression",
        pascal: "ren-pre__pascal-case-name",
        word: "ren-pre__capitalised-word"
    };

    // Each kind of text, the first that matches at a point winning.  URLs and email addresses are
    // matched so that nothing in them is.
    const TOKEN_PATTERN = new RegExp([
        "(?<skipped>\\b[a-z][a-z\\d+.-]*:\\/\\/\\S+|(?<![\\w.+-])[\\w.+-]+@[\\w-]+(?:\\.[\\w-]+)+)",

        // A filename, with any path, then a line number or a range of them.
        "(?<fileLine>(?<![\\p{L}\\d_.\\/\\\\-])(?:[A-Za-z]:(?=[\\/\\\\]))?" +
            "[\\p{L}\\d_.\\/\\\\-]*[\\p{L}\\d_-]\\.[A-Za-z][A-Za-z\\d]*:\\d+(?:[-\\u2013]\\d+)?)",

        "(?<dotted>(?<![\\p{L}\\d_])[\\p{L}_][\\p{L}\\d_]*(?:\\??\\.[\\p{L}_][\\p{L}\\d_]*)+)",

        // Has a capital after a lower case letter, as FirstName does, or capitals then a
        // capitalised word, as HTMLParser does, but not PDFs.
        "(?<pascal>(?<![\\p{L}\\d_])(?=\\p{Lu})" +
            "(?=[\\p{L}\\d_]*(?:\\p{Ll}\\d*\\p{Lu}|\\p{Lu}{2}\\p{Ll}{2}))[\\p{L}\\d_]+)",

        "(?<word>(?<![\\p{L}\\d_])\\p{Lu}[\\p{L}\\d_]*(?:['\\u2019-][\\p{L}\\d_]+)*)"
    ].join("|"), "gu");

    // The letters of an abbreviation such as "e.g." look like a dotted expression.
    const LETTERS_ONLY_PATTERN = /^\p{L}(?:\.\p{L})+$/u;

    // The lower case endings of words such as "SQL's" and "SQL-based".
    const LOWER_CASE_ENDINGS_PATTERN = /['\u2019-]\p{Ll}+/gu;

    // Elements whose text runs on from the text before them.
    const INLINE_TAG_NAMES = new Set([
        "A", "ABBR", "B", "BDI", "BDO", "CITE", "CODE", "DEL", "DFN", "EM", "FONT", "I", "INS",
        "KBD", "LABEL", "MARK", "Q", "S", "SAMP", "SMALL", "SPAN", "STRONG", "SUB", "SUP", "TIME",
        "U", "VAR"
    ]);

    // Elements left as they are.  A link keeps its own colour.
    const SKIPPED_SELECTOR = "a, button, script, select, style, svg, textarea";

    // How much of the text before a word is looked at to tell whether it starts a sentence.
    const CONTEXT_LENGTH = 200;

    const BLOCK_BREAK = "\n\n";

    const ABBREVIATION_PATTERN = /(?:^|[\s(])(?:e\.g|i\.e|vs|cf|mr|mrs|ms|dr)\.$/i;

    // Bullets are hyphens, dashes, asterisks, and round, square, triangular and record symbols.
    const LIST_ITEM_START_PATTERN = /(?:^|\n)[^\S\n]*(?:[-*>#\u2013\u2014\u2022\u2023\u2043\u23FA\u25A0-\u25FF]+|\d+[.)])\s+["'\u201C\u2018([]*$/;

    /**
     * Gets a value indicating whether a word following the text given starts a sentence.  A blank
     * line or a list item's bullet or number starts one, but a line break alone doesn't, as the
     * text may have been wrapped there.
     */
    const isSentenceStart = (textBefore) => {

        const context = textBefore.slice(-CONTEXT_LENGTH);

        if (LIST_ITEM_START_PATTERN.test(context)) return true;

        // The spaces, quotes and brackets between the word and the sentence before it.
        const gap = /[\s"'\u2018\u2019\u201C\u201D()[\]{}]*$/.exec(context)[0];
        const sentenceBefore = context.substring(0, context.length - gap.length);

        if (!sentenceBefore || /\n[^\S\n]*\n/.test(gap)) return true;

        return /\s/.test(gap) &&
            /[.!?\u2026]$/.test(sentenceBefore) &&
            !ABBREVIATION_PATTERN.test(sentenceBefore);
    };

    /**
     * Gets a value indicating whether a word is all in upper case, as SQL is, apart from any
     * ending such as "'s".  The word "I" is too.
     */
    const isUpperCase = (word) => !/\p{Ll}/u.test(word.replace(LOWER_CASE_ENDINGS_PATTERN, ""));

    /**
     * Gets the class for a match, or null where it is to be left as it is.
     */
    const getClassName = (match, textBefore) => {

        const { fileLine, dotted, pascal, word } = match.groups;

        if (fileLine) return CLASS_NAMES.fileLine;

        if (dotted) return LETTERS_ONLY_PATTERN.test(dotted) ? null : CLASS_NAMES.dotted;

        if (pascal) return CLASS_NAMES.pascal;

        if (!word || isUpperCase(word) || isSentenceStart(textBefore)) return null;

        return CLASS_NAMES.word;
    };

    const highlightTextNode = (textNode, textBefore) => {

        const text = textNode.data;
        const fragment = document.createDocumentFragment();
        let end = 0;

        for (const match of text.matchAll(TOKEN_PATTERN)) {

            const contextStart = Math.max(match.index - CONTEXT_LENGTH, 0);
            const className = getClassName(
                match,
                (contextStart ? "" : textBefore) + text.substring(contextStart, match.index)
            );

            if (!className) continue;

            const span = Ren.HtmlUtils.create("span")._addClass(className);

            span.textContent = match[0];
            fragment.append(text.substring(end, match.index), span);
            end = match.index + match[0].length;
        }

        if (!end) return;

        fragment.append(text.substring(end));
        textNode.replaceWith(fragment);
    };

    /**
     * Wraps the names in an element's text.
     */
    const highlight = (element) => {

        let textBefore = "";

        const addText = (text) => { textBefore = (textBefore + text).slice(-CONTEXT_LENGTH); };

        const visit = (parent) => {

            // Copied, as text nodes are replaced along the way.
            const nodes = Array.from(parent.childNodes);

            for (let i = 0; i < nodes.length; i++) {

                const node = nodes[i];

                if (node.nodeType === Node.TEXT_NODE) {

                    const text = node.data;

                    highlightTextNode(node, textBefore);
                    addText(text);
                    continue;
                }

                if (node.nodeType !== Node.ELEMENT_NODE) continue;

                if (node.tagName === "BR") {

                    addText("\n");
                    continue;
                }

                const isInline = INLINE_TAG_NAMES.has(node.tagName);

                if (!isInline) addText(BLOCK_BREAK);

                if (node.matches(SKIPPED_SELECTOR)) {

                    if (isInline) addText(node.textContent);
                }
                else {

                    visit(node);
                }

                if (!isInline) addText(BLOCK_BREAK);
            }
        };

        visit(element);
    };

    return {
        highlight
    };
})();
