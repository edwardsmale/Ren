/**
 * Creates clones of tabular data models, and provides them to clients.
 */
Ren.TabularDataPool = (() => {

    const tabularDataClones = {};

    // What each clone was made from, as { tabularData, tabularDataTransformers }.
    const sourcesByClone = new WeakMap();

    // What the change being told of (see the dataSourceChanged message) has done to each clone.
    let changesByClone = new Map();

    const determineRequiredCloneDepth = (tabularDataTransformers) => {

        // If there are no transformers, it is sufficient to clone the tabular data to a depth of 1
        // since we aren't adding any columns.
        if (!tabularDataTransformers || tabularDataTransformers.length === 0) {
            return 1;
        }

        // If all transformers are filters, we can clone to a depth of 1, since these only affect
        // whether rows are included, and don't modify the row models themselves.
        if (tabularDataTransformers.every(t => t.isFilter)) {
            return 1;
        }

        // Otherwise, clone to a depth of 2 to ensure RowModels arrays are not shared (e.g. because
        // the filter adds columns or modifies values).
        return 2;
    };

    /**
     * Clones the tabular data model, applying the passed transformers to the clone.
     */
    const cloneTabularData = (tabularData, tabularDataTransformers) => {

        const cloneDepth = determineRequiredCloneDepth(tabularDataTransformers);

        // Use the generic object clone function which properly handles the depth semantics
        const clone = Ren.ObjectUtils.cloneTabularData(tabularData, cloneDepth);

        for (let i = 0; i < tabularDataTransformers.length; i++) {

            const tabularDataTransformer = tabularDataTransformers[i];

            const tabularDataTransformerName = tabularDataTransformer.tabularDataTransformerName;

            const transformer = Ren.TabularDataTransformerFactory.createTransformer(
                tabularDataTransformerName,
                tabularDataTransformer.parameters || {}
            );

            transformer.execute(clone);

            // After each transformer runs, update the column resolver so subsequent transformers
            // can correctly find columns by their IDs or headings (important when multiple
            // transformers modify the column structure, e.g., multiple DuplicateColumn).
            if (clone.columnResolver) {
                clone.columnResolver = Ren.DataGridColumnResolver(clone);
            }
        }

        if (tabularDataTransformers.length) {

            // Services must be regenerated in case the transformer has changed the columns.
            Ren.TabularData_Services.updateTabularDataServices(clone);
            Ren.TabularData_Services.updateCompressionDictionary(clone);
        }

        return clone;
    };

    const addClone = (
        tabularData,
        dataSourceUri,
        dataTabIndexes,
        dataTabGroup,
        dataGroupingSettingsGroup,
        tabularDataTransformers) => {

        const key = getKey(
            dataSourceUri,
            dataTabIndexes,
            dataTabGroup,
            dataGroupingSettingsGroup,
            tabularDataTransformers
        );

        const clone = cloneTabularData(tabularData, tabularDataTransformers);

        if (tabularData.KeyedRows) prepareForRowUpdates(clone, tabularData, tabularDataTransformers);

        tabularDataClones[key] = clone;

        Ren.Messages.Events.dataSourcesChanged.notify();
        Ren.Messages.Requests.renderUnrenderedVisualisations.notify();
    };

    /**
     * Has a clone of a tabular data whose rows can change keep the rows it has until applyChange,
     * so that what is on screen matches it meanwhile.
     */
    const prepareForRowUpdates = (clone, tabularData, tabularDataTransformers) => {

        sourcesByClone.set(clone, { tabularData, tabularDataTransformers });

        if (tabularDataTransformers.length) return;

        // Neither is ever altered, only replaced, so the clone can share the one it was made from.
        Ren.DataSourceRowUpdates.replaceRowModels(clone, tabularData.RowModels);
    };

    /**
     * Brings the clones of a tabular data up to date with a change to its rows, noting what each is
     * to have redrawn, which getChange gives.
     */
    const applyChange = (tabularData, change) => {

        changesByClone = new Map();

        for (const key in tabularDataClones) {

            const clone = tabularDataClones[key];
            const source = sourcesByClone.get(clone);

            if (source?.tabularData !== tabularData) continue;

            const cloneChange = source.tabularDataTransformers.length
                ? remakeClone(key, clone, source, change)
                : updateClone(clone, tabularData, change);

            if (cloneChange) changesByClone.set(clone, cloneChange);
        }
    };

    /**
     * Gives a clone without transformers its source's rows.  Null is returned for one made since
     * the rows changed.
     */
    const updateClone = (clone, tabularData, change) => {

        if (clone.RowModels === tabularData.RowModels) return null;

        const rowIndexMap = change.rowIndexMap
            ? Ren.DataSourceRowUpdates.getRowIndexMap(clone.RowModels, tabularData.RowModels)
            : null;

        if (rowIndexMap) {

            Ren.DataSourceRowUpdates.replaceRowModels(clone, tabularData.RowModels);
        }
        else {

            clone.RowModels = tabularData.RowModels;
            Ren.TabularData_ColumnCvsPopulator.invalidateColumnCVs(clone, change.columnIndexes);
        }

        return Object.assign({}, change, { rowIndexMap });
    };

    const haveSameColumns = (tabularData, otherTabularData) => {

        const columnModels = tabularData.ColumnModels;
        const otherColumnModels = otherTabularData.ColumnModels;

        return columnModels.length === otherColumnModels.length &&
            columnModels.every((columnModel, index) =>
                columnModel.ColumnId === otherColumnModels[index].ColumnId &&
                columnModel.Heading === otherColumnModels[index].Heading &&
                columnModel.ColumnType === otherColumnModels[index].ColumnType &&
                !!tabularData.IsColumnCompressed[index] ===
                    !!otherTabularData.IsColumnCompressed[index]
            );
    };

    /**
     * Gets a clone's rows by their keys, or null where its transformers have left it none that tell
     * its rows apart.
     */
    const getIndexByKey = (clone, keyColumnId) => {

        const columnIndex = clone.ColumnModels.findIndex(c => c.ColumnId === keyColumnId);

        if (columnIndex === -1) return null;

        try {

            return Ren.DataSourceRowUpdates.createIndexByKey(clone.RowModels.map(rowModel =>
                clone.CompressionDictionary.decompressValue(rowModel.CV[columnIndex], columnIndex)
            ));
        }
        catch (e) {

            return null;
        }
    };

    /**
     * Runs a clone's transformers over its source's rows as they now are, giving the clone what
     * they make.  Where that can't be matched up with what it had, whatever shows it is to be made
     * again, so needsRecreating is returned as true and a new clone takes its place.
     */
    const remakeClone = (key, clone, source, change) => {

        const { tabularData, tabularDataTransformers } = source;
        const newClone = cloneTabularData(tabularData, tabularDataTransformers);
        const { keyColumnIndex, columns } = tabularData.KeyedRows;
        const keyColumnId = columns[keyColumnIndex].name;

        // A rebuilt dictionary has left the clone's old values meaning something else.
        const oldIndexByKey = !change.isRecompressed && haveSameColumns(clone, newClone)
            ? getIndexByKey(clone, keyColumnId)
            : null;

        const newIndexByKey = oldIndexByKey ? getIndexByKey(newClone, keyColumnId) : null;

        if (!newIndexByKey) {

            sourcesByClone.set(newClone, source);
            tabularDataClones[key] = newClone;

            return { needsRecreating: true };
        }

        const rowIndexMap = new Int32Array(clone.RowModels.length);

        oldIndexByKey.forEach((rowIndex, rowKey) => {

            rowIndexMap[rowIndex] = newIndexByKey.get(rowKey) ?? -1;
        });

        const isUnmoved =
            Ren.DataSourceRowUpdates.isUnmoved(rowIndexMap, newClone.RowModels.length);

        const rowIndexes = new Set();

        for (let i = 0; i < rowIndexMap.length; i++) {

            if (rowIndexMap[i] !== -1) rowIndexes.add(rowIndexMap[i]);
        }

        clone.CompressionDictionary = newClone.CompressionDictionary;
        Ren.DataSourceRowUpdates.replaceRowModels(clone, newClone.RowModels);

        // The clone's rows are numbered in their own way, so its filters weren't renumbered with
        // its source's.
        if (!isUnmoved) Ren.DataSourceRowUpdates.renumberRowIndexFilters(clone, rowIndexMap);

        return {
            kind: isUnmoved ? "values" : "rows",
            rowIndexes,
            columnIndexes: new Set(clone.ColumnModels.map((columnModel, index) => index)),
            rowIndexMap: isUnmoved ? null : rowIndexMap
        };
    };

    /**
     * Gets what the change being told of has done to a clone, in the form the dataSourceChanged
     * message has it but with the clone's own row and column indexes, or null where it hasn't
     * changed.  Its needsRecreating is true where whatever shows the clone is to be made again.
     */
    const getChange = (clone) => changesByClone.get(clone) ?? null;

    const forgetChanges = () => { changesByClone = new Map(); };

    const getKey = (
        dataSourceUri,
        dataTabIndexes,
        dataTabGroup,
        dataGroupingSettingsGroup,
        tabularDataTransformers) => {

        return dataSourceUri + "|" +
            dataTabIndexes.join(",") + "|" +
            dataTabGroup + "|" +
            dataGroupingSettingsGroup + "|" +
            JSON.stringify(tabularDataTransformers);
    };

    const has = (
        dataSourceUri,
        dataTabIndexes,
        dataTabGroup,
        dataGroupingSettingsGroup,
        tabularDataTransformers) => {

        const key = getKey(
            dataSourceUri,
            dataTabIndexes,
            dataTabGroup,
            dataGroupingSettingsGroup,
            tabularDataTransformers
        );

        return tabularDataClones[key] !== undefined;
    };

    const get = (
        dataSourceUri,
        dataTabIndexes,
        dataTabGroup,
        dataGroupingSettingsGroup,
        tabularDataTransformers
    ) => {

        const key = getKey(
            dataSourceUri,
            dataTabIndexes,
            dataTabGroup,
            dataGroupingSettingsGroup,
            tabularDataTransformers
        );

        return tabularDataClones[key];
    };

    /**
     * Returns every tabular data model clone in the pool, keyed as they are held.
     */
    const getAll = () => {

        return tabularDataClones;
    };

    /**
     * Returns the tabular data model clone that has the specified tabularDataGuid.
     */
    const getByTabularDataGuid = (tabularDataGuid) => {

        for (const key in tabularDataClones) {

            if (tabularDataClones[key].tabularDataGuid === tabularDataGuid) {
                return tabularDataClones[key];
            }
        }
        return null;
    };

    const clear = () => {

        for (const key in tabularDataClones) {
            delete tabularDataClones[key];
        }
    };

    Ren.Messages.Events.reportGenerating.handle(clear);

    /**
     * Adds a clone of the tabular data model to the pool if none already exists for the specified
     * data source URI, data grouping settings group, and filter function, and returns the clone.
     */
    const provideClone = (
        tabularData,
        dataSourceUri,
        dataTabIndexes,
        dataTabGroup,
        dataGroupingSettingsGroup,
        tabularDataTransformers) => {

        if (!has(
            dataSourceUri,
            dataTabIndexes,
            dataTabGroup,
            dataGroupingSettingsGroup,
            tabularDataTransformers
        )) {

            addClone(
                tabularData,
                dataSourceUri,
                dataTabIndexes,
                dataTabGroup,
                dataGroupingSettingsGroup,
                tabularDataTransformers
            );
        }

        return get(
            dataSourceUri,
            dataTabIndexes,
            dataTabGroup,
            dataGroupingSettingsGroup,
            tabularDataTransformers
        );
    };

    const deleteClone = (dataSourceUri) => {

        for (const key in tabularDataClones) {

            if (key.startsWith(dataSourceUri + "|")) {
                delete tabularDataClones[key];
            }
        }
    };

    Ren.Messages.Events.dataSourceRemoved.handle((dataSourceUri) => {

        deleteClone(dataSourceUri);
    });

    return {
        applyChange,
        forgetChanges,
        getChange,
        provideClone,
        get,
        getAll,
        getByTabularDataGuid
    };
})();
