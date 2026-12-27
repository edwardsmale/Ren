/**
 * Creates a small non-modal popup window of sliders for the heights of a grid set's rows, which
 * take effect as they are changed.  The heading and totals rows have the same height as the others
 * unless their section is enabled, when all three are set independently.  The OK button only
 * closes the window, as do its title bar, Enter and Escape.
 */
Ren.CreateRowHeightsPopupWindow = (gridSetVisualisation, centredOnPoint) => {

    const { minRowHeight, maxRowHeight } = Ren.DataGridRowHeight;
    const { defaultRowHeight } = Ren.DataGridConstants;

    // Those shown, which are only the grid's settings where they are in use.
    let heights = Ren.DataGridRowHeight.getRowHeights(gridSetVisualisation);
    let isSectionEnabled = Ren.DataGridRowHeight.hasOwnHeights(gridSetVisualisation);

    const applyHeights = () => Ren.DataGridRowHeight.setRowHeights(gridSetVisualisation, {
        rowHeight: heights.rowHeight,
        headingRowHeight: isSectionEnabled ? heights.headingRowHeight : null,
        totalsRowHeight: isSectionEnabled ? heights.totalsRowHeight : null
    });

    const renderContent = (contentContainer, popup) => {

        const content = Ren.HtmlTemplateFunctions.reifyHtmlTemplate("RowHeightsPopup", {});
        const enableCheckbox = content.querySelector(".js-ren-row-heights-popup-enable");
        const resetButton = content.querySelector(".js-ren-row-heights-popup-reset");

        const createRow = (label, settingName, qaClassName) => Ren.CreateSliderRow({
            label,
            unitLabel: "px",
            min: minRowHeight,
            max: maxRowHeight,
            value: heights[settingName],
            defaultValue: defaultRowHeight,
            qaClassName,
            onChange: (value) => {

                heights[settingName] = Math.round(value);

                showSection();
                applyHeights();
            }
        });

        const row = createRow("Rows", "rowHeight", "qa-ren-row-heights-row");
        const headingRow =
            createRow("Heading row", "headingRowHeight", "qa-ren-row-heights-heading-row");
        const totalsRow =
            createRow("Totals row", "totalsRowHeight", "qa-ren-row-heights-totals-row");

        // While the section isn't enabled its sliders follow the rows', so enabling it starts from
        // the heights the grid has.
        const showSection = () => {

            enableCheckbox.checked = isSectionEnabled;
            headingRow.setDisabled(!isSectionEnabled);
            totalsRow.setDisabled(!isSectionEnabled);

            if (isSectionEnabled) return;

            heights.headingRowHeight = heights.rowHeight;
            heights.totalsRowHeight = heights.rowHeight;
            headingRow.showValue(heights.rowHeight);
            totalsRow.showValue(heights.rowHeight);
        };

        enableCheckbox.addEventListener("change", () => {

            isSectionEnabled = enableCheckbox.checked;

            showSection();
            applyHeights();
        });

        resetButton.addEventListener("click", () => {

            isSectionEnabled = false;

            Ren.DataGridRowHeight.setRowHeights(gridSetVisualisation, {
                rowHeight: null,
                headingRowHeight: null,
                totalsRowHeight: null
            });

            heights = Ren.DataGridRowHeight.getRowHeights(gridSetVisualisation);
            row.showValue(heights.rowHeight);
            showSection();
        });

        content.querySelector(".js-ren-row-heights-popup-ok")
            .addEventListener("click", () => popup.closeWindow());

        content.addEventListener("keydown", e => {

            e.stopPropagation();

            if (e.key === "Escape" || (e.key === "Enter" && e.target.tagName !== "BUTTON")) {

                e.preventDefault();
                popup.closeWindow();
            }
        });

        content.querySelector(".js-ren-row-heights-popup-rows").append(row.element);
        content.querySelector(".js-ren-row-heights-popup-section-rows")
            .append(headingRow.element, totalsRow.element);

        showSection();

        contentContainer.appendChild(content);
    };

    Ren.PopupWindow(
        "ren-row-heights-popup",
        renderContent,
        "Row Heights",
        {
            width: 320,
            height: 186,
            centred: false,
            centredOnPoint: centredOnPoint || null,
            isResizable: false,
            verticalScrollbar: false,
            horizontalScrollbar: false
        }
    );
};
