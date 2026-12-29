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
    let isPointerDown = false;

    const isEmptyValue = (value) => value === null || value === undefined || value === "";

    /**
     * Gets a map of each key to its row's index, throwing where a key is empty or repeated.
     */
    const createIndexByKey = (keyValues) => {

        const indexByKey = new Map();

        for (let i = 0; i < keyValues.length; i++) {

            if (isEmptyValue(keyValues[i])) throw new Error(`Row ${i} has an empty row key.`);

            const key = String(keyValues[i]);

            if (indexByKey.has(key)) throw new Error(`More than one row has the row key "${key}".`);

            indexByKey.set(key, i);
        }

        return indexByKey;
    };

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

    const readValue = (tabularData, rowModel, columnIndex) =>
        tabularData.CompressionDictionary.decompressValue(rowModel.CV[columnIndex], columnIndex);

    const getIndexByKey = (tabularData, state) => {

        if (state.indexByKey === null) {

            const keyColumnIndex = tabularData.KeyedRows.keyColumnIndex;

            state.indexByKey = createIndexByKey(
                tabularData.RowModels.map(rowModel => readValue(tabularData, rowModel, keyColumnIndex))
            );
        }

        return state.indexByKey;
    };

    const convertValue = (value, column) =>
        Ren.DataSourcesAdapter_ArrayOfObjects.convertValue(value, column);

    /**
     * Gets a key as it is held, or null where it isn't one that the key column could hold.
     */
    const toKey = (tabularData, value) => {

        if (isEmptyValue(value)) return null;

        const { keyColumnIndex, columns } = tabularData.KeyedRows;

        try {

            const key = convertValue(value, columns[keyColumnIndex]);

            return isEmptyValue(key) ? null : String(key);
        }
        catch (e) {

            return null;
        }
    };

    const logSkipped = (message) => {

        Ren.GlobalErrorHandler.logError("[DataSourceRowUpdates] " + message);
    };

    /**
     * Gets a value indicating whether a converted value is what a row already holds.
     */
    const isCurrentValue = (tabularData, rowModel, columnIndex, value) => {

        const current = readValue(tabularData, rowModel, columnIndex);

        if (Object.is(current, value)) return true;

        // An empty value in a hinted column is held as nothing at all where it's compressed.
        const isHinted = tabularData.KeyedRows.columns[columnIndex].isHinted;

        return isEmptyValue(value) && isEmptyValue(current) &&
            (current == null && value == null ||
                isHinted && !!tabularData.IsColumnCompressed[columnIndex]);
    };

    /**
     * Compresses a converted value as the adapter would have.
     */
    const compressValue = (tabularData, columnIndex, value) => {

        if (!tabularData.IsColumnCompressed[columnIndex]) return value;

        const dictionary = tabularData.CompressionDictionary;

        if (tabularData.KeyedRows.columns[columnIndex].isHinted && isEmptyValue(value)) {
            return dictionary.findArrivedDataValue(value ?? null);
        }

        return dictionary.internDataValue(value);
    };

    /**
     * Makes room in the compression dictionary for the values about to be written, where it hasn't
     * enough, by leaving out those no row has any more.
     */
    const makeRoomInDictionary = (tabularData, state, values) => {

        const dictionary = tabularData.CompressionDictionary;
        const room = dictionary.remainingAppendedValueCount;

        if (values.length <= room) return;

        const newValues = new Set(
            values.filter(value => dictionary.findDataValue(value) === undefined)
        );

        if (newValues.size <= room) return;

        const compressedColumnIndexes = [];

        for (let i = 0; i < tabularData.ColumnModels.length; i++) {

            if (tabularData.IsColumnCompressed[i]) compressedColumnIndexes.push(i);
        }

        const rowModels = tabularData.RowModels;
        const allValues = newValues;
        const valuesByRow = new Array(rowModels.length);

        for (let i = 0; i < rowModels.length; i++) {

            valuesByRow[i] = compressedColumnIndexes.map(
                columnIndex => readValue(tabularData, rowModels[i], columnIndex)
            );

            valuesByRow[i].forEach(value => { if (value !== undefined) allValues.add(value); });
        }

        dictionary.rebuild(allValues);

        for (let i = 0; i < rowModels.length; i++) {

            const compressedValues = Array.from(rowModels[i].CV);

            for (let c = 0; c < compressedColumnIndexes.length; c++) {

                const value = valuesByRow[i][c];

                compressedValues[compressedColumnIndexes[c]] =
                    value === undefined ? undefined : dictionary.internDataValue(value);
            }

            rowModels[i].CV = compressedValues;
            state.changedRows.add(rowModels[i]);
        }

        compressedColumnIndexes.forEach(columnIndex => state.changedColumnIndexes.add(columnIndex));
        state.isRecompressed = true;

        Ren.TabularData_ColumnCvsPopulator.populateColumnCVs(tabularData);
    };

    /**
     * Gets the values of changes that are to be in the compression dictionary.
     */
    const getValuesToCompress = (tabularData, cellLists) => {

        const values = [];

        for (let i = 0; i < cellLists.length; i++) {

            const cells = cellLists[i];

            for (let c = 0; c < cells.length; c++) {

                const { columnIndex, value } = cells[c];

                if (!tabularData.IsColumnCompressed[columnIndex]) continue;

                const { isHinted } = tabularData.KeyedRows.columns[columnIndex];

                if (!isHinted || !isEmptyValue(value)) values.push(value);
            }
        }

        return values;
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
     * Writes changed values to their rows.  Each row's values are replaced by a new array, as the
     * old one can be a view that only holds numbers, and is what Ren.RowValues tells rows apart by.
     */
    const writeValues = (tabularData, state, changes) => {

        const columnIndexes = new Set();

        for (let i = 0; i < changes.length; i++) {

            const { rowModel, cells } = changes[i];
            const compressedValues = Array.from(rowModel.CV);

            for (let c = 0; c < cells.length; c++) {

                const { columnIndex, value } = cells[c];

                compressedValues[columnIndex] = compressValue(tabularData, columnIndex, value);
                columnIndexes.add(columnIndex);
            }

            rowModel.CV = compressedValues;
            state.changedRows.add(rowModel);
        }

        columnIndexes.forEach(columnIndex => state.changedColumnIndexes.add(columnIndex));

        tabularData.RowModels = tabularData.RowModels.slice();
        Ren.TabularData_ColumnCvsPopulator.invalidateColumnCVs(tabularData, columnIndexes);
    };

    /**
     * Gives a tabular data other rows, telling everything that counts them.
     */
    const replaceRowModels = (tabularData, rowModels) => {

        tabularData.RowModels = rowModels;
        tabularData.DataRowCount = rowModels.length;
        tabularData.ActualRowCount = rowModels.length + tabularData.HeadingCount;

        Ren.TabularData_Services.onRowCountChanged(tabularData);
        Ren.TabularData_ColumnCvsPopulator.populateColumnCVs(tabularData);
    };

    /**
     * Gets each of the old row models' index among the new ones, or -1 for one that isn't there.
     */
    const getRowIndexMap = (oldRowModels, newRowModels) => {

        const indexByRowModel = new Map();

        for (let i = 0; i < newRowModels.length; i++) indexByRowModel.set(newRowModels[i], i);

        const rowIndexMap = new Int32Array(oldRowModels.length);

        for (let i = 0; i < oldRowModels.length; i++) {
            rowIndexMap[i] = indexByRowModel.get(oldRowModels[i]) ?? -1;
        }

        return rowIndexMap;
    };

    /**
     * Gets a value indicating whether a row index map leaves every row where it was.
     */
    const isUnmoved = (rowIndexMap, newRowCount) => {

        if (rowIndexMap.length !== newRowCount) return false;

        for (let i = 0; i < rowIndexMap.length; i++) {

            if (rowIndexMap[i] !== i) return false;
        }

        return true;
    };

    /**
     * Renumbers the rows that "includeRowIndexes" filters name, in every data grouping settings
     * over the tabular data.  One left with no rows names a row there can't be, as an empty list
     * would let every row through.
     */
    const renumberRowIndexFilters = (tabularData, rowIndexMap) => {

        const renumbered = new Map();

        const renumber = (predicate) => {

            if (predicate?.type !== "includeRowIndexes") return predicate;
            if (!Array.isArray(predicate.rowIndexes) || !predicate.rowIndexes.length) return predicate;

            if (!renumbered.has(predicate)) {

                const rowIndexes = predicate.rowIndexes
                    .map(rowIndex => rowIndexMap[rowIndex] ?? -1)
                    .filter(rowIndex => rowIndex !== -1);

                renumbered.set(predicate, Object.assign({}, predicate, {
                    rowIndexes: rowIndexes.length ? rowIndexes : [-1]
                }));
            }

            return renumbered.get(predicate);
        };

        // Settings can share a filter, which is to be renumbered once.
        const seenRowFilters = new Set();

        Ren.DataGroupingSettingsCollection.entries.forEach((settings) => {

            if (settings.tabularDataGuid !== tabularData.tabularDataGuid) return;

            const rowFilter = settings.dataRows?.filterSet?.[tabularData.Title]?.rowFilter;

            if (!Array.isArray(rowFilter?.predicates) || seenRowFilters.has(rowFilter)) return;

            seenRowFilters.add(rowFilter);
            rowFilter.predicates = rowFilter.predicates.map(renumber);
        });
    };

    /**
     * Takes on a new list of row models, some of which may be new.
     */
    const moveRows = (tabularData, state, rowModels) => {

        const rowIndexMap = getRowIndexMap(tabularData.RowModels, rowModels);

        replaceRowModels(tabularData, rowModels);

        state.haveRowsMoved = true;

        renumberRowIndexFilters(tabularData, rowIndexMap);
    };

    /**
     * Converts a row's values into the cells to write, leaving out those that are as they were.
     */
    const getChangedCells = (tabularData, rowModel, values, columnIndexes) => {

        const columns = tabularData.KeyedRows.columns;
        const cells = [];

        for (let i = 0; i < columnIndexes.length; i++) {

            const columnIndex = columnIndexes[i];
            const column = columns[columnIndex];
            const value = convertValue(values[column.name] ?? null, column);

            if (rowModel && isCurrentValue(tabularData, rowModel, columnIndex, value)) continue;

            cells.push({ columnIndex, value });
        }

        return cells;
    };

    /**
     * Gets the indexes of every column rows are given values for, which is all but the count.
     */
    const getDataColumnIndexes = (tabularData) =>
        tabularData.KeyedRows.columns.map((column, index) => index).slice(1);

    const getColumnIndexByName = (tabularData) => {

        const columnIndexByName = new Map();

        getDataColumnIndexes(tabularData).forEach((columnIndex) => {

            columnIndexByName.set(tabularData.KeyedRows.columns[columnIndex].name, columnIndex);
        });

        return columnIndexByName;
    };

    /**
     * Logs any of the rows' columns that the data source hasn't got, once each.
     */
    const logUnknownColumns = (tabularData, rows, getValues) => {

        const columnIndexByName = getColumnIndexByName(tabularData);
        const unknownNames = new Set();

        for (let i = 0; i < rows.length; i++) {

            for (const name in getValues(rows[i])) {

                if (!columnIndexByName.has(name)) unknownNames.add(name);
            }
        }

        unknownNames.forEach((name) => logSkipped(`There's no column "${name}".`));
    };

    const createRowModel = (tabularData, cells) => {

        const compressedValues = new Array(tabularData.ColumnModels.length).fill(null);

        compressedValues[0] = 1; // The count.

        for (let i = 0; i < cells.length; i++) {

            compressedValues[cells[i].columnIndex] =
                compressValue(tabularData, cells[i].columnIndex, cells[i].value);
        }

        return { CV: compressedValues };
    };

    const requireArray = (value, name) => {

        if (!Array.isArray(value)) throw new Error(`The ${name} must be an array.`);
    };

    /**
     * Gets the keys of rows, throwing where one is empty or repeated.
     */
    const getRowKeys = (tabularData, rows) => {

        const { keyColumnIndex, columns } = tabularData.KeyedRows;

        const keyValues = rows.map(
            row => convertValue(row?.[columns[keyColumnIndex].name] ?? null, columns[keyColumnIndex])
        );

        return Array.from(createIndexByKey(keyValues).keys());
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
        const columnIndexByName = getColumnIndexByName(tabularData);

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

            const cells = getChangedCells(tabularData, rowModel, values, columnIndexes);

            if (cells.some(cell => cell.columnIndex === keyColumnIndex)) {

                throw new Error(
                    `A row's key, in "${columns[keyColumnIndex].name}", can't be changed.`
                );
            }

            if (cells.length) rowChanges.push({ rowModel, cells });
        });

        if (!rowChanges.length) return 0;

        beginChange(tabularData, state);

        makeRoomInDictionary(
            tabularData,
            state,
            getValuesToCompress(tabularData, rowChanges.map(change => change.cells))
        );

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

        const columnIndexes = getDataColumnIndexes(tabularData);
        const cellLists = rows.map(row => getChangedCells(tabularData, null, row, columnIndexes));

        beginChange(tabularData, state);
        makeRoomInDictionary(tabularData, state, getValuesToCompress(tabularData, cellLists));

        const rowCount = tabularData.RowModels.length;

        moveRows(
            tabularData,
            state,
            tabularData.RowModels.concat(cellLists.map(cells => createRowModel(tabularData, cells)))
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
     * @returns {number} The number of rows changed, added or removed, which doesn't count those
     *   that
     *     have only moved.
     */
    const setRows = (dataSourceUri, rows, options) => {

        requireArray(rows, "rows");

        const { tabularData, state } = getTarget(dataSourceUri, options);
        const keys = getRowKeys(tabularData, rows);
        const indexByKey = getIndexByKey(tabularData, state);
        const oldRowModels = tabularData.RowModels;
        const columnIndexes = getDataColumnIndexes(tabularData);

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
            const cells = getChangedCells(tabularData, rowModel, rows[i], columnIndexes);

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

        beginChange(tabularData, state);

        makeRoomInDictionary(
            tabularData,
            state,
            getValuesToCompress(
                tabularData,
                rowChanges.map(change => change.cells).concat(addedCellLists)
            )
        );

        if (rowChanges.length) writeValues(tabularData, state, rowChanges);

        if (isMoved) {

            for (let i = 0; i < addedRowIndexes.length; i++) {
                newRowModels[addedRowIndexes[i]] = createRowModel(tabularData, addedCellLists[i]);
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

        let rowIndexMap = state.haveRowsMoved ? getRowIndexMap(oldRowModels, rowModels) : null;

        if (rowIndexMap && isUnmoved(rowIndexMap, rowModels.length)) rowIndexMap = null;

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

    /**
     * Gets a value indicating whether the visualisations are to be left alone for now: a drag or a
     * click would lose what it began on, and a menu that is open the row it was opened for.
     */
    const isDrawingHeld = () => isPointerDown || !!document.querySelector(".ren-context-menu");

    const onFrame = () => {

        isFrameRequested = false;

        if (isDrawingHeld()) {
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

    /**
     * Gets a value indicating whether a press is on an element's scrollbar, whose release the
     * browser doesn't report.
     */
    const isOnScrollbar = (e) => {

        const element = e.target;

        if (!(element instanceof HTMLElement) || e.offsetX === undefined) return false;

        return element.scrollHeight > element.clientHeight && element.clientWidth > 0 &&
                e.offsetX >= element.clientWidth ||
            element.scrollWidth > element.clientWidth && element.clientHeight > 0 &&
                e.offsetY >= element.clientHeight;
    };

    const onPointerReleased = () => { isPointerDown = false; };

    window.addEventListener("pointerdown", (e) => { isPointerDown = !isOnScrollbar(e); }, true);
    window.addEventListener("pointerup", onPointerReleased, true);
    window.addEventListener("pointercancel", onPointerReleased, true);
    window.addEventListener("dragend", onPointerReleased, true);
    window.addEventListener("blur", (e) => { if (e.target === window) onPointerReleased(); });

    // A release outside the window goes unreported.
    window.addEventListener("pointermove", (e) => {

        if (isPointerDown && e.buttons === 0) onPointerReleased();
    }, { capture: true, passive: true });

    return {
        addRows,
        createIndexByKey,
        flush,
        getRowIndexMap,
        isUnmoved,
        removeRows,
        renumberRowIndexFilters,
        replaceRowModels,
        setRows,
        updateRows
    };
})();
