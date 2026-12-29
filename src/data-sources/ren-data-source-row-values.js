/**
 * Converts the values given for a data source's rows, by column name, to and from what its row
 * models hold, for Ren.DataSourceRowUpdates.  A changed value is a "cell", { columnIndex, value },
 * its value being converted but not yet compressed.
 */
Ren.DataSourceRowValues = (() => {

    const isEmptyValue = (value) => value === null || value === undefined || value === "";

    const readValue = (tabularData, rowModel, columnIndex) =>
        tabularData.CompressionDictionary.decompressValue(rowModel.CV[columnIndex], columnIndex);

    const convertValue = (value, column) =>
        Ren.DataSourcesAdapter_ArrayOfObjects.convertValue(value, column);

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
     * Gets the cells' values that are to be in the compression dictionary.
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
     * Makes room in the compression dictionary for the values about to be written, where it hasn't
     * enough, by leaving out those no row has any more.  Every compressed value then changes.
     *
     * @param {Object[][]} cellLists - The cells to be written, a list for each row.
     * @returns {number[]|null} The indexes of the compressed columns, or null where there was room.
     */
    const makeRoomInDictionary = (tabularData, cellLists) => {

        const values = getValuesToCompress(tabularData, cellLists);
        const dictionary = tabularData.CompressionDictionary;
        const room = dictionary.remainingAppendedValueCount;

        if (values.length <= room) return null;

        const allValues = new Set(
            values.filter(value => dictionary.findDataValue(value) === undefined)
        );

        if (allValues.size <= room) return null;

        const compressedColumnIndexes = [];

        for (let i = 0; i < tabularData.ColumnModels.length; i++) {

            if (tabularData.IsColumnCompressed[i]) compressedColumnIndexes.push(i);
        }

        const rowModels = tabularData.RowModels;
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
        }

        Ren.TabularData_ColumnCvsPopulator.populateColumnCVs(tabularData);

        return compressedColumnIndexes;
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
     * Gets a row's values with some cells changed.  They are a new array, as the old one can be a
     * view that only holds numbers, and is what Ren.RowValues tells rows apart by.
     */
    const getValuesWithCells = (tabularData, compressedValues, cells) => {

        const newValues = Array.from(compressedValues);

        for (let i = 0; i < cells.length; i++) {

            const { columnIndex, value } = cells[i];

            newValues[columnIndex] = compressValue(tabularData, columnIndex, value);
        }

        return newValues;
    };

    const createRowModel = (tabularData, cells) => {

        const emptyValues = new Array(tabularData.ColumnModels.length).fill(null);

        emptyValues[0] = 1; // The count.

        return { CV: getValuesWithCells(tabularData, emptyValues, cells) };
    };

    return {
        convertValue,
        createRowModel,
        getChangedCells,
        getColumnIndexByName,
        getDataColumnIndexes,
        getValuesWithCells,
        isEmptyValue,
        makeRoomInDictionary,
        readValue
    };
})();
