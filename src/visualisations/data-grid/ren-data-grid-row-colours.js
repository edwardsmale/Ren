/**
 * A grid set's gridlines, from its showGridlines and gridlineColour settings, and the backgrounds
 * its rows alternate between, from its alternateRowBackgrounds setting, { first, second }, of which
 * either can be left out.  Its clickedRowBackground setting highlights the row last clicked (see
 * Ren.DataGridClickedRow).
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
     * Gets a value indicating whether a grid set's gridlines are shown, as they are unless turned
     * off.
     */
    const areGridlinesShown = (visualisation) => visualisation.showGridlines !== false;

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
     * Gets the style rules for the gridlines.  They keep their width when hidden, so that nothing
     * moves.  :where() leaves them outranked by the edge, heading, totals row and selection rules.
     */
    const getGridlineStyles = (visualisation) => {

        const colour = areGridlinesShown(visualisation)
            ? getGridlineColour(visualisation)
            : "transparent";

        if (!colour) return [];

        return [
            ":where(.ren-data-grid__cell, .ren-data-grid__group-ctrls) " +
            `{ border-color: ${colour}; }`
        ];
    };

    /**
     * Gets the style rule for the background a row has where no other rule gives it one, from its
     * index including headings.  It only sets what ren.css makes that background from.
     */
    const getBaseBackgroundStyle = (r, background) =>
        `:where(.ren-data-grid__cell, .ren-data-grid__group-ctrls).ren-r-${r}` +
        `{--ren-row-background:${background}}`;

    return {
        areGridlinesShown,
        getGridlineColour,
        getAlternateBackgrounds,
        setSettings,
        setAlternateBackgrounds,
        getGridlineStyles,
        getBaseBackgroundStyle,
        getClickedRowBackground
    };
})();
