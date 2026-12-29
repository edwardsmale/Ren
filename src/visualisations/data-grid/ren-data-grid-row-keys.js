/**
 * Says which rows a data grid is showing by their row keys (see Ren.DataSourceRowUpdates), for a
 * page to tell them apart whatever their indexes. They are the rows as drawn, which a change to the
 * data source's rows doesn't alter until the grid is told of it.
 */
Ren.DataGridRowKeys = (tabularData, dataGroupingSettings, dataGrid) => {

    /**
     * Gets a function giving a data row's key from its index, or null where the rows have none.
     */
    const createKeyReader = () => {

        const columnIndex = Ren.TabularDataRowModels.getKeyColumnIndex(tabularData);

        if (columnIndex === -1) return null;

        return (rowIndex) => tabularData.CompressionDictionary.decompressValue(
            tabularData.RowModels[rowIndex].CV[columnIndex],
            columnIndex
        );
    };

    const isDataRow = (rowIndex) => rowIndex >= 0 && rowIndex < tabularData.DataRowCount;

    /**
     * Gets the key of the data row that an element is in, or null where it isn't in one.
     */
    const getRowKey = (element) => {

        const startElement = element instanceof Element ? element : element?.parentElement;
        const cell = startElement?.closest(".ren-data-grid__cell, .ren-data-grid__row-heading");

        if (!cell || !dataGrid.contains(cell)) return null;

        const r = Ren.HtmlUtils.getRowIndex(cell);
        const rowIndex = r === null ? -1 : r - tabularData.HeadingCount;

        return isDataRow(rowIndex) ? createKeyReader()?.(rowIndex) ?? null : null;
    };

    /**
     * Gets the keys of the data rows shown, in the order they are shown in, including those that
     * are scrolled out of view.
     */
    const getShownRowKeys = () => {

        const readKey = createKeyReader();
        const rowKeys = [];

        if (!readKey) return rowKeys;

        const { rowYIndexes } = dataGroupingSettings;

        for (let y = 0; y < rowYIndexes.length; y++) {

            const rowIndex = rowYIndexes[y] - tabularData.HeadingCount;

            if (isDataRow(rowIndex)) rowKeys.push(readKey(rowIndex));
        }

        return rowKeys;
    };

    return {
        getRowKey,
        getShownRowKeys
    };
};
