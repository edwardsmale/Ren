/**
 * Edits one of an object's text properties, such as a tile's title, in a popup window with a single
 * line of text.  The text is trimmed, and the property removed when it is cleared.
 */
Ren.TextPropertyEditor = (() => {

    const setProperty = (owner, propertyName, value) => {

        const trimmedValue = value.trim();

        if (trimmedValue) {
            owner[propertyName] = trimmedValue;
        }
        else {

            delete owner[propertyName];
        }
    };

    /**
     * Opens the editor.
     *
     * @param {Function} onChange - Called once the property has been set or removed.
     */
    const open = (title, owner, propertyName, onChange) => {

        Ren.CreateOkCancelTextEditorPopupWindow(
            title,
            (value) => {

                setProperty(owner, propertyName, value);
                onChange();
            },
            {
                initialText: owner[propertyName] ?? "",
                multiline: false,
                width: 400,
                height: 110
            }
        );
    };

    return {
        open
    };
})();
