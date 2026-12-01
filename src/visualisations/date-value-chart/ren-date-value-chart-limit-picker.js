/**
 * Draws a limit on what a chart shows, such as its series or categories, as a picker among those at
 * its top right (see DateValueChart_ColumnPickers), and opens the editor the picker and the chart's
 * menu share for it.
 */
Ren.DateValueChart_LimitPicker = (() => {

    const PICKERS_CLASS_NAME = "ren-date-value-chart-column-pickers";

    const appendSpan = (parentNode, className, text) => {

        parentNode.appendChild(
            Ren.HtmlUtils.create("span")
                ._addClass(PICKERS_CLASS_NAME + "__" + className)
                ._textContent(text)
        );
    };

    /**
     * Appends a picker to the given container, saying "Show:" and what is shown, which calls
     * onClick with the point clicked.
     */
    const render = (container, className, title, description, onClick) => {

        const picker = Ren.HtmlUtils.create("button")
            ._addClass(PICKERS_CLASS_NAME + "__picker")
            ._addClass(className)
            ._addClass("js-ren-context-menu-button")
            ._set("type", "button")
            ._set("title", title);

        appendSpan(picker, "label", "Show:");
        appendSpan(picker, "value", description);
        appendSpan(picker, "pencil", "✎");

        // Kept from the chart beneath, which may start a drag or selection on it.
        picker.addEventListener("mousedown", e => e.stopPropagation());
        picker.addEventListener("click", e => {

            e.stopPropagation();
            onClick({ x: e.pageX, y: e.pageY });
        });

        container.appendChild(picker);
    };

    /**
     * Opens an editor for a limit, with a spin box and a slider running from 1 to maxLimit, centred
     * on the given point.  applyLimit is called as the limit is changed, a typed one on Enter, and
     * for the last of a burst of changes only, as when the slider is dragged.  A click outside the
     * editor closes it.
     */
    const openEditor = (title, label, initialLimit, maxLimit, point, applyLimit) => {

        let pendingLimit;
        let isApplyPending = false;

        const applyPendingLimit = () => {

            isApplyPending = false;
            applyLimit(pendingLimit);
        };

        Ren.CreateNumberEditorPopupWindow(
            title,
            initialLimit,
            value => {

                pendingLimit = Math.min(maxLimit, Math.max(1, Math.round(value)));

                if (isApplyPending) return;

                isApplyPending = true;
                setTimeout(applyPendingLimit, 0);
            },
            {
                label,
                min: 1,
                max: maxLimit,
                step: 1,
                width: 200,
                height: 90,
                showSlider: true,
                applyTypedValuesOnEnter: true,
                closeWhenFocusLost: true,
                centredOnPoint: point
            }
        );
    };

    return {
        render,
        openEditor
    };
})();
