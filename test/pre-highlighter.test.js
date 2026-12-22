// Tests which names in a <ren-pre> are wrapped (see Ren.PreHighlighter).

// Gets what is wrapped in the HTML given, each as "kind:text".
const getHighlights = (html) => {

    const element = document.createElement("div");

    element.innerHTML = html;

    const textBefore = element.textContent;

    Ren.PreHighlighter.highlight(element);

    // Nothing of the text itself is changed.
    expect(element.textContent).toBe(textBefore);

    return Array.from(element.querySelectorAll("span[class^='ren-pre__']"))
        .map(span => span.className.replace("ren-pre__", "") + ":" + span.textContent);
};

describe("Pre highlighting", () => {

    test("wraps Pascal-cased names of more than one word, wherever they are in a sentence", () => {

        expect(getHighlights("<pre>FirstName and then HTMLParser, OrderID.</pre>")).toEqual([
            "pascal-case-name:FirstName",
            "pascal-case-name:HTMLParser",
            "pascal-case-name:OrderID"
        ]);

        expect(getHighlights("<pre>the firstName and _lastName</pre>")).toEqual([]);
    });

    test("wraps capitalised words, but not those starting a sentence", () => {

        expect(getHighlights("<pre>The order goes to Finance. Then I think \"It goes\" on Monday! (Next</pre>"))
            .toEqual([
                "capitalised-word:Finance",
                "capitalised-word:It",
                "capitalised-word:Monday"
            ]);
    });

    test("leaves words all in upper case alone", () => {

        expect(getHighlights("<pre>the SQL, SQL's, SQL-based, HTTP2 and MAX_SIZE that I'm sending O'Brien</pre>"))
            .toEqual(["capitalised-word:O'Brien"]);
    });

    test("takes blank lines, blocks and list items as starting sentences, but not wrapped lines", () => {

        expect(getHighlights("<pre>One\n\nTwo\n- Three\n2) Four\nsent to\nFinance</pre><p>Five</p>Six"))
            .toEqual(["capitalised-word:Finance"]);
    });

    test("takes any of the usual bullets as starting a sentence", () => {

        ["\u25CF", "\u2022", "\u25CB", "\u25AA", "\u25B8", "\u23FA", "\u2013", "*"].forEach(bullet => {

            expect(getHighlights("<pre>" + bullet + " Almost all\n  " + bullet + " Almost all of Finance</pre>"))
                .toEqual(["capitalised-word:Finance"]);
        });
    });

    test("follows a sentence into and out of inline elements, and past abbreviations", () => {

        expect(getHighlights("<pre>Sent <b>Friday</b>. <i>Then</i> teams, e.g. Sales</pre>")).toEqual([
            "capitalised-word:Friday",
            "capitalised-word:Sales"
        ]);
    });

    test("wraps filenames with line numbers whole", () => {

        expect(getHighlights(
            "<pre>_PondDetails.cshtml:23, PondCleaner.cs:40-52. FishCounter.cs:118 " +
            "src/app/main.js:7</pre>"
        )).toEqual([
            "file-line:_PondDetails.cshtml:23",
            "file-line:PondCleaner.cs:40-52",
            "file-line:FishCounter.cs:118",
            "file-line:src/app/main.js:7"
        ]);
    });

    test("wraps dotted expressions whole, leaving a full stop after them", () => {

        expect(getHighlights("<pre>Uses Pond.FishName. Then order.total, i.e. 2.5</pre>")).toEqual([
            "dotted-expression:Pond.FishName",
            "dotted-expression:order.total"
        ]);
    });

    test("leaves links, URLs and email addresses alone", () => {

        expect(getHighlights(
            "<pre>see <a href='#'>FirstName</a> https://example.com:80/FirstName Some.One@example.com</pre>"
        )).toEqual([]);
    });
});
