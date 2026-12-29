/**
 * Orders the values of a text column whose hint asks for it to be sorted alphabetically (see
 * Ren.DataSourceColumnHints), rather than by its values' character codes, which put "acme" after
 * "Zenith".  Values that differ only by case or accents have the same place, and a number within
 * the text counts as a number, so that "Track 9" comes before "Track 10".
 */
Ren.TabularData_AlphabeticalOrder = (() => {

    const { compare } = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

    // Held by the array of distinct values, which is replaced when the column's values change.
    const ranksByDistinctCVs = new WeakMap();

    const isAlphabetical = (tabularData, columnIndex) => {

        const columnModel = tabularData.ColumnModels[columnIndex];

        return !!columnModel?.SortsAlphabetically && columnModel.ColumnType === "String";
    };

    /**
     * Gets a map of each text to its place among them.
     */
    const getTextRanks = (texts) => {

        const sortedTexts = Array.from(new Set(texts)).sort(compare);
        const ranks = new Map();
        let rank = 0;

        for (let i = 0; i < sortedTexts.length; i++) {

            if (i > 0 && compare(sortedTexts[i - 1], sortedTexts[i]) !== 0) rank++;

            ranks.set(sortedTexts[i], rank);
        }

        return ranks;
    };

    /**
     * Gets a map of each of a column's compressed values to its place among them.
     */
    const getColumnRanks = (tabularData, columnIndex) => {

        const distinctCVs = tabularData.getDistinctColumnCV(columnIndex);

        let ranks = ranksByDistinctCVs.get(distinctCVs);

        if (!ranks) {

            const { decompressValue } = tabularData.CompressionDictionary;
            const getText = (compressedValue) =>
                String(decompressValue(compressedValue, columnIndex) ?? "");

            const textRanks = getTextRanks(distinctCVs.map(getText));

            ranks = new Map();

            for (let i = 0; i < distinctCVs.length; i++) {
                ranks.set(distinctCVs[i], textRanks.get(getText(distinctCVs[i])));
            }

            ranksByDistinctCVs.set(distinctCVs, ranks);
        }

        return ranks;
    };

    return {
        getColumnRanks,
        getTextRanks,
        isAlphabetical
    };
})();
