/**
 * Shows a window for conditions written in Ren.ValueExpression's language, one per line, laid out
 * as the function editor is, with its highlighting and its autocomplete of value and rowVals.
 */
Ren.ValueExpressionEditorWindow = (() => {

    const PARAMETER_NAMES = ["value", "rowVals"];

    /**
     * Opens the window.  Options: { label, validate, tabularData, width, height }.
     * label is shown above the conditions.  validate(text) gets an error message, or null where
     * the text may be applied: while it gets one, the message shows beneath them and nothing is
     * applied.  tabularData's columns are suggested after rowVals.
     */
    const open = (title, initialText, onApply, options) => {

        // A settings window offers the text itself (see Ren.MenuItemProbe).
        Ren.MenuItemProbe.intercept("text", {
            title,
            initialText,
            onApply,
            options: options || {}
        });

        const validate = options?.validate;
        let autoComplete = null;

        const renderContent = (contentContainer, popup) => {

            const editorElement =
                Ren.HtmlTemplateFunctions.reifyHtmlTemplate("ValueExpressionEditor", {});

            const labelElement =
                editorElement.querySelector(".js-ren-value-expression-editor-label");
            const errorElement =
                editorElement.querySelector(".js-ren-value-expression-editor-error");
            const textarea =
                editorElement.querySelector(".ren-function-editor-widget__edit-textarea");

            labelElement.textContent = options?.label ?? "";
            labelElement.hidden = !options?.label;

            const highlighting = Ren.FunctionEditorHighlighting.attach(
                editorElement.querySelector(".ren-function-editor-widget__edit-box"),
                initialText || ""
            );

            autoComplete = Ren.FunctionEditorAutoComplete.attach(
                editorElement,
                highlighting,
                PARAMETER_NAMES,
                { tabularData: options?.tabularData ?? null, paras: null }
            );

            const focusAtEnd = () => {

                textarea.focus();
                textarea.setSelectionRange(textarea.value.length, textarea.value.length);
            };

            // Applies the text unless validate finds an error in it, which is shown instead.
            const tryApply = () => {

                const error = validate ? validate(textarea.value) : null;

                errorElement.textContent = error || "";
                errorElement.hidden = !error;

                if (error) return false;

                onApply(textarea.value);

                return true;
            };

            const applyAndClose = () => {

                if (tryApply()) {
                    popup.closeWindow();
                }
                else {

                    textarea.focus();
                }
            };

            const parameterElements =
                editorElement.querySelectorAll(".js-ren-function-editor-parameter");

            for (let index = 0; index < parameterElements.length; index++) {

                const name = parameterElements[index]
                    .querySelector(".ren-function-editor-widget__parameter-name").textContent;

                // Keep focus (and so the caret) in the textarea rather than the clicked span.
                parameterElements[index].addEventListener("mousedown", (e) => e.preventDefault());
                parameterElements[index].addEventListener(
                    "click",
                    () => highlighting.insertText(name)
                );
            }

            editorElement.querySelector(".js-ren-value-expression-editor-ok")
                .addEventListener("click", applyAndClose);

            editorElement.querySelector(".js-ren-value-expression-editor-apply")
                .addEventListener("click", () => {

                    tryApply();
                    focusAtEnd();
                });

            editorElement.querySelector(".js-ren-value-expression-editor-cancel")
                .addEventListener("click", () => popup.closeWindow());

            // The autocomplete handles its keys on the textarea first, so these come after it.
            editorElement.addEventListener("keydown", (e) => {

                e.stopPropagation();

                if (e.ctrlKey && e.key === "Enter") {

                    e.preventDefault();
                    applyAndClose();
                }
                else if (e.altKey && e.key === "Enter") {

                    e.preventDefault();
                    tryApply();
                    focusAtEnd();
                }
                else if (e.key === "Escape") {

                    e.preventDefault();
                    popup.closeWindow();
                }
            });

            // The editor fills the window, its code box taking the height the rest leaves.
            contentContainer.style.cssText +=
                "display: flex; flex-direction: column; height: 100%; overflow: hidden;";
            editorElement.style.flex = "1";
            editorElement.style.minHeight = "0";

            contentContainer.appendChild(editorElement);

            setTimeout(() => {

                window.getSelection()?.removeAllRanges();
                focusAtEnd();
            }, 0);
        };

        Ren.PopupWindow(
            "ren-value-expression-editor-window",
            renderContent,
            title,
            {
                width: options?.width ?? 460,
                height: options?.height ?? 240,
                centred: true,
                isResizable: true,
                verticalScrollbar: false,
                horizontalScrollbar: false,
                onClose: () => autoComplete?.destroy()
            }
        );
    };

    return {
        open
    };
})();
