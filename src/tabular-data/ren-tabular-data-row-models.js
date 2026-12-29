/**
 * Changes which rows a tabular data has, or their order, and what goes with it: the row counts, the
 * columns' values, and the filters that name rows by their indexes.
 */
Ren.TabularDataRowModels = (() => {

    /**
     * Gets a map of each key to its row's index, throwing where a key is empty or repeated.
     */
    const createIndexByKey = (keyValues) => {

        const indexByKey = new Map();

        for (let i = 0; i < keyValues.length; i++) {

            if ((keyValues[i] ?? "") === "") throw new Error(`Row ${i} has an empty row key.`);

            const key = String(keyValues[i]);

            if (indexByKey.has(key)) throw new Error(`More than one row has the row key "${key}".`);

            indexByKey.set(key, i);
        }

        return indexByKey;
    };

    /**
     * Gets the index of the column that holds a tabular data's row keys, or -1 where it has none.
     * It's found by name, as a clone's transformers can have moved it or taken it away.
     */
    const getKeyColumnIndex = (tabularData) => {

        const keyedRows = tabularData.KeyedRows;

        if (!keyedRows) return -1;

        const keyColumnId = keyedRows.columns[keyedRows.keyColumnIndex].name;

        return tabularData.ColumnModels.findIndex(c => c.ColumnId === keyColumnId);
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

    return {
        createIndexByKey,
        getKeyColumnIndex,
        getRowIndexMap,
        isUnmoved,
        renumberRowIndexFilters,
        replaceRowModels
    };
})();
