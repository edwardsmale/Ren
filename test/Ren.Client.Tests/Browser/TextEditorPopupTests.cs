namespace Ren.Client.Tests.Browser;

// These tests cover the popup that edits a line of text, or several (see
// Ren.CreateOkCancelTextEditorPopupWindow).
[TestClass]
public class TextEditorPopupTests : BrowserTest
{
    // Opens the editor with some text, keeping what OK gives in window.textEditorResult.
    private Task OpenEditorAsync(bool multiline) => Page.EvaluateAsync("""
        (multiline) => window.Ren.CreateOkCancelTextEditorPopupWindow(
            "Edit",
            (value) => { window.textEditorResult = value; },
            { initialText: "Old text", multiline }
        )
        """, multiline);

    // Gets the input's selected range, as "start-end".
    private Task<string> SelectionAsync() => Page.EvaluateAsync<string>("""
        () => {
            const input = document.querySelector(".qa-ren-text-editor-input");
            return input.selectionStart + "-" + input.selectionEnd;
        }
        """);

    [TestMethod("a single-line editor opens with its text selected, so typing replaces it")]
    public async Task ASingleLineEditorOpensWithItsTextSelected()
    {
        await Ren.OpenAsync("popup-host.html");
        await OpenEditorAsync(false);

        var input = Page.Locator(".qa-ren-text-editor-input");

        await Expect(input).ToBeFocusedAsync();
        await Poll(SelectionAsync).ToBe("0-8");

        await Page.Keyboard.TypeAsync("New");
        await Page.Keyboard.PressAsync("Enter");

        Expect(await Page.EvaluateAsync<string>("() => window.textEditorResult")).ToBe("New");
    }

    [TestMethod("a multi-line editor opens with none of its text selected")]
    public async Task AMultiLineEditorOpensWithNoneOfItsTextSelected()
    {
        await Ren.OpenAsync("popup-host.html");
        await OpenEditorAsync(true);

        await Expect(Page.Locator(".qa-ren-text-editor-input")).ToBeFocusedAsync();

        var selection = (await SelectionAsync()).Split('-');

        Expect(selection[0]).ToBe(selection[1]);
    }
}
