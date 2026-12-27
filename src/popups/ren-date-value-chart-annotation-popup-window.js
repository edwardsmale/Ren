/**
 * Creates a small non-modal popup window editing one of a date/value chart's annotations: its label
 * and text, the dates it shades, and its colour (see Ren.DateValueChart_Annotations).
 *
 * Options: { title, annotation, colour, onApply, onRemove }.  colour is the one it is drawn in.
 * onApply is given the edited annotation, a copy that keeps what the window doesn't show.  Without
 * onRemove, as for one being added, there is no Remove button.
 */
Ren.CreateDateValueChartAnnotationPopupWindow = (options) => {

    const renderContent = (contentContainer, popup) => {

        const content = Ren.HtmlTemplateFunctions.reifyHtmlTemplate(
            "DateValueChartAnnotationPopup",
            {}
        );

        contentContainer.appendChild(content);

        const find = (name) => content.querySelector(".js-ren-annotation-popup-" + name);

        const labelInput = find("label");
        const textInput = find("text");
        const fromInput = find("from");
        const toInput = find("to");
        const colourInput = find("colour");
        const errorElement = find("error");
        const removeButton = find("remove");
        const annotation = options.annotation;

        labelInput.value = annotation.label || "";
        textInput.value = annotation.text || "";
        fromInput.value = (annotation.from || "").substring(0, 10);
        toInput.value = (annotation.to || "").substring(0, 10);
        colourInput.value = options.colour.toLowerCase();
        removeButton.hidden = !options.onRemove;

        const setOrDelete = (edited, name, value) => {

            if (value) {
                edited[name] = value;
            }
            else {

                delete edited[name];
            }
        };

        const apply = () => {

            const edited = Object.assign({}, annotation);

            setOrDelete(edited, "label", labelInput.value.trim());
            setOrDelete(edited, "text", textInput.value.trim());
            setOrDelete(edited, "from", fromInput.value);
            setOrDelete(edited, "to", toInput.value);
            edited.colour = colourInput.value;

            const isEmpty = !edited.label && !edited.text && !edited.from && !edited.to;

            errorElement.hidden = !isEmpty;

            if (isEmpty) return;

            // A note put where the chart was clicked stands at its shading once it has some.
            if (!options.onRemove && (edited.from || edited.to)) delete edited.position;

            options.onApply(edited);
            popup.closeWindow();
        };

        find("ok").addEventListener("click", () => apply());
        find("cancel").addEventListener("click", () => popup.closeWindow());

        removeButton.addEventListener("click", () => {

            options.onRemove();
            popup.closeWindow();
        });

        content.addEventListener("keydown", (event) => {

            event.stopPropagation();

            if (event.key === "Escape") {

                event.preventDefault();
                popup.closeWindow();
            }
            else if (event.key === "Enter"
                && (event.ctrlKey || event.target.tagName === "INPUT")) {

                event.preventDefault();
                apply();
            }
        });

        setTimeout(() => {

            window.getSelection()?.removeAllRanges();
            labelInput.focus();
        }, 0);
    };

    Ren.PopupWindow(
        "ren-annotation-popup",
        renderContent,
        options.title,
        {
            width: 320,
            height: 260,
            centred: true,
            isResizable: true,
            verticalScrollbar: false,
            horizontalScrollbar: false
        }
    );
};
