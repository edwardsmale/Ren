/**
 * Brings a data grid up to date when the rows of its data source are changed (see
 * Ren.DataSourceRowUpdates), redrawing as little as it can and leaving the rest as the user has it:
 * the scroll position, selection, keyboard focus and expanded groups.
 */
Ren.DataGridDataChanges = (parts) => {

    const {
        tabularData,
        visualisation,
        dataGridGuid,
        dataGroupingSettings,
        dataGridRenderer,
        dataGridCellSelection,
        clickedRow,
        dataGridScrollPos,
        getRowLayout,
        updateDimensions,
        updateDataGridStyles,
        scrollDataGridTo
    } = parts;

    // How many rows from the top of the view are tried for one that can be kept in place before
    // settling for one whose own values have changed.
    const MAX_UNCHANGED_ROWS_TRIED = 50;

    /**
     * Gets a value indicating whether the groupings, which hold the totals too, have to be made
     * again for a change.
     */
    const needsRegrouping = (change) => {

        if (change.kind === "rows" || change.isRecompressed) return true;

        // Which rows are filtered out decides what is totalled.
        if (dataGroupingSettings.hasFilter() || dataGroupingSettings.outerFilterSet) return true;

        const hasCalcFunctions = (columnFormats) => columnFormats.columnCalcFunctions.some(Boolean);

        // A calc function can read any of a row's values.
        if (hasCalcFunctions(dataGroupingSettings.getDataRowsColumnFormats())) return true;

        const columnIndexes = Array.from(change.columnIndexes);

        return dataGroupingSettings.groupings.entries.some(grouping =>
            grouping.groupByCalcFunctions?.some(Boolean) ||
            hasCalcFunctions(dataGroupingSettings.getColumnValueFormats(grouping.columns)) ||
            Object.values(grouping.columns ?? {}).some(c => c?.aggregateWithRespectToColumn) ||
            columnIndexes.some(columnIndex =>
                grouping.groupByColumnIndexes?.includes(columnIndex) ||
                grouping.getColumnAggregationType(columnIndex) !== null
            )
        );
    };

    const isDataRowsSortedBy = (columnIndexes) => {

        const sortOrder = dataGroupingSettings.dataRows.sortOrder;

        return [sortOrder].concat(sortOrder.thenBy ?? [])
            .some(level => level && columnIndexes.has(level.columnIndex));
    };

    /**
     * Gets a value indicating whether a change can move, show or hide any row.
     */
    const needsLayingOut = (change, isRegrouped) =>
        change.kind === "rows" ||
        dataGroupingSettings.hasFilter() ||
        isDataRowsSortedBy(change.columnIndexes) ||
        (isRegrouped && dataGroupingSettings.groupings.numGroupings() > 0);

    /**
     * Gets a function giving a row's new index including headings from its old one, or -1 where the
     * row is gone.  A group is the same one where it is of the same values at the same level.
     *
     * @param {Object[]} oldGroupings - The groupings from before the change, or null where they
     *     haven't been made again.
     */
    const createRowMapper = (change, oldGroupings) => {

        const headingCount = tabularData.HeadingCount;
        const rowIndexMap = change.rowIndexMap;
        const oldDataRowCount = rowIndexMap ? rowIndexMap.length : tabularData.DataRowCount;
        const newGroupings = dataGroupingSettings.groupings.entries;
        const newRowIndexesByGroupKey = [];

        const getGroupKey = (grouping, group) =>
            Ren.DataGrid_ExpandCollapse.getGroupKey(tabularData, grouping, group);

        const getNewGroupRowIndex = (rowIndex) => {

            for (let i = 0; i < oldGroupings.length; i++) {

                const group = oldGroupings[i].getGroupWithRowIndex(rowIndex);

                if (!group) continue;
                if (!newGroupings[i]) return -1;

                if (!newRowIndexesByGroupKey[i]) {

                    const rowIndexesByKey = new Map();

                    newGroupings[i].groups().forEach(newGroup => {

                        rowIndexesByKey.set(
                            getGroupKey(newGroupings[i], newGroup),
                            newGroup.groupRowIndex
                        );
                    });

                    newRowIndexesByGroupKey[i] = rowIndexesByKey;
                }

                return newRowIndexesByGroupKey[i].get(getGroupKey(oldGroupings[i], group)) ?? -1;
            }

            return -1;
        };

        return (r) => {

            const rowIndex = r - headingCount;

            if (rowIndex < 0) return r;

            let newRowIndex = rowIndex;

            if (rowIndex < oldDataRowCount) {

                if (rowIndexMap) newRowIndex = rowIndexMap[rowIndex];
            }
            else if (oldGroupings) {

                // The old groups' values can't be read once the dictionary has been rebuilt.
                newRowIndex = change.isRecompressed ? -1 : getNewGroupRowIndex(rowIndex);
            }

            return newRowIndex === -1 ? -1 : newRowIndex + headingCount;
        };
    };

    /**
     * Notes where the rows are before a change, for them to be found again after it.
     */
    const captureLayout = () => {

        const rowLayout = getRowLayout();

        return {
            rowYs: dataGroupingSettings.rowYs.slice(),
            rowYIndexes: dataGroupingSettings.rowYIndexes.slice(),
            totalsRowY: dataGroupingSettings.totalsRowY(),
            topRowY: Math.floor(
                rowLayout.getRowYAt(dataGridScrollPos.y + rowLayout.headingRowsHeight)
            ),
            getRowTop: rowLayout.getRowTop
        };
    };

    /**
     * Gets a value indicating whether every row shown is still the one that was in its place.
     * Two rows can have swapped without rowYs changing, as it is by row index.
     */
    const isSameLayout = (rowYs, getNewR) => {

        const newRowYs = dataGroupingSettings.rowYs;

        if (newRowYs.length !== rowYs.length) return false;

        for (let i = 0; i < rowYs.length; i++) {

            if (newRowYs[i] !== rowYs[i]) return false;
            if (rowYs[i] !== -1 && getNewR(i) !== i) return false;
        }

        return true;
    };

    /**
     * Gets how far down the grid is to be scrolled for the first row in view to stay where it is,
     * or the next one down that is still there.  A grid at its top stays there.
     */
    const getScrollY = (change, layout, getNewY) => {

        if (change.kind !== "rows" || dataGridScrollPos.y <= 0) return dataGridScrollPos.y;

        const { rowYIndexes, totalsRowY, topRowY, getRowTop } = layout;

        const isRowChanged = (y) =>
            change.rowIndexes.has(rowYIndexes[y] - tabularData.HeadingCount);

        const findRow = (toY, canBeChanged) => {

            for (let y = topRowY; y < toY; y++) {

                if (y === totalsRowY || rowYIndexes[y] === undefined) continue;
                if (!canBeChanged && isRowChanged(y)) continue;
                if (getNewY(y) !== -1) return y;
            }

            return -1;
        };

        // A row whose sorted value has changed may have gone far away.
        let y = findRow(Math.min(topRowY + MAX_UNCHANGED_ROWS_TRIED, rowYIndexes.length), false);

        if (y === -1) y = findRow(rowYIndexes.length, true);
        if (y === -1) return dataGridScrollPos.y;

        return Math.max(
            0,
            Math.round(dataGridScrollPos.y + getRowLayout().getRowTop(getNewY(y)) - getRowTop(y))
        );
    };

    /**
     * Applies a change that the grid's tabular data has already taken on.
     */
    const applyChange = (change) => {

        // The statistics that format functions read, such as each column's largest value, can
        // change how any row looks.
        const hadSummaryStats = dataGroupingSettings.summaryStats.clear();
        const isRegrouping = needsRegrouping(change);
        const isLayingOut = needsLayingOut(change, isRegrouping);
        const layout = isLayingOut ? captureLayout() : null;

        const oldGroupings = isRegrouping
            ? dataGroupingSettings.groupings.entries.slice()
            : null;

        if (change.kind === "rows") dataGroupingSettings.resetRowYs();
        if (isRegrouping) dataGroupingSettings.repopulateGroupings();
        if (isLayingOut) dataGroupingSettings.sortFilterGroup.reapplyToChangedData();

        const getNewR = createRowMapper(change, oldGroupings);

        dataGridRenderer.clearCache();

        const haveRowsBeenRenumbered = isRegrouping && dataGridRenderer.moveRenderedRows(getNewR);

        if (isRegrouping) {

            dataGridRenderer.updateMenuGroupings(oldGroupings);
            clickedRow.moveRow(getNewR);
        }

        dataGridRenderer.refreshRows(r =>
            hadSummaryStats || change.rowIndexes.has(r - tabularData.HeadingCount)
        );

        const isSamePlaces =
            !haveRowsBeenRenumbered && (!layout || isSameLayout(layout.rowYs, getNewR));

        if (isSamePlaces) {

            dataGridCellSelection.onDataChanged(null);
            return;
        }

        /**
         * Gets a row's new rowY from its old one: -1 where it has none, or null for a gap between
         * groups.
         */
        const getNewY = (y) => {

            if (!layout || y < tabularData.HeadingCount) return y;

            const r = layout.rowYIndexes[y];

            if (r === undefined) return null;

            const newR = getNewR(r);

            return newR === -1 ? -1 : dataGroupingSettings.rowYs[newR] ?? -1;
        };

        updateDimensions();

        scrollDataGridTo({
            x: dataGridScrollPos.x,
            y: layout ? getScrollY(change, layout, getNewY) : dataGridScrollPos.y
        });

        updateDataGridStyles();
        dataGridCellSelection.onDataChanged(getNewY);

        // Other parts of the page, such as the paging and stat bars, are placed by the grid.
        dataGroupingSettings.sortFilterGroup.notifyRowsMovedByData();
        Ren.Messages.Requests.repaint.notify();
    };

    Ren.Messages.Events.dataSourceChanged.handle((dataSourceUri, change) => {

        if (visualisation.isDestroyed) return false;
        if (!change) return;

        const gridChange = Ren.TabularDataPool.getChange(tabularData);

        if (!gridChange) return;

        if (gridChange.needsRecreating) {
            visualisation.recreate(null, { keepUntilRendered: true });
        }
        else {

            applyChange(gridChange);
            Ren.Messages.Events.dataGridDataChanged.notifyImmediately(dataGridGuid, gridChange);
        }
    });
};
