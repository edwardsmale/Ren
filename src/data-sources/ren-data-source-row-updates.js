/**
 * Changes the rows of a data source while the page is showing them, for Ren.DataSources' setRows,
 * updateRows, addRows and removeRows.  Rows are told apart by the data source's row key, which
 * Ren.DataSourcesAdapter_ArrayOfObjects.adaptResponse is given.
 *
 * The data changes at once.  The visualisations are told by one dataSourceChanged message before
 * the next frame is drawn, however many calls are made meanwhile, which waits while a mouse button
 * is held down or a context menu is open.
 *
 * Every change replaces the tabular data's array of row models, even where only values have
 * changed, and a row's array of values, so anything worked out from the rows can tell whether it is
 * out of date by which array it was worked out from.
 */
Ren.DataSourceRowUpdates = (() => {

    // What is known of each tabular data that has been changed (see getState).
    const states = new WeakMap();

    // The tabular datas with changes the visualisations have not been told of.
    const pendingTabularDatas = new Set();

    let isFrameRequested = false;

    /**
     * Gets a tabular data's state:
     *   - indexByKey is the index of each row by its key, or null until it is next needed;
     *   - shownRowModels is the row models the visualisations were last told of, or null where they
     *     have been told of every change;
     *   - changedRows and changedColumnIndexes are the row models and the columns with values that
     *     have changed since;
     *   - haveRowsMoved is whether rows have been added, removed or put in another order since;
     *   - isRecompressed is whether the compression dictionary has been rebuilt since.
     */
    const getState = (tabularData) => {

        let state = states.get(tabularData);

        if (!state) {

            state = {
                dataSourceUri: null,
                dataTabIndex: 1,
                indexByKey: null,
                shownRowModels: null,
                changedRows: new Set(),
                changedColumnIndexes: new Set(),
                haveRowsMoved: false,
                isRecompressed: false
            };

            states.set(tabularData, state);
        }

        return state;
    };

    /**
     * Gets the tabular data to change, with its state, throwing where it can't be.
     */
    const getTarget = (dataSourceUri, options) => {

        dataSourceUri = Ren.UrlUtils.sortDataSourceUriParameters(dataSourceUri);

        const dataTabIndex = options?.dataTabIndex ?? 1;

        if (!Ren.DataSources.isDataSourceLoaded(dataSourceUri)) {
            throw new Error(`The data source "${dataSourceUri}" isn't loaded.`);
        }

        const tabularData = Ren.DataSources.getTabularData(dataSourceUri, dataTabIndex);

        if (!tabularData) {
            throw new Error(`The data source "${dataSourceUri}" has no tab ${dataTabIndex}.`);
        }

        if (!tabularData.KeyedRows) {

            throw new Error(
                `The data source "${dataSourceUri}" has no row key, so its rows can't be changed.`
            );
        }

        const state = getState(tabularData);

        state.dataSourceUri = dataSourceUri;
        state.dataTabIndex = dataTabIndex;

        return { tabularData, state };
    };

    const getIndexByKey = (tabularData, state) => {

        if (state.indexByKey === null) {

            const keyColumnIndex = tabularData.KeyedRows.keyColumnIndex;

            state.indexByKey = Ren.TabularDataRowModels.createIndexByKey(
                tabularData.RowModels.map(rowModel =>
                    Ren.DataSourceRowValues.readValue(tabularData, rowModel, keyColumnIndex)
                )
            );
        }

        return state.indexByKey;
    };

    /**
     * Gets a key as it is held, or null where it isn't one that the key column could hold.
     */
    const toKey = (tabularData, value) => {

        if (Ren.DataSourceRowValues.isEmptyValue(value)) return null;

        const { keyColumnIndex, columns } = tabularData.KeyedRows;

        try {

            const key = Ren.DataSourceRowValues.convertValue(value, columns[keyColumnIndex]);

            return Ren.DataSourceRowValues.isEmptyValue(key) ? null : String(key);
        }
        catch (e) {

            return null;
        }
    };

    const logSkipped = (message) => {

        Ren.GlobalErrorHandler.logError("[DataSourceRowUpdates] " + message);
    };

    /**
     * Notes the row models the visualisations are showing, before the first change they are to be
     * told of, and has them told of it.
     */
    const beginChange = (tabularData, state) => {

        state.shownRowModels ??= tabularData.RowModels;

        pendingTabularDatas.add(tabularData);
        requestFlush();
    };

    /**
     * Notes that a row, or a column, has values that have changed.
     */
    const noteChangedValues = (state, rowModels, columnIndexes) => {

        rowModels.forEach(rowModel => state.changedRows.add(rowModel));
        columnIndexes.forEach(columnIndex => state.changedColumnIndexes.add(columnIndex));
    };

    /**
     * Begins a change that writes the given cells, a list for each row, making sure that the
     * compression dictionary has room for them.
     */
    const beginWriting = (tabularData, state, cellLists) => {

        beginChange(tabularData, state);

        const recompressedColumnIndexes =
            Ren.DataSourceRowValues.makeRoomInDictionary(tabularData, cellLists);

        if (!recompressedColumnIndexes) return;

        noteChangedValues(state, tabularData.RowModels, recompressedColumnIndexes);
        state.isRecompressed = true;
    };

    /**
     * Writes changed cells to their rows.
     */
    const writeValues = (tabularData, state, changes) => {

        const columnIndexes = new Set();

        for (let i = 0; i < changes.length; i++) {

            const { rowModel, cells } = changes[i];

            rowModel.CV =
                Ren.DataSourceRowValues.getValuesWithCells(tabularData, rowModel.CV, cells);

            cells.forEach(cell => columnIndexes.add(cell.columnIndex));
        }

        noteChangedValues(state, changes.map(change => change.rowModel), columnIndexes);

        tabularData.RowModels = tabularData.RowModels.slice();
        Ren.TabularData_ColumnCvsPopulator.invalidateColumnCVs(tabularData, columnIndexes);
    };

    /**
     * Takes on a new list of row models, some of which may be new.
     */
    const moveRows = (tabularData, state, rowModels) => {

        const rowIndexMap =
            Ren.TabularDataRowModels.getRowIndexMap(tabularData.RowModels, rowModels);

        Ren.TabularDataRowModels.replaceRowModels(tabularData, rowModels);

        state.haveRowsMoved = true;

        Ren.TabularDataRowModels.renumberRowIndexFilters(tabularData, rowIndexMap);
    };

    /**
     * Logs any of the rows' columns that the data source hasn't got, once each.
     */
    const logUnknownColumns = (tabularData, rows, getValues) => {

        const columnIndexByName = Ren.DataSourceRowValues.getColumnIndexByName(tabularData);
        const unknownNames = new Set();

        for (let i = 0; i < rows.length; i++) {

            for (const name in getValues(rows[i])) {

                if (!columnIndexByName.has(name)) unknownNames.add(name);
            }
        }

        unknownNames.forEach((name) => logSkipped(`There's no column "${name}".`));
    };

    const requireArray = (value, name) => {

        if (!Array.isArray(value)) throw new Error(`The ${name} must be an array.`);
    };

    /**
     * Gets the keys of rows, throwing where one is empty or repeated.
     */
    const getRowKeys = (tabularData, rows) => {

        const { keyColumnIndex, columns } = tabularData.KeyedRows;

        const keyColumn = columns[keyColumnIndex];

        const keyValues = rows.map(row =>
            Ren.DataSourceRowValues.convertValue(row?.[keyColumn.name] ?? null, keyColumn)
        );

        return Array.from(Ren.TabularDataRowModels.createIndexByKey(keyValues).keys());
    };

    /**
     * Changes some of the values of a data source's rows, leaving the rest as they are.  A key or
     * column that isn't there is logged and skipped.
     *
     * @param {Object[]} changes - Each { key, values }, values being by column name.
     * @param {Object} [options] - dataTabIndex is the tab to change, from 1, which it is by
     *   default.
     * @returns {number} The number of rows changed.
     */
    const updateRows = (dataSourceUri, changes, options) => {

        requireArray(changes, "changes");

        const { tabularData, state } = getTarget(dataSourceUri, options);
        const { keyColumnIndex, columns } = tabularData.KeyedRows;
        const indexByKey = getIndexByKey(tabularData, state);
        const columnIndexByName = Ren.DataSourceRowValues.getColumnIndexByName(tabularData);

        logUnknownColumns(tabularData, changes, change => change.values);

        // A row given more than once takes its last values.
        const valuesByRowModel = new Map();

        for (let i = 0; i < changes.length; i++) {

            const { key, values } = changes[i];
            const rowIndex = indexByKey.get(toKey(tabularData, key));

            if (rowIndex === undefined) {

                logSkipped(`There's no row with the key "${key}".`);
                continue;
            }

            const rowModel = tabularData.RowModels[rowIndex];

            valuesByRowModel.set(
                rowModel,
                Object.assign(valuesByRowModel.get(rowModel) ?? {}, values)
            );
        }

        const rowChanges = [];

        valuesByRowModel.forEach((values, rowModel) => {

            const columnIndexes = Object.keys(values)
                .map(name => columnIndexByName.get(name))
                .filter(columnIndex => columnIndex !== undefined);

            const cells =
                Ren.DataSourceRowValues.getChangedCells(tabularData, rowModel, values, columnIndexes);

            if (cells.some(cell => cell.columnIndex === keyColumnIndex)) {

                throw new Error(
                    `A row's key, in "${columns[keyColumnIndex].name}", can't be changed.`
                );
            }

            if (cells.length) rowChanges.push({ rowModel, cells });
        });

        if (!rowChanges.length) return 0;

        beginWriting(tabularData, state, rowChanges.map(change => change.cells));

        writeValues(tabularData, state, rowChanges);

        return rowChanges.length;
    };

    /**
     * Adds rows after a data source's others.  Throws, adding none, where a row's key is empty or
     * is another row's.
     *
     * @param {Object[]} rows - The rows, each an object of values by column name.
     * @param {Object} [options] - As for updateRows.
     * @returns {number} The number of rows added.
     */
    const addRows = (dataSourceUri, rows, options) => {

        requireArray(rows, "rows");

        const { tabularData, state } = getTarget(dataSourceUri, options);
        const keys = getRowKeys(tabularData, rows);
        const indexByKey = getIndexByKey(tabularData, state);
        const existingKey = keys.find(key => indexByKey.has(key));

        if (existingKey !== undefined) {
            throw new Error(`There's already a row with the row key "${existingKey}".`);
        }

        if (!rows.length) return 0;

        logUnknownColumns(tabularData, rows, row => row);

        const columnIndexes = Ren.DataSourceRowValues.getDataColumnIndexes(tabularData);
        const cellLists = rows.map(row =>
            Ren.DataSourceRowValues.getChangedCells(tabularData, null, row, columnIndexes)
        );

        beginWriting(tabularData, state, cellLists);

        const rowCount = tabularData.RowModels.length;

        moveRows(
            tabularData,
            state,
            tabularData.RowModels.concat(
                cellLists.map(cells => Ren.DataSourceRowValues.createRowModel(tabularData, cells))
            )
        );

        keys.forEach((key, index) => indexByKey.set(key, rowCount + index));

        return rows.length;
    };

    /**
     * Removes the rows with the given keys, ignoring any key that isn't there.
     *
     * @param {Array} keys - The rows' keys.
     * @param {Object} [options] - As for updateRows.
     * @returns {number} The number of rows removed.
     */
    const removeRows = (dataSourceUri, keys, options) => {

        requireArray(keys, "keys");

        const { tabularData, state } = getTarget(dataSourceUri, options);
        const indexByKey = getIndexByKey(tabularData, state);
        const removedRowIndexes = new Set();

        for (let i = 0; i < keys.length; i++) {

            const rowIndex = indexByKey.get(toKey(tabularData, keys[i]));

            if (rowIndex !== undefined) removedRowIndexes.add(rowIndex);
        }

        if (!removedRowIndexes.size) return 0;

        beginChange(tabularData, state);

        moveRows(
            tabularData,
            state,
            tabularData.RowModels.filter((rowModel, index) => !removedRowIndexes.has(index))
        );

        state.indexByKey = null;

        return removedRowIndexes.size;
    };

    /**
     * Gives a data source a complete new list of rows, in their new order, working out from their
     * keys which have changed, which are new and which have gone. Throws, changing nothing, where a
     * row's key is empty or repeated.
     *
     * @param {Object[]} rows - The rows, each an object of values by column name.
     * @param {Object} [options] - As for updateRows.
     * @returns {number} The number of rows changed, added or removed, but not only moved.
     */
    const setRows = (dataSourceUri, rows, options) => {

        requireArray(rows, "rows");

        const { tabularData, state } = getTarget(dataSourceUri, options);
        const keys = getRowKeys(tabularData, rows);
        const indexByKey = getIndexByKey(tabularData, state);
        const oldRowModels = tabularData.RowModels;
        const columnIndexes = Ren.DataSourceRowValues.getDataColumnIndexes(tabularData);

        logUnknownColumns(tabularData, rows, row => row);

        // Every value is converted before anything is changed, as converting one can throw.
        const rowChanges = [];
        const addedCellLists = [];
        const newRowModels = new Array(rows.length);
        const addedRowIndexes = [];
        let isMoved = rows.length !== oldRowModels.length;

        for (let i = 0; i < rows.length; i++) {

            const oldRowIndex = indexByKey.get(keys[i]);

            if (oldRowIndex !== i) isMoved = true;

            const rowModel = oldRowIndex === undefined ? null : oldRowModels[oldRowIndex];
            const cells =
                Ren.DataSourceRowValues.getChangedCells(tabularData, rowModel, rows[i], columnIndexes);

            newRowModels[i] = rowModel;

            if (!rowModel) {

                addedRowIndexes.push(i);
                addedCellLists.push(cells);
            }
            else if (cells.length) {

                rowChanges.push({ rowModel, cells });
            }
        }

        if (!isMoved && !rowChanges.length) return 0;

        beginWriting(
            tabularData,
            state,
            rowChanges.map(change => change.cells).concat(addedCellLists)
        );

        if (rowChanges.length) writeValues(tabularData, state, rowChanges);

        if (isMoved) {

            for (let i = 0; i < addedRowIndexes.length; i++) {

                newRowModels[addedRowIndexes[i]] =
                    Ren.DataSourceRowValues.createRowModel(tabularData, addedCellLists[i]);
            }

            moveRows(tabularData, state, newRowModels);
            state.indexByKey = null;
        }

        const keptRowCount = rows.length - addedRowIndexes.length;

        return rowChanges.length + addedRowIndexes.length + (oldRowModels.length - keptRowCount);
    };

    /**
     * Gets the change to tell the visualisations of (see the dataSourceChanged message), or null
     * where there is none after all, as where a row has been added and removed again.
     */
    const createChange = (tabularData, state) => {

        const rowModels = tabularData.RowModels;
        const oldRowModels = state.shownRowModels;

        let rowIndexMap = state.haveRowsMoved
            ? Ren.TabularDataRowModels.getRowIndexMap(oldRowModels, rowModels)
            : null;

        if (rowIndexMap && Ren.TabularDataRowModels.isUnmoved(rowIndexMap, rowModels.length)) {
            rowIndexMap = null;
        }

        const oldRowModelSet = rowIndexMap && state.changedRows.size ? new Set(oldRowModels) : null;
        const rowIndexes = new Set();

        if (state.changedRows.size) {

            for (let i = 0; i < rowModels.length; i++) {

                if (!state.changedRows.has(rowModels[i])) continue;
                if (oldRowModelSet && !oldRowModelSet.has(rowModels[i])) continue;

                rowIndexes.add(i);
            }
        }

        if (!rowIndexMap && !rowIndexes.size) return null;

        return {
            kind: rowIndexMap ? "rows" : "values",
            dataTabIndex: state.dataTabIndex,
            rowIndexes,
            columnIndexes: rowIndexes.size ? new Set(state.changedColumnIndexes) : new Set(),
            rowIndexMap,
            isRecompressed: state.isRecompressed
        };
    };

    const tellVisualisations = (tabularData) => {

        const state = getState(tabularData);
        const change = createChange(tabularData, state);

        state.shownRowModels = null;
        state.changedRows = new Set();
        state.changedColumnIndexes = new Set();
        state.haveRowsMoved = false;
        state.isRecompressed = false;

        if (tabularData.isDestroyed || !change) return;

        const { dataSourceUri } = state;

        Ren.TabularDataPool.applyChange(tabularData, change);

        try {

            Ren.Messages.Events.dataSourceChanged.notifyImmediately(dataSourceUri, change);

            // After the grids, whose settings the others can follow.
            Ren.VisualisationDataChanges.redraw(dataSourceUri, change);
        }
        finally {

            Ren.TabularDataPool.forgetChanges();
        }
    };

    const onFrame = () => {

        isFrameRequested = false;

        if (Ren.DrawingHold.isHeld()) {
            requestFlush();
        }
        else {

            flush();
        }
    };

    /**
     * Tells the visualisations of any changes now, as before a filter is given the rows' new
     * indexes, which would mean other rows to a grid still showing the old ones.
     */
    const flush = () => {

        const tabularDatas = Array.from(pendingTabularDatas);

        pendingTabularDatas.clear();

        tabularDatas.forEach(tellVisualisations);
    };

    const requestFlush = () => {

        if (isFrameRequested) return;

        isFrameRequested = true;
        requestAnimationFrame(onFrame);
    };

    return {
        addRows,
        flush,
        removeRows,
        setRows,
        updateRows
    };
})();
