/**
 * Function for getting the menu items for setting the totals row position.
 */
Ren.ContextMenuItems_TotalsRow = (dataGroupingSettings) => {

    const getMenuItems = () => {

        const setTotalsRowPosition = (position) => {

            if (position === dataGroupingSettings.totalsRow.position) return;

            dataGroupingSettings.sortFilterGroup.setTotalsRowPosition(position);
        };

        const getPositionMenuItem = (text, position) => ({
            text,
            ticked: () => dataGroupingSettings.totalsRow.position === position,
            action: () => setTotalsRowPosition(position)
        });

        const { Top, TopFixed, Bottom, BottomFixed, None } = Ren.DataGridTotalsRowPositionEnum;

        return [
            getPositionMenuItem("Top", Top),
            getPositionMenuItem("Top - Fixed", TopFixed),
            getPositionMenuItem("Bottom", Bottom),
            getPositionMenuItem("Bottom - Fixed", BottomFixed),
            Ren.MENU_OPTION_GROUP_SEPARATOR,
            getPositionMenuItem("None", None)
        ];
    };

    return {
        getMenuItems
    };
};
