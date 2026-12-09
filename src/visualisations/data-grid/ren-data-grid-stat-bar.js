/**
 * Adds a StatBar visualisation to a datagrid and positions it at the bottom right of the datagrid,
 * or where the reader has moved it to.
 */
Ren.DataGrid_StatBar = (dataGrid, gridStateGroup, gridSetElement, gridSetVisualisation) => {

    let statBarVisualisation;

    const onCreated = visualisation => {

        statBarVisualisation = visualisation;

        gridSetVisualisation.statBarVisualisationGuid = visualisation.visualisationGuid;

        Ren.StatBarStyleUpdater(visualisation);
    };

    const getPlacement = context => {

        // Where the reader has moved it, if they have (see Ren.StatBarMover).
        const position = Ren.StatBarPosition.get(gridSetVisualisation);

        Ren.StatBarPosition.apply(statBarVisualisation.element, position);

        if (position) return { left: position.left, top: position.top };

        const barGap = Ren.DataGridPaging.barGap;

        // The paging bar sits at the bottom left, so a stat bar that would overlap it goes beneath.
        const wrapsBeneathPagingBar = Ren.DataGridPaging.statBarWrapsBeneathPagingBar(
            dataGrid,
            gridSetVisualisation,
            context.isInPopup
        );

        if (context.onEditorPage) {

            return {
                right: 8,
                bottom: wrapsBeneathPagingBar ? -(22 + context.height + barGap) : -22
            };
        }

        let topPos = context.topPos;

        if (wrapsBeneathPagingBar) topPos += context.height + barGap;

        // If stat bar would overflow popup, position it 22px above its bottom.
        if (context.popupHeight && (topPos + context.height > context.popupHeight)) {
            topPos = context.popupHeight - context.height - 22;
        }

        // The bar is as wide as its values, at the right edge of the space it is placed in, so the
        // space spans the grid: the bar ends at the grid's right edge, or where it is wider than
        // the grid, starts at its left edge (see ren-stat-bar.scss).
        return {
            left: 0,
            top: topPos,
            width: Ren.DataGridPaging.getStatBarRightPos(dataGrid, context.isInPopup)
        };
    };

    return Ren.DataGrid_Bar(dataGrid, gridStateGroup, gridSetElement, gridSetVisualisation, {
        visualisationTypeName: "StatBar",
        width: Ren.DataGridPaging.statBarWidth,
        onCreated,
        getPlacement
    });
};
