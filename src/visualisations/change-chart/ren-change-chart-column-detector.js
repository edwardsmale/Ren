Ren.ChangeChart_ColumnDetector = (() => {

    /**
     * Detects the label, before and after columns: the first shown text column, and the first two
     * shown number columns.
     */
    const detectColumns = (inputData, visualisation, tabularData, columnResolver) => {

        const DetectionColumns = Ren.VisualisationDetectionColumns;

        const { columns } = DetectionColumns.getDetectionColumns(
            inputData,
            visualisation.selectedColumns,
            tabularData,
            columnResolver
        );

        const { textColumns, numberColumns } =
            DetectionColumns.splitTextAndNumberColumns(inputData, columns);

        return {
            labelHeading: textColumns[0] ?? null,
            beforeHeading: numberColumns[0] ?? null,
            afterHeading: numberColumns[1] ?? null
        };
    };

    return {
        detectColumns
    };
})();
