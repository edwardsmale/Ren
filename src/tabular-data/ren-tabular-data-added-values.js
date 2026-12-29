/**
 * Orders a compressed column's values where Ren.DataSources.updateRows and the like have given it
 * ones the data source didn't arrive with.  Those are at the end of the compression dictionary, out
 * of its sorted order, so their dictionary indexes don't say where they come.
 */
Ren.TabularData_AddedValues = (() => {

    // Held by the array of distinct values, which is replaced when the column's values change.
    const hasAddedValuesByDistinctCVs = new WeakMap();

    /**
     * Gets a value indicating whether a column holds any value the data source didn't arrive with.
     */
    const columnHasAddedValues = (tabularData, columnIndex) => {

        const dictionary = tabularData.CompressionDictionary;

        if (!dictionary?.hasAppendedDataValues || !tabularData.IsColumnCompressed[columnIndex]) {
            return false;
        }

        if (dictionary.isEpochColumn(columnIndex)) return false;

        const distinctCVs = tabularData.getDistinctColumnCV(columnIndex);

        let hasAddedValues = hasAddedValuesByDistinctCVs.get(distinctCVs);

        if (hasAddedValues === undefined) {

            const sortedDictionarySize = dictionary.sortedDictionarySize;

            hasAddedValues = distinctCVs.some(value => value >= sortedDictionarySize);
            hasAddedValuesByDistinctCVs.set(distinctCVs, hasAddedValues);
        }

        return hasAddedValues;
    };

    /**
     * Gets a map of each of the given compressed values of a column to its place among them, in the
     * order the dictionary would have them in had it arrived with them all.
     */
    const getRanks = (tabularData, columnIndex, compressedValues) => {

        const decompressValue = tabularData.CompressionDictionary.decompressValue;

        const entries = Array.from(new Set(compressedValues)).map(compressedValue => ({
            compressedValue,
            value: decompressValue(compressedValue, columnIndex)
        }));

        entries.sort((a, b) => Ren.DataSourcesCompressAdapter.compareValues(a.value, b.value));

        const ranks = new Map();

        for (let i = 0; i < entries.length; i++) ranks.set(entries[i].compressedValue, i);

        return ranks;
    };

    return {
        columnHasAddedValues,
        getRanks
    };
})();
