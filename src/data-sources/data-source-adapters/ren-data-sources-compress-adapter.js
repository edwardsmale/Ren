Ren.DataSourcesCompressAdapter = (() => {

    /**
     * Compares two values into the order a compression dictionary holds them in: the NULL sentinel,
     * then nulls, then everything else ordinally as strings, with undefined last.
     */
    const compareValues = (a, b) => {

        const rankA = getRank(a);
        const rankB = getRank(b);

        if (rankA !== rankB) return rankA - rankB;
        if (rankA !== 2) return 0;

        const textA = typeof a === "string" ? a : String(a);
        const textB = typeof b === "string" ? b : String(b);

        return textA < textB ? -1 : (textA > textB ? 1 : 0);
    };

    const getRank = (value) => {

        if (value === Ren.NullSentinel) return 0;
        if (value === null) return 1;

        return value === undefined ? 3 : 2;
    };

    /**
     * Compresses the string and date values in the row models.
     * This code is equivalent to the code in TabularDataSetCollectionCompressor.cs.
     */
    const compress = (rowModels, isColumnCompressed, uniqueStrings) => {

        const dictionary = Array.from(uniqueStrings);
        dictionary.sort(compareValues);

        // Create a map that maps the string values to their dictionary index.
        const dictionaryMap = new Map();

        for (let i = 0; i < dictionary.length; i++) {

            dictionaryMap.set(dictionary[i], i);
        }

        // Replace the string values in the compressed columns with their dictionary index.
        for (let i = 0; i < rowModels.length; i++) {

            const rowModel = rowModels[i];

            for (let j = 0; j < rowModel.CV.length; j++) {

                if (isColumnCompressed[j]) {

                    rowModel.CV[j] = dictionaryMap.get(rowModel.CV[j]);
                }
            }
        }

        return dictionary;
    };

    return {
        compareValues,
        compress
    };
})();
