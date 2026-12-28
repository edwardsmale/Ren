/**
 * A grid set's gridlines, from its showVerticalGridlines, showHorizontalGridlines,
 * showHeadingGridline and gridlineColour settings, and the backgrounds its rows alternate between,
 * from its alternateRowBackgrounds setting, { first, second }, of which either can be left out. Its
 * clickedRowBackground setting highlights the row last clicked (see Ren.DataGridClickedRow), and
 * hoveredRowBackground is for the row under the mouse.
 *
 * Only the rows of the second-to-outermost grouping alternate, or the data rows where there are no
 * groupings.  Any rows inside them are left as they are.
 *
 * All are applied by style rules which all others that set a colour outrank, such as those of the
 * selection, the hovered row, null cells and style functions.
 */
Ren.DataGridRowColours = (() => {

    const parseColour = (colour) =>
        typeof colour === "string" && Ren.Colours.toRgb(colour) ? colour : null;

    /**
     * Gets a value indicating whether the lines between a grid set's columns are shown, as they are
     * unless turned off.  Older settings have showGridlines, for these and those between rows.
     */
    const areVerticalGridlinesShown = (visualisation) =>
        (visualisation.showVerticalGridlines ?? visualisation.showGridlines) !== false;

    /**
     * Gets a value indicating whether the lines between a grid set's rows are shown.
     */
    const areHorizontalGridlinesShown = (visualisation) =>
        (visualisation.showHorizontalGridlines ?? visualisation.showGridlines) !== false;

    /**
     * Gets a value indicating whether there is a line under a grid set's column headings.  Unless
     * set, simple column headings have one, and others do where there are lines between rows.
     */
    const isHeadingGridlineShown = (visualisation) =>
        visualisation.showHeadingGridline ?? (
            areHorizontalGridlinesShown(visualisation) ||
            Ren.DataGridSimpleHeadings.isEnabled(visualisation)
        );

    /**
     * Gets the colour set for a grid set's gridlines, or null where they have the theme's.
     */
    const getGridlineColour = (visualisation) => parseColour(visualisation.gridlineColour);

    /**
     * Gets the background set for the row last clicked, or null where it isn't highlighted.
     */
    const getClickedRowBackground = (visualisation) =>
        parseColour(visualisation.clickedRowBackground);

    /**
     * Gets the backgrounds a grid set's rows alternate between, as { first, second }, each null
     * where it isn't set.  An attribute arrives as a string, such as "white, #F4F4F4" or
     * "none, #F4F4F4".
     */
    const getAlternateBackgrounds = (visualisation) => {

        let backgrounds = visualisation.alternateRowBackgrounds;

        if (typeof backgrounds === "string") {

            // Commas within brackets are part of a colour, such as rgb(244, 244, 244).
            const [first, second] = backgrounds.split(/,(?![^(]*\))/);

            backgrounds = { first: first?.trim(), second: second?.trim() };
        }

        return {
            first: parseColour(backgrounds?.first),
            second: parseColour(backgrounds?.second)
        };
    };

    /**
     * Changes some of a grid set's settings, of which null goes back to the default.
     */
    const setSettings = (visualisation, settings) => {

        Object.assign(visualisation, settings);

        Ren.VisualisationSettingsSynchroniser.commitChange(visualisation);
    };

    /**
     * Sets either or both of the backgrounds a grid set's rows alternate between.
     */
    const setAlternateBackgrounds = (visualisation, backgrounds) => {

        const newBackgrounds = { ...getAlternateBackgrounds(visualisation), ...backgrounds };
        const { first, second } = newBackgrounds;

        setSettings(visualisation, {
            alternateRowBackgrounds: first || second ? newBackgrounds : null
        });
    };

    /**
     * Gets the style rules for the gridlines.  Those between rows keep their width when hidden, so
     * that the rows don't move, but those between columns would leave gaps in them. :where() leaves
     * them outranked by the edge, heading, totals row and selection rules.
     */
    const getGridlineStyles = (visualisation) => {

        const colour = getGridlineColour(visualisation);
        const vertical = areVerticalGridlinesShown(visualisation) ? colour : "transparent";
        const horizontal = areHorizontalGridlinesShown(visualisation) ? colour : "transparent";
        const declarations = [];

        if (vertical) declarations.push(`border-inline-color: ${vertical};`);

        if (!areVerticalGridlinesShown(visualisation)) {
            declarations.push("border-inline-style: none;");
        }

        if (horizontal) declarations.push(`border-block-color: ${horizontal};`);

        if (!declarations.length) return [];

        return [
            ":where(.ren-data-grid__cell, .ren-data-grid__group-ctrls) " +
            `{ ${declarations.join(" ")} }`
        ];
    };

    const getRowSelector = (r) =>
        `.ren-data-grid__cell.ren-r-${r}, .ren-data-grid__group-ctrls.ren-r-${r}`;

    /**
     * Gets the style rules for the line under the column headings, given the index of the last
     * heading row.
     */
    const getHeadingGridlineStyles = (visualisation, r) => {

        const { showHeadingGridline } = visualisation;
        const isSet = showHeadingGridline === true || showHeadingGridline === false;

        // It is the same as the lines between rows, or there isn't one.
        if (!isSet && isHeadingGridlineShown(visualisation) ===
            areHorizontalGridlinesShown(visualisation)) {

            return [];
        }

        const defaultColour = Ren.Theme.cssValue(
            "data-grid-heading-row-border-colour",
            Ren.DataGridSimpleHeadings.isEnabled(visualisation) ? "#E3E6EE" : "#CCCCCC"
        );

        const colour = isHeadingGridlineShown(visualisation)
            ? getGridlineColour(visualisation) || defaultColour
            : "transparent";

        const line = `border-bottom: solid 1px ${colour};`;

        // The row below overlaps the line, and would hide it, or show its own.  The headings'
        // section also cuts the line off, without the padding.  There is no heading beside the
        // groups' controls, so the section there has the line.
        return [
            `${getRowSelector(r)} { z-index: 1; ${line} }`,
            ".ren-data-grid__frozen-top-section-viewport " +
            "{ box-sizing: content-box; padding-bottom: 1px; }",
            `.ren-data-grid__frozen-top-left-section { box-sizing: content-box; ${line} }`
        ];
    };

    /**
     * Gets the style rules that hide the grid's bottom edge, given the index of its last row, where
     * the lines between rows are hidden.
     */
    const getBottomEdgeStyles = (visualisation, r) => areHorizontalGridlinesShown(visualisation)
        ? []
        : [`${getRowSelector(r)} { border-bottom-color: transparent; }`];

    /**
     * Gets the style rules that hide the grid's right edge, given the index of its last column,
     * where the lines between columns are hidden.
     */
    const getRightEdgeStyles = (visualisation, c) => areVerticalGridlinesShown(visualisation)
        ? []
        : [`.ren-data-grid__cell.ren-c-${c} { border-right: none; }`];

    /**
     * Gets the background set for the row under the mouse, or null where it has the theme's.
     */
    const getHoveredRowBackground = (visualisation) =>
        parseColour(visualisation.hoveredRowBackground);

    /**
     * Gets the style rule for the background a row has where no other rule gives it one, from its
     * index including headings.  It only sets what ren.css makes that background from.
     */
    const getBaseBackgroundStyle = (r, background) =>
        `:where(.ren-data-grid__cell, .ren-data-grid__group-ctrls).ren-r-${r}` +
        `{--ren-row-background:${background}}`;

    return {
        areVerticalGridlinesShown,
        areHorizontalGridlinesShown,
        isHeadingGridlineShown,
        getGridlineColour,
        getAlternateBackgrounds,
        setSettings,
        setAlternateBackgrounds,
        getGridlineStyles,
        getHeadingGridlineStyles,
        getBottomEdgeStyles,
        getRightEdgeStyles,
        getBaseBackgroundStyle,
        getClickedRowBackground,
        getHoveredRowBackground
    };
})();
