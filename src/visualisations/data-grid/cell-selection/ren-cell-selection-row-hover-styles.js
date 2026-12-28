/**
 * Handles cell selection in a datagrid.  This includes selecting cells, rows, and columns, and
 * copying the selected cells to the clipboard.
 */
Ren.DataGridCellSelection_RowHoverStyles = (dataGridGuid, gridState, visualisation) => {

    const rowHoverStylesheet = Ren.DynamicStylesheets
        .setupDynamicStylesheet(dataGridGuid, "rowhover")
        .getStylesheet();

    // Cells whose style functions set a background or colour keep it, being marked by
    // Ren.DataGridCellStyles.
    const getRowHoverRules = (r) => {

        const setBackground = Ren.DataGridRowColours.getHoveredRowBackground(visualisation);
        const gridBackground = Ren.Theme.cssValue("data-grid-background", "white");

        // Kept opaque, as rows scroll beneath the frozen ones.
        const background = setBackground
            ? Ren.Colours.flattenOver(
                setBackground,
                `var(--ren-row-background, ${gridBackground})`
            )
            : Ren.Theme.cssValue("data-grid-row-hover-background", "#FFEFFE");

        // The theme's text colour suits its own background, or one that is mostly see-through.
        const colour = setBackground && Ren.Colours.getOpacity(setBackground) >= 0.5
            ? Ren.Colours.contrastingTextColour(setBackground)
            : Ren.Theme.cssValue("data-grid-row-hover-colour", "black");

        const rowSelector = `.${gridState.dataGridGuid} .ren-r-${r}`;

        return `${rowSelector}:not(.ren-data-grid__cell--styled-background)` +
            `{ background-color:${background}!important }\n` +
            `${rowSelector}:not(.ren-data-grid__cell--styled-colour) { color:${colour}!important }`;
    };

    let hoverRowIndexIncludingHeadings = -1;

    // Gets a value indicating whether a row has the clicked row's highlight, which is shown rather
    // than this one, once the grid has given it (see setIsRowHighlighted).
    let isRowHighlighted = () => false;

    const updateRowHover = () => {

        const r = hoverRowIndexIncludingHeadings;

        rowHoverStylesheet.textContent = r === -1 || isRowHighlighted(r) ? "" : getRowHoverRules(r);
    };

    const setIsRowHighlighted = (newIsRowHighlighted) => {

        isRowHighlighted = newIsRowHighlighted;
    };

    /**
     * Highlights the row when the mouse is over it.
     */
    const rowHoverMouseOver = (r) => {

        if (Ren.QA.isIvt()) return;

        // Read on every move, so that turning it off clears a highlight left from before.
        if (visualisation.highlightHoveredRow === false) {

            if (hoverRowIndexIncludingHeadings === -1) return;

            hoverRowIndexIncludingHeadings = -1;
            rowHoverStylesheet.textContent = "";
            return;
        }

        if (hoverRowIndexIncludingHeadings !== r) {

            hoverRowIndexIncludingHeadings = r;
            updateRowHover();
        }
    };

    /**
     * Removes the row highlight when the mouse leaves the row.
     */
    const rowHoverMouseLeave = (r) => {

        if (Ren.QA.isIvt()) return;

        if (hoverRowIndexIncludingHeadings === r) {

            hoverRowIndexIncludingHeadings = -1;
            rowHoverStylesheet.textContent = "";
        }
    };

    return {
        rowHoverMouseOver,
        rowHoverMouseLeave,
        setIsRowHighlighted,
        updateRowHover
    };
};
