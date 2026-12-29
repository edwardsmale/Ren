/**
 * Renders a data grid's row and column headings (the numbers and letters), other than the row
 * headings of the data and group rows, and its heading rows, whose text it keeps up to date.
 */
Ren.DataGridHeadingsRenderer = (parts) => {

    const {
        tabularData,
        visualisation,
        dataGroupingSettings,
        dataGridSections,
        gridState,
        dataGridCellSelection,
        freezePanesCoords,
        contextMenuItems
    } = parts;

    const getColumnClassName = (c) => `ren-data-grid__column-heading ren-c-${c}`;
    const getHeaderCellClassName = (c, r) => `ren-data-grid__cell ren-h ren-c-${c} ren-r-${r}`;

    /**
     * Renders the row headings for the heading row(s).
     */
    const renderRowHeadingsForHeadingRows = () => {

        const fragment = document.createDocumentFragment();

        const rowHeading0 = document.createElement("div");
        rowHeading0.className = "ren-data-grid__row-heading ren-r-0";
        fragment.appendChild(rowHeading0);

        if (tabularData.HasSubheadings) {

            const rowHeading1 = document.createElement("div");
            rowHeading1.className = "ren-data-grid__row-heading ren-r-1";
            fragment.appendChild(rowHeading1);
        }

        dataGridSections.frozenTopLeftSection.appendChild(fragment);
    };

    const renderColumnHeadings = () => {

        const groupCtrlsFragment = document.createDocumentFragment();
        const topLeftFragment = document.createDocumentFragment();
        const topFragment = document.createDocumentFragment();

        const groupCtrlsHeading = document.createElement("div");
        groupCtrlsHeading.className = "ren-data-grid__group-ctrls-heading";
        groupCtrlsFragment.appendChild(groupCtrlsHeading);

        for (let columnIndex = 0; columnIndex < tabularData.ColumnCount; columnIndex++) {

            const columnHeading = document.createElement("div");
            columnHeading.className = getColumnClassName(columnIndex);
            columnHeading.title = getColumnHeadingTooltip(columnIndex);

            // Column headings are always frozen vertically.

            if (columnIndex < freezePanesCoords.x) {

                topLeftFragment.appendChild(columnHeading);
            }
            else {

                topFragment.appendChild(columnHeading);
            }

            contextMenuItems.addColumnMenuItems(columnIndex, columnHeading);
        }

        dataGridSections.frozenTopLeftSection.appendChild(groupCtrlsFragment);
        dataGridSections.frozenTopLeftSection.appendChild(topLeftFragment);
        dataGridSections.frozenTopSection.appendChild(topFragment);
    };

    const headerCellDownArrowRenderer = Ren.DataGridCellRenderer_HeaderCellDownArrowRenderer(
        tabularData,
        visualisation,
        dataGroupingSettings,
        gridState,
        dataGridCellSelection,
        contextMenuItems
    );

    /**
     * Applies the display transforms used for header cell text: __Zero yields an empty header, and
     * __ is replaced with a right arrow (for auto-added columns).
     */
    const applyHeaderValueTransforms = (cellValue) => {

        if (cellValue === "__Zero") cellValue = "";

        return cellValue?.replace("__", " ► ");
    };

    /**
     * Gets the text to display for a column's main heading, honouring any heading override.  An
     * empty-string override is a heading deliberately blanked (e.g. a tick column's), so is
     * honoured.
     */
    const getColumnHeadingText = (columnIndex) => {

        const override = gridState.getDisplayHeadingOverride(columnIndex);
        return override ?? tabularData.ColumnModels[columnIndex].Heading;
    };

    /**
     * Gets the tooltip text for a column's heading cell, which is blank other than the tooltip.
     */
    const getColumnHeadingTooltip = (columnIndex) => {

        return applyHeaderValueTransforms(getColumnHeadingText(columnIndex)) || "";
    };

    /**
     * Adds a header cell to the datagrid.
     */
    const addHeaderCell = (columnIndex, rowIndex, cellValue) => {

        cellValue = applyHeaderValueTransforms(cellValue);

        const wrappedCellValue = Ren.HtmlUtils.create("div")
            ._addClass("ren-data-grid__header-cell-value")
            ._html(cellValue);

        const section = columnIndex < freezePanesCoords.x ?
            dataGridSections.frozenTopLeftSection :
            dataGridSections.frozenTopSection;

        const downArrowButton =
            headerCellDownArrowRenderer.createHeaderCellDownArrowButton(columnIndex);

        const cell = Ren.HtmlUtils.create("div")
            ._addClass(getHeaderCellClassName(columnIndex, rowIndex))
            ._append(wrappedCellValue)
            ._append(downArrowButton);

        Ren.ContextMenuRegistry.useButtonMenuForRightClick(
            cell,
            downArrowButton.querySelector(".ren-data-grid__header-cell-down-arrow-button"),
            () => Ren.DataGridSimpleHeadings.isEnabled(visualisation)
        );

        section.appendChild(cell);

        return cell;
    };

    /**
     * Renders the heading row, and the subheading row where there is one.
     */
    const renderHeadingRows = () => {

        for (let columnIndex = 0; columnIndex < tabularData.ColumnModels.length; columnIndex++) {

            const headingCell = addHeaderCell(columnIndex, 0, getColumnHeadingText(columnIndex));

            contextMenuItems.addColumnMenuItems(columnIndex, headingCell);
        }

        if (tabularData.HasSubheadings) {

            for (let columnIndex = 0; columnIndex < tabularData.ColumnModels.length; columnIndex++) {

                const columnModel = tabularData.ColumnModels[columnIndex];
                const subheadingCell = addHeaderCell(columnIndex, 1, columnModel.Subheading);

                contextMenuItems.addColumnMenuItems(columnIndex, subheadingCell);
            }
        }
    };

    /**
     * Updates the rendered text of a column's main heading to match the current grid state.
     */
    const updateColumnHeading = (columnIndex) => {

        const columnHeading = dataGridSections.dataGrid.querySelector(
            `.ren-data-grid__column-heading.ren-c-${columnIndex}`
        );

        if (columnHeading) {
            columnHeading.title = getColumnHeadingTooltip(columnIndex);
        }

        const headerCell = dataGridSections.dataGrid.querySelector(
            `.ren-data-grid__cell.ren-h.ren-c-${columnIndex}.ren-r-0`
        );

        if (!headerCell) return;

        const valueElement = headerCell.querySelector(".ren-data-grid__header-cell-value");

        if (!valueElement) return;

        const headingText = applyHeaderValueTransforms(getColumnHeadingText(columnIndex)) || "";

        // Skip if unchanged to avoid needless reflow when this fires on unrelated grid state
        // changes such as column resizes.
        if (valueElement.innerHTML === headingText) return;

        Ren.HtmlUtils.setHTML(valueElement, headingText);
    };

    // Deferred so that, where the change came from another grid in the same group, the
    // GridStateApplyer has synced the columns array into this grid's state first.
    Ren.Messages.Events.gridStateChanged.handle((changedGridState) => {

        if (visualisation.isDestroyed) return false;
        if (!changedGridState || changedGridState.gridStateGroup !== gridState.gridStateGroup) return;

        Ren.FnUtils.defer(() => {

            for (let columnIndex = 0; columnIndex < tabularData.ColumnCount; columnIndex++) {

                updateColumnHeading(columnIndex);
            }
        });
    });

    return {
        renderColumnHeadings,
        renderHeadingRows,
        renderRowHeadingsForHeadingRows
    };
};
