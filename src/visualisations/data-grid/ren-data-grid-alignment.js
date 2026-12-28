/**
 * The alignment of a data grid's cells and column headings, and the padding on the side they are
 * aligned to, which is added to any they already have.  Centred ones have none added.
 * The headings' are the headingAlignment and headingPadding of the grid state's columns, which can
 * also say whether they are bold, and their text and background colours.  The cells' are the
 * cellAlignment and cellPadding of the columns of each level of the data grouping settings: the
 * data rows, and each grouping.  They are applied by style rules alone, so a change to them renders
 * no cells again.
 */
Ren.DataGridAlignment = (() => {

    const ALIGNMENTS = ["left", "centre", "right"];

    const maxPadding = 100;

    const DATA_ROWS_LEVEL = "dataRows";

    // The grid state column property each part of a heading's style is saved as.
    const HEADING_PROPERTY_NAMES = {
        alignment: "headingAlignment",
        padding: "headingPadding",
        isBold: "headingBold",
        colour: "headingColour",
        background: "headingBackground"
    };

    // The class of a group row's cells, saying which level they are at.
    const getLevelClassName = (groupingIndex) => `ren-data-grid__cell--level-${groupingIndex}`;

    /**
     * Gets one of ALIGNMENTS, or null for anything else.
     */
    const parseAlignment = (value) => {

        if (value === "center") return "centre";

        return ALIGNMENTS.includes(value) ? value : null;
    };

    /**
     * Gets a padding in whole pixels from 0 to the most allowed, or 0 for anything else.
     */
    const parsePadding = (value) => {

        const padding = Math.round(parseFloat(value));

        return padding > 0 ? Math.min(padding, maxPadding) : 0;
    };

    /**
     * Gets the alignment of values of a format where none has been set.
     */
    const getFormatAlignment = (visualisation, format) => {

        if (!Ren.SpreadsheetColumnFormatEnum.IsArithmetic(format)) return "left";

        const numberAlignment =
            Ren.Theme.getValue("data-grid-number-align", "right", visualisation.element);

        return numberAlignment === "left" ? "left" : "right";
    };

    /**
     * Gets a string naming a level, for finding it again once the groupings have been recreated.
     * A null grouping is the data rows.
     */
    const getLevelKey = (grouping) =>
        grouping ? "grouping " + grouping.groupByColumnIndexes.join(",") : DATA_ROWS_LEVEL;

    /**
     * Gets the keys of all the levels: the data rows and each grouping.
     */
    const getLevelKeys = (dataGroupingSettings) =>
        [DATA_ROWS_LEVEL].concat(dataGroupingSettings.groupings.entries.map(getLevelKey));

    /**
     * Gets the object holding a level's column settings, or null if the level has gone.
     */
    const getLevel = (dataGroupingSettings, levelKey) => {

        if (levelKey === DATA_ROWS_LEVEL) return dataGroupingSettings.dataRows;

        return dataGroupingSettings.groupings.entries
            .find(grouping => getLevelKey(grouping) === levelKey) ?? null;
    };

    /**
     * Gets the { alignment, padding } a level's cells have in a column.
     */
    const getCellAlignment = (
        tabularData, visualisation, dataGroupingSettings, levelKey, columnIndex
    ) => {

        const { ColumnIdOrHeading, ColumnFormat } = tabularData.ColumnModels[columnIndex];
        const level = getLevel(dataGroupingSettings, levelKey);
        const column = level?.columns?.[ColumnIdOrHeading];

        // A calc function doesn't change how the data rows are aligned.
        const format = levelKey === DATA_ROWS_LEVEL
            ? ColumnFormat
            : column?.valueFormat ?? ColumnFormat;

        return {
            alignment: parseAlignment(column?.cellAlignment) ??
                getFormatAlignment(visualisation, format),
            padding: parsePadding(column?.cellPadding)
        };
    };

    /**
     * Sets the alignment and padding of the cells of levels and columns.  Either is left as it is
     * where undefined, and goes back to the default where null.
     *
     * @param {Array} targets - An array of { levelKey, columnIndex }.
     */
    const setCellAlignment = (
        tabularData, dataGroupingSettings, targets, { alignment, padding }
    ) => {

        for (let i = 0; i < targets.length; i++) {

            const level = getLevel(dataGroupingSettings, targets[i].levelKey);

            if (!level) continue;

            const columnIdOrHeading =
                tabularData.columnResolver.getColumnIdOrHeading(targets[i].columnIndex);

            level.columns ??= {};

            const column = level.columns[columnIdOrHeading] ??= {};

            setOrDelete(column, "cellAlignment", alignment);
            setOrDelete(column, "cellPadding", padding);

            if (Ren.ObjectUtils.isEmptyObject(column)) delete level.columns[columnIdOrHeading];
        }

        dataGroupingSettings.fireStylesChangedEvent();
    };

    /**
     * Sets a property unless the value is undefined, or deletes it if the value is null or 0.
     */
    const setOrDelete = (settings, propertyName, value) => {

        if (value === undefined) return;

        if (value) {
            settings[propertyName] = value;
        }
        else {

            delete settings[propertyName];
        }
    };

    /**
     * Gets the parts of a heading's style that a grid state column, or a saved one, has set, named
     * as in HEADING_PROPERTY_NAMES.
     */
    const readHeadingStyle = (column) => {

        const headingStyle = {};

        for (const name in HEADING_PROPERTY_NAMES) {

            const value = column[HEADING_PROPERTY_NAMES[name]];

            if (value !== undefined && value !== null) headingStyle[name] = value;
        }

        return headingStyle;
    };

    /**
     * Sets parts of a heading's style on a grid state column, or a saved one.  Each is left as it
     * is where undefined, and goes back to the default where null, empty or 0.
     */
    const writeHeadingStyle = (column, headingStyle) => {

        for (const name in HEADING_PROPERTY_NAMES) {

            const value = headingStyle[name];

            if (value === undefined) continue;

            // False is worth saving, as headings can be bold by default.
            if (value || value === false) {
                column[HEADING_PROPERTY_NAMES[name]] = value;
            }
            else {

                delete column[HEADING_PROPERTY_NAMES[name]];
            }
        }
    };

    const parseColour = (colour) =>
        typeof colour === "string" && Ren.Colours.toRgb(colour) ? colour : null;

    /**
     * Gets a value indicating whether a heading is bold where that hasn't been set.
     */
    const isHeadingBoldByDefault = (visualisation, dataGroupingSettings, columnIndex) => {

        const isSimple = Ren.DataGridSimpleHeadings.isEnabled(visualisation);

        if (isSimple &&
            Ren.DataGridSimpleHeadings.getSort(dataGroupingSettings)?.columnIndex === columnIndex) {

            return true;
        }

        const setWeight = Ren.DataGridFonts.getShownWeight(visualisation, "heading");

        if (setWeight) return setWeight >= 600;

        const weight = Ren.Theme.getValue(
            "data-grid-heading-row-font-weight",
            isSimple ? "normal" : "bold",
            visualisation.element
        );

        return weight === "bold" || weight === "bolder" || parseInt(weight, 10) >= 600;
    };

    /**
     * Gets the { alignment, padding, isBold, colour, background } a column's heading has.  The
     * colours are null where they haven't been set.
     */
    const getHeadingStyle = (
        tabularData, visualisation, dataGroupingSettings, gridState, columnIndex
    ) => {

        const { alignment, padding, isBold, colour, background } =
            readHeadingStyle(gridState.columns[columnIndex]);

        return {
            alignment: parseAlignment(alignment) ?? getFormatAlignment(
                visualisation,
                tabularData.ColumnModels[columnIndex].ColumnFormat
            ),
            padding: parsePadding(padding),
            isBold: isBold ??
                isHeadingBoldByDefault(visualisation, dataGroupingSettings, columnIndex),
            colour: parseColour(colour),
            background: parseColour(background)
        };
    };

    const getAlignmentStyles = ({ alignment, padding }) => {

        const styles = `text-align: ${alignment === "centre" ? "center" : alignment};`;

        // Added to the cell's own padding, by the rules that set that.
        return padding && alignment !== "centre"
            ? styles + ` --ren-cell-added-padding-${alignment}: ${padding}px;`
            : styles;
    };

    /**
     * Gets the style rules of a level's cells, given their selector without its column.
     */
    const getLevelStyles = (
        tabularData, visualisation, dataGroupingSettings, levelKey, levelSelector
    ) => {

        const styles = [];
        const columns = getLevel(dataGroupingSettings, levelKey)?.columns;

        for (const columnIdOrHeading in columns) {

            const { cellAlignment, cellPadding } = columns[columnIdOrHeading];

            if (!cellAlignment && !cellPadding) continue;

            const columnIndex = tabularData.columnResolver.getColumnIndex(columnIdOrHeading);

            if (columnIndex === null || columnIndex < 0) continue;

            const alignment = getCellAlignment(
                tabularData,
                visualisation,
                dataGroupingSettings,
                levelKey,
                columnIndex
            );

            const selector = `${levelSelector}.ren-c-${columnIndex}`;

            styles.push(`${selector} { ${getAlignmentStyles(alignment)} }`);

            // Keeps an aggregation symbol or label clear of the value.
            styles.push(
                `${selector}[data-agg]::after ` + (alignment.alignment === "right"
                    ? "{ right: auto; left: 0.25rem; }"
                    : "{ right: 0.25rem; left: auto; }")
            );
        }

        return styles;
    };

    /**
     * Gets the background a heading has where none has been set, as a CSS colour.
     */
    const getDefaultHeadingBackground = (visualisation, gridState) => {

        const { cssValue } = Ren.Theme;
        const gridBackground = cssValue("data-grid-background", "white");
        const isSimple = Ren.DataGridSimpleHeadings.isEnabled(visualisation);

        if (!isSimple && gridState.showRowAndColumnHeadings) return gridBackground;

        return cssValue("data-grid-heading-row-background", isSimple ? gridBackground : "#EEEEEE");
    };

    /**
     * Gets the style rules for what has been set of a column heading's style.
     */
    const getHeadingStyles = (
        tabularData, visualisation, dataGroupingSettings, gridState, columnIndex
    ) => {

        const setStyle = readHeadingStyle(gridState.columns[columnIndex]);

        if (Ren.ObjectUtils.isEmptyObject(setStyle)) return [];

        const headingStyle = getHeadingStyle(
            tabularData,
            visualisation,
            dataGroupingSettings,
            gridState,
            columnIndex
        );

        const { isBold, colour, background } = headingStyle;
        const declarations = [];

        if (setStyle.alignment || setStyle.padding) {
            declarations.push(getAlignmentStyles(headingStyle));
        }

        if (setStyle.isBold !== undefined) {
            declarations.push(`font-weight: ${isBold ? "bold" : "normal"};`);
        }

        // The colours outrank the selection's, so that they can be seen as they are changed, which
        // is usually with the column selected.
        if (colour) declarations.push(`color: ${colour}!important;`);

        if (background) {

            // Kept opaque, as the rows scroll beneath the headings.
            const opaqueBackground = Ren.Colours.flattenOver(
                background,
                getDefaultHeadingBackground(visualisation, gridState)
            );

            declarations.push(`background-color: ${opaqueBackground}!important;`);
        }

        return [
            `.ren-data-grid__cell.ren-h.ren-h.ren-h.ren-c-${columnIndex} ` +
            `{ ${declarations.join(" ")} }`
        ];
    };

    /**
     * Gets the style rules for all the alignments and paddings that have been set.  Their selectors
     * outrank the other rules that align cells.
     */
    const getStyles = (tabularData, visualisation, dataGroupingSettings, gridState) => {

        const styles = getLevelStyles(
            tabularData,
            visualisation,
            dataGroupingSettings,
            DATA_ROWS_LEVEL,
            ".ren-data-grid__cell:not(.ren-h):not(.ren-data-grid__cell--group)"
        );

        const { entries } = dataGroupingSettings.groupings;

        for (let i = 0; i < entries.length; i++) {

            const levelClassName = getLevelClassName(i);

            Ren.ArrayUtils.pushAll(styles, getLevelStyles(
                tabularData,
                visualisation,
                dataGroupingSettings,
                getLevelKey(entries[i]),
                `.ren-data-grid__cell.ren-data-grid__cell--group.${levelClassName}.${levelClassName}`
            ));
        }

        for (let columnIndex = 0; columnIndex < gridState.columns.length; columnIndex++) {

            Ren.ArrayUtils.pushAll(styles, getHeadingStyles(
                tabularData,
                visualisation,
                dataGroupingSettings,
                gridState,
                columnIndex
            ));
        }

        return styles;
    };

    return {
        maxPadding,
        DATA_ROWS_LEVEL,
        getLevelClassName,
        getLevelKey,
        getLevelKeys,
        getCellAlignment,
        setCellAlignment,
        readHeadingStyle,
        writeHeadingStyle,
        getHeadingStyle,
        getStyles
    };
})();
