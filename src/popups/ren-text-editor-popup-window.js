/**
 * Creates a non-modal popup window containing an optional header, optional label, optional
 * shortcut links, and a text field with OK and Cancel buttons.
 * Options: { header, label, shortcuts, initialText, width, height, centred, isResizable,
 *            multiline }
 * When multiline is false a single-line text input is used, its text selected so typing replaces
 * it, and Enter submits; otherwise a multi-line textarea is used (the default) and Ctrl+Enter
 * submits.
 */
Ren.CreateOkCancelTextEditorPopupWindow = (title, onOk, options) => {

    const width = (options && options.width) || 320;
    const height = (options && options.height) || 150;
    const centred = !options || options.centred !== false;
    const isResizable = !options || options.isResizable !== false;
    const multiline = !options || options.multiline !== false;

    const renderContent = (contentContainer, popup) => {

        contentContainer.style.cssText += "display: flex; flex-direction: column; height: 100%; overflow: hidden;";

        const wrapper = document.createElement("div");
        wrapper.style.cssText = "display: flex; flex-direction: column; flex: 1; padding: 12px; min-height: 0;";

        if (options && options.header) {

            const header = document.createElement("div");
            header.style.cssText = "font-weight: bold; margin-bottom: 8px;";
            header.textContent = options.header;
            wrapper.appendChild(header);
        }

        if (options && options.label) {

            const label = document.createElement("label");
            label.style.cssText = "font-size: 0.875rem; margin-bottom: 4px;";
            label.textContent = options.label;
            wrapper.appendChild(label);
        }

        const inputField = document.createElement(multiline ? "textarea" : "input");

        inputField.className = "qa-ren-text-editor-input";

        if (!multiline) inputField.type = "text";

        inputField.value = (options && options.initialText) || "";
        inputField.style.cssText = multiline ?
            `
            flex: 1;
            min-height: 0;
            padding: 6px;
            border: 1px solid #999;
            font-family: Calibri, Arial, sans-serif;
            box-sizing: border-box;
            resize: none;
            margin-bottom: 10px;
            outline: none;
            ` :
            `
            padding: 6px;
            border: 1px solid #999;
            font-family: Calibri, Arial, sans-serif;
            box-sizing: border-box;
            margin-bottom: 10px;
            outline: none;
            `;

        if (options && options.shortcuts && options.shortcuts.length > 0) {

            const shortcutsDiv = document.createElement("div");
            shortcutsDiv.style.cssText = "display: flex; flex-wrap: wrap; gap: 4px 8px; margin-top: 4px; margin-bottom: 6px;";

            options.shortcuts.forEach(text => {

                const link = document.createElement("a");
                link.href = "#";
                link.textContent = text;
                link.style.cssText = "font-size: 0.8rem;";
                link.addEventListener("click", e => {

                    e.preventDefault();
                    inputField.value += text;
                    inputField.focus();
                });
                shortcutsDiv.appendChild(link);
            });

            wrapper.appendChild(shortcutsDiv);
        }

        const buttonsDiv = document.createElement("div");
        buttonsDiv.style.cssText = "display: flex; gap: 6px; justify-content: flex-end;";

        const createButton = (text, className, onClick) => {

            const btn = document.createElement("button");
            btn.textContent = text;
            btn.className = className;
            btn.addEventListener("click", onClick);
            return btn;
        };

        const okBtn = createButton("OK", "qa-ren-text-editor-ok", () => {

            onOk(inputField.value);
            popup.closeWindow();
        });

        okBtn.title = `Apply the change and close the popup (${multiline ? "Ctrl+Enter" : "Enter"})`;

        const cancelBtn = createButton("Cancel", "qa-ren-text-editor-cancel", () => {

            popup.closeWindow();
        });

        buttonsDiv.appendChild(okBtn);
        buttonsDiv.appendChild(cancelBtn);

        wrapper.appendChild(inputField);
        wrapper.appendChild(buttonsDiv);
        contentContainer.appendChild(wrapper);

        inputField.addEventListener("keydown", e => {

            e.stopPropagation();

            // In multi-line mode, Ctrl+Enter submits (so plain Enter can insert newlines).  In
            // single-line mode, plain Enter submits.
            const submitKeyPressed = multiline ?
                (e.ctrlKey && e.key === "Enter") :
                (e.key === "Enter");

            if (submitKeyPressed) {

                e.preventDefault();
                onOk(inputField.value);
                popup.closeWindow();
            }
            else if (e.key === "Escape") {

                e.preventDefault();
                popup.closeWindow();
            }
        });

        setTimeout(() => {

            window.getSelection()?.removeAllRanges();
            inputField.focus();

            // A single line is selected, so typing replaces it.
            if (!multiline) inputField.select();
        }, 0);
    };

    Ren.PopupWindow(
        "ren-text-editor-popup",
        renderContent,
        title,
        {
            width: width,
            height: height,
            centred: centred,
            isResizable: isResizable,
            verticalScrollbar: false,
            horizontalScrollbar: false
        }
    );
};

/**
 * Creates a non-modal popup window containing a textarea with OK, Apply, and Cancel buttons.
 * Options: { width, height, centred, isResizable, label, validate, allowPastedImages }
 * label is shown above the textarea.  validate(text) gets an error message, or null where the text
 * may be applied: while it gets one, the message shows beneath the textarea and nothing is applied.
 * allowPastedImages, for text that is HTML, embeds images pasted into it (see
 * Ren.TextEditorEmbeddedImages).
 */
Ren.CreateTextEditorPopupWindow = (title, initialText, onApply, options) => {

    // A settings window offers the text itself (see Ren.MenuItemProbe).
    Ren.MenuItemProbe.intercept("text", { title, initialText, onApply, options: options || {} });

    const width = (options && options.width) || 320;
    const height = (options && options.height) || 110;
    const centred = !options || options.centred !== false;
    const isResizable = !options || options.isResizable !== false;
    const validate = options && options.validate;

    const renderContent = (contentContainer, popup) => {

        contentContainer.style.cssText += "display: flex; flex-direction: column; height: 100%; overflow: hidden;";

        const wrapper = document.createElement("div");
        wrapper.style.cssText = "display: flex; flex-direction: column; flex: 1; padding: 12px; min-height: 0;";

        if (options && options.label) {

            const label = document.createElement("label");
            label.style.cssText = "font-size: 0.875rem; margin-bottom: 4px;";
            label.textContent = options.label;
            wrapper.appendChild(label);
        }

        const textarea = document.createElement("textarea");

        const embeddedImages = options && options.allowPastedImages
            ? Ren.TextEditorEmbeddedImages.setUp(textarea)
            : null;

        const getText = () => embeddedImages ? embeddedImages.getHtml() : textarea.value;

        if (embeddedImages) {
            embeddedImages.setHtml(initialText || "");
        }
        else {

            textarea.value = initialText || "";
        }

        textarea.style.cssText = `
            flex: 1;
            min-height: 0;
            padding: 6px;
            border: 1px solid #999;
            font-family: Calibri, Arial, sans-serif;
            box-sizing: border-box;
            resize: none;
            margin-bottom: 10px;
            outline: none;
        `;

        const focusAtEnd = () => {

            textarea.focus();
            textarea.setSelectionRange(textarea.value.length, textarea.value.length);
        };

        const errorDiv = document.createElement("div");
        errorDiv.className = "ren-text-editor-popup__error";
        errorDiv.style.cssText = "color: #c00; font-size: 0.875rem; margin: -6px 0 8px; display: none;";

        // Applies the text unless validate finds an error in it, which is shown instead.
        const tryApply = () => {

            const text = getText();
            const error = validate ? validate(text) : null;

            errorDiv.textContent = error || "";
            errorDiv.style.display = error ? "" : "none";

            if (error) return false;

            onApply(text);

            return true;
        };

        const buttonsDiv = document.createElement("div");
        buttonsDiv.style.cssText = "display: flex; gap: 6px; justify-content: flex-end;";

        const createButton = (text, onClick) => {

            const btn = document.createElement("button");
            btn.textContent = text;
            btn.addEventListener("click", onClick);
            return btn;
        };

        const okBtn = createButton("OK", () => {

            if (tryApply()) {
                popup.closeWindow();
            }
            else {

                textarea.focus();
            }
        });

        okBtn.title = "Apply the change and close the popup (Ctrl+Enter)";

        const applyBtn = createButton("Apply", () => {

            tryApply();
            focusAtEnd();
        });

        applyBtn.title = "Apply the change without closing the popup (Alt+Enter)";

        const cancelBtn = createButton("Cancel", () => {

            popup.closeWindow();
        });

        buttonsDiv.appendChild(okBtn);
        buttonsDiv.appendChild(applyBtn);
        buttonsDiv.appendChild(cancelBtn);

        wrapper.appendChild(textarea);
        wrapper.appendChild(errorDiv);
        wrapper.appendChild(buttonsDiv);
        contentContainer.appendChild(wrapper);

        textarea.addEventListener("keydown", e => {

            e.stopPropagation();

            if (e.ctrlKey && e.key === "Enter") {

                e.preventDefault();

                if (tryApply()) popup.closeWindow();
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

        setTimeout(() => {

            window.getSelection()?.removeAllRanges();
            focusAtEnd();
        }, 0);
    };

    Ren.PopupWindow(
        "ren-text-editor-popup",
        renderContent,
        title,
        {
            width: width,
            height: height,
            centred: centred,
            isResizable: isResizable,
            verticalScrollbar: false,
            horizontalScrollbar: false
        }
    );
};
