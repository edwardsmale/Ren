/**
 * Creates a small popup window of labelled text boxes, each of which takes effect as it is typed
 * in.  A click outside the window, its title bar, Enter or Escape closes it.  Options: { title,
 * className, textBoxes, leftPos, topPos }.  Each of the text boxes is the options of a
 * Ren.CreateTextBoxRow.
 */
Ren.CreateTextBoxesPopupWindow = (options) => {

    const { title, className, textBoxes, leftPos, topPos } = options;

    const renderContent = (contentContainer, popup) => {

        const rows = textBoxes.map(Ren.CreateTextBoxRow);

        // All of them, as one's placeholder can depend on another.
        const update = () => rows.forEach(row => row.update());

        contentContainer.append(...rows.map(row => row.element));

        contentContainer.addEventListener("input", update);

        contentContainer.addEventListener("keydown", e => {

            if (e.key === "Enter") popup.closeWindow();
        });

        rows[0]?.element.querySelector("input").focus();
    };

    return Ren.PopupWindow(
        className,
        renderContent,
        title,
        {
            leftPos,
            topPos,
            autoSized: true,
            isResizable: false,
            verticalScrollbar: false,
            horizontalScrollbar: false,
            closeWhenFocusLost: true
        }
    );
};
