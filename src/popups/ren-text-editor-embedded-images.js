/**
 * Lets images be pasted into a textarea of HTML, as <img> elements with the image embedded as a
 * data URI.  A data URI can be millions of characters long, so the textarea shows a short name in
 * its place, such as "embedded-image-1", including for those already in the HTML.  Text copied or
 * cut from the textarea has the data URIs in it, so it can be pasted elsewhere.
 */
Ren.TextEditorEmbeddedImages = (() => {

    const DATA_URI_PATTERN = /data:image\/[a-z0-9.+-]+;base64,[a-z0-9+/=]+/gi;
    const NAME_PATTERN = /embedded-image-\d+/g;

    /**
     * Gets the images on the clipboard, or none where it has text too, as cells copied from a
     * spreadsheet do, since the text is then what is wanted.
     */
    const getPastedImages = (clipboardData) => {

        if (clipboardData.getData("text/plain")) return [];

        return Array.from(clipboardData.files).filter(file => file.type.startsWith("image/"));
    };

    const readAsDataUri = (file) => new Promise((resolve, reject) => {

        const reader = new FileReader();

        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
    });

    /**
     * Puts text in place of the textarea's selection, in a way that can be undone where the
     * browser allows it.
     */
    const insertText = (textarea, text) => {

        textarea.focus();

        if (document.execCommand("insertText", false, text)) return;

        textarea.setRangeText(text, textarea.selectionStart, textarea.selectionEnd, "end");
    };

    /**
     * Sets up a textarea, giving { setHtml, getHtml }, which set and get its HTML with the data
     * URIs in it.
     */
    const setUp = (textarea) => {

        const dataUrisByName = new Map();
        const namesByDataUri = new Map();

        const getName = (dataUri) => {

            let name = namesByDataUri.get(dataUri);

            if (!name) {

                name = "embedded-image-" + (dataUrisByName.size + 1);
                dataUrisByName.set(name, dataUri);
                namesByDataUri.set(dataUri, name);
            }

            return name;
        };

        const shorten = (html) => html.replace(DATA_URI_PATTERN, getName);
        const expand = (text) => text.replace(NAME_PATTERN, name => dataUrisByName.get(name) ?? name);

        textarea.addEventListener("paste", (e) => {

            const images = getPastedImages(e.clipboardData);

            if (images.length) {

                e.preventDefault();

                Promise.all(images.map(readAsDataUri))
                    .then(dataUris => insertText(
                        textarea,
                        dataUris.map(dataUri => "<img src=\"" + getName(dataUri) + "\">").join("\n")
                    ))
                    .catch(() => Ren.PopupErrorMessage("The image couldn't be read."));

                return;
            }

            const text = e.clipboardData.getData("text/plain");
            const shortened = shorten(text);

            if (shortened === text) return;

            e.preventDefault();
            insertText(textarea, shortened);
        });

        const copyHandler = (e) => {

            const text = textarea.value.substring(textarea.selectionStart, textarea.selectionEnd);
            const expanded = expand(text);

            if (expanded === text) return;

            e.preventDefault();
            e.clipboardData.setData("text/plain", expanded);

            if (e.type === "cut") document.execCommand("delete");
        };

        textarea.addEventListener("copy", copyHandler);
        textarea.addEventListener("cut", copyHandler);

        return {
            setHtml: (html) => { textarea.value = shorten(html); },
            getHtml: () => expand(textarea.value)
        };
    };

    return {
        setUp
    };
})();
