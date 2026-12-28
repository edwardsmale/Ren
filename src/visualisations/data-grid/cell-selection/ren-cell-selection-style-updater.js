Ren.DataGridCellSelection_StyleUpdater = (
    dataGroupingSettings,
    dataGridGuid,
    stateUpdater,
    gridState,
    firstLastCell) => {

    const state = stateUpdater.state;

    // A text colour set for the cells or headings is kept (see Ren.DataGridFonts), so that it can
    // be seen as it is changed.
    const selectedCellStyle = "background:#DFDFDF;border-color:#CCCCCC;" +
        "color:var(--ren-selected-cell-colour, #17213A)!important;";

    // A cell that the Find window has just found is picked out in orange, so that the user can see
    // where the search landed without hunting for the usual grey among the rows.
    const foundCellStyle = "background:#FFB24D!important;border-color:#E89B2E;color:#17213A!important;";

    const cellSelectionStylesheet = Ren.DynamicStylesheets
        .setupDynamicStylesheet(dataGridGuid, "cell-selection")
        .getStylesheet();

    const dataGridCellSelector = (c, rowIndexIncHeadings) => `.${dataGridGuid} .ren-data-grid__cell.ren-c-${c}.ren-r-${rowIndexIncHeadings}`;
    const dataGridRowSelector = (rowIndexIncHeadings) => `.${dataGridGuid} .ren-data-grid__cell.ren-r-${rowIndexIncHeadings}`;
    const dataGridColumnSelector = (c) => `.${dataGridGuid} .ren-data-grid__cell.ren-c-${c}`;
    const dataGridAllSelector = "." + dataGridGuid + " .ren-data-grid__cell";

    const rectCalculator = Ren.DataGridCellSelection_RectCalculator(dataGroupingSettings);

    // Visits the indexes (including headings) of the rows the grid has in the page, once the grid
    // has given it (see setRenderedRows).
    let forEachRenderedRow = null;

    /**
     * Gets the indexes (including headings) of the rows in the given extent that are styled: only
     * those in the page, as a rule for each of a million selected rows makes a stylesheet longer
     * than a string can be.  The selection is restyled as the grid renders more rows.
     */
    const getRowIndexesToStyle = (extent) => {

        if (!forEachRenderedRow) return rectCalculator.getRectExtentRowIndexes(extent);

        const rowIndexes = [];

        forEachRenderedRow(r => {

            const y = dataGroupingSettings.getRowY(r);

            if (y >= extent.minY && y <= extent.maxY) rowIndexes.push(r);
        });

        return rowIndexes;
    };

    const outlineStyles = Ren.DataGridCellSelection_OutlineStyles(
        dataGroupingSettings,
        dataGridGuid,
        gridState,
        firstLastCell,
        getRowIndexesToStyle
    );

    /**
     * Adds styles to the given array to highlight the cells in the given range.
     */
    const addRectCellStyles = (styles, rect, style) => {

        const rectExtent = rectCalculator.getRectExtent(rect);

        if (rect.selectionType === "cell" || rect.selectionType === "column-v") {

            const rowIndexesIncHeadings = getRowIndexesToStyle(rectExtent);

            for (let x = rectExtent.minX; x <= rectExtent.maxX; x++) {

                const c = dataGroupingSettings.getColIndex(x);

                for (let i = 0; i < rowIndexesIncHeadings.length; i++) {

                    const r = rowIndexesIncHeadings[i];

                    styles.push(dataGridCellSelector(c, r) + ` { ${style} }`);
                }
            }
        }
        else if (rect.selectionType === "row") {

            const rowIndexesIncHeadings = getRowIndexesToStyle(rectExtent);

            for (let i = 0; i < rowIndexesIncHeadings.length; i++) {

                const r = rowIndexesIncHeadings[i];

                styles.push(dataGridRowSelector(r) + ` { ${style} }`);
            }
        }
        else if (rect.selectionType === "column") {

            for (let x = rectExtent.minX; x <= rectExtent.maxX; x++) {
                styles.push(dataGridColumnSelector(dataGroupingSettings.getColIndex(x)) + ` { ${style} }`);
            }
        }
        else {

            styles.push(dataGridAllSelector + ` { ${style} }`);
        }
    };

    const updateCellSelectionStyles = (state) => {

        const originalStyles = cellSelectionStylesheet.textContent;

        const styles = [];

        const selectionStyle = state.isFoundCell ? foundCellStyle : selectedCellStyle;

        // Skip any malformed rect (missing a start or end cell) so a single bad entry cannot throw
        // and leave the whole selection unrendered.
        const isCompleteRect = (rect) => rect && rect.startCell && rect.endCell;

        const outlinedRects = [];

        state.selectedRects.forEach(rect => {

            if (!isCompleteRect(rect)) return;

            addRectCellStyles(styles, rect, selectionStyle);
            outlinedRects.push(rect);
        });

        if (isCompleteRect(state.dragRect)) {

            addRectCellStyles(styles, state.dragRect, selectedCellStyle);
            outlinedRects.push(state.dragRect);

            if (state.dragRect.startCell.x !== state.dragRect.endCell.x ||
                state.dragRect.startCell.y !== state.dragRect.endCell.y) {

                // While dragging, disable pointer events on elements within the cells, as these
                // interfere with the drag operation.  Such elements include hyperlinks, spans for
                // adding colour, and elements for italic and bold text.

                styles.push(`.ren-data-grid__cell * { pointer-events: none }`);
            }
        }

        outlineStyles.addOutlineStyles(styles, outlinedRects);

        const updatedStyles = styles.join("\n");

        if (originalStyles === updatedStyles) return;

        cellSelectionStylesheet.textContent = updatedStyles;
    };

    Ren.Messages.Events.selectedValuesChanged.handle((changedDataGridGuid) => {

        if (changedDataGridGuid !== dataGridGuid) return;

        updateCellSelectionStyles(state);
    });

    /**
     * Restricts the selection's styles to the rows in the page, which the given function visits
     * (see getRowIndexesToStyle).
     */
    const setRenderedRows = (forEach) => {

        forEachRenderedRow = forEach;
    };

    /**
     * Styles the selected cells of rows the grid has just rendered.
     */
    const onRowsRendered = () => updateCellSelectionStyles(state);

    return {
        setRenderedRows,
        onRowsRendered
    };
};
