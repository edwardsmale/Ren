Ren.WordCloud_ColumnDetector = (() => {

    /**
     * Detects the word and count columns: the first non-numeric column and the first numeric one.
     * Without a numeric column the auto row count is the counts, so a column of words is sized by
     * how often each repeats.
     */
    const detectColumns = (inputData, visualisation, tabularData, columnResolver) => {

        if (!inputData || inputData.length === 0) return "No data available to detect columns";

        const DetectionColumns = Ren.VisualisationDetectionColumns;

        const { columns, countColumn } = DetectionColumns.getDetectionColumns(
            inputData,
            visualisation.selectedColumns,
            tabularData,
            columnResolver
        );

        const { textColumns, numberColumns } =
            DetectionColumns.splitTextAndNumberColumns(inputData, columns);

        let wordHeading = textColumns[0] ?? null;
        let countHeading = numberColumns[0] ?? null;

        // Numbers alone: the first column is taken as the words.
        if (!wordHeading && columns.length > 0) {

            wordHeading = columns[0];
            countHeading = columns.length > 1 ? columns[1] : null;
        }

        countHeading = countHeading || countColumn;

        if (!wordHeading) return "Could not find a column for words";
        if (!countHeading) return "Could not find a numeric column for counts";

        return {
            wordHeading,
            countHeading
        };
    };

    return {
        detectColumns
    };
})();
