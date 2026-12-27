Ren.TextMeasurement = (() => {

    /**
     * Gets the room a grouping's aggregation symbol or label takes up beside a column's values.
     */
    const getAggregationIndicatorWidth = (
        tabularData,
        dataGroupingSettings,
        grouping,
        columnIndex,
        measureText) => {

        const columnIdOrHeading = tabularData.columnResolver.getColumnIdOrHeading(columnIndex);

        const mode = Ren.AggregationIndicator.resolveMode(
            grouping.columns?.[columnIdOrHeading],
            dataGroupingSettings.columnDefaults?.[columnIdOrHeading],
            dataGroupingSettings.layout
        );

        const indicator = Ren.AggregationIndicator.getIndicator(
            mode,
            grouping.getColumnAggregationType(columnIndex)
        );

        if (!indicator || !indicator.text) return 0;

        // The indicator is drawn smaller than the value text, with a gap between the two.
        return Math.ceil(measureText(indicator.text) * 0.8) + 6;
    };

    /**
     * Gets the width of a cell's formatted value, or 0 if it has none.
     */
    const measureCellValue = (formattedCellValue, measureText) => {

        if (!formattedCellValue) return 0;

        const width = measureText(formattedCellValue);

        // Add extra width for external links, as these have an icon.
        const isExternalLink = formattedCellValue.startsWith &&
            formattedCellValue.startsWith('<a') &&
            formattedCellValue.includes('target="_blank"');

        return isExternalLink ? width + 16 : width;
    };

    /**
     * Gets the greatest of the widths getWidth gives for the indexes below count.  Rather than all
     * of them, it takes the first 100, and then samples the rest.
     */
    const getWidestOfSample = (count, getWidth) => {

        const firstBatch = Math.min(100, count);
        const remaining = count - firstBatch;
        const sampleSize = 100;
        const stride = remaining > 0 ? Math.ceil(remaining / sampleSize) : 1;

        let widest = 0;

        for (let i = 0; i < count; i += i < firstBatch ? 1 : stride) {

            const width = getWidth(i);
            if (width > widest) widest = width;
        }

        return widest;
    };

    /**
     * Gets the width a column needs to show its heading and values in full.
     *
     * @param {object} [textMetrics] - How to measure the text (see Ren.DataGridTextMetrics).
     */
    const calculateColumnWidth = (
        tabularData,
        dataGroupingSettings,
        columnIndex,
        showColumnHeaderDownArrows,
        textMetrics) => {

        const { measureText, measureHeading, cellPadding } =
            textMetrics ?? Ren.DataGridTextMetrics.getDefaultTextMetrics();

        const columnModel = tabularData.ColumnModels[columnIndex];

        const columnFormat = columnModel.ColumnFormat;

        let columnWidth = measureHeading(columnModel.Heading);

        if (columnModel.Subheading) {
            columnWidth = Math.max(columnWidth, measureText(columnModel.Subheading));
        }

        const distinctColumnCVs = tabularData.getDistinctColumnCV(columnIndex);

        if (distinctColumnCVs && distinctColumnCVs.length) {

            if (columnFormat === Ren.SpreadsheetColumnFormatEnum.Boolean) {

                const nullFormattedValue = Ren.ValueFormatter.formatValueSimple(null, columnFormat);
                const trueFormattedValue = Ren.ValueFormatter.formatValueSimple(true, columnFormat);
                const falseFormattedValue = Ren.ValueFormatter.formatValueSimple(false, columnFormat);

                columnWidth = Math.max(
                    columnWidth,
                    measureText(nullFormattedValue),
                    measureText(trueFormattedValue),
                    measureText(falseFormattedValue)
                );
            }
            else if (Ren.SpreadsheetColumnFormatEnum.IsNumeric(columnFormat)) {

                // For columns containing numbers, just measure the values with largest magnitude
                // (as the minimum might be negative) and NULL.

                const nullFormattedValue = Ren.ValueFormatter.formatValueSimple(null, columnFormat);

                const maxValue = Ren.ArrayUtils.maxValue(distinctColumnCVs);

                const highestFormattedValue = Ren.ValueFormatter.formatValueSimple(
                    maxValue,
                    columnFormat
                );

                const minValue = Ren.ArrayUtils.minValue(distinctColumnCVs);

                const lowestFormattedValue = Ren.ValueFormatter.formatValueSimple(
                    minValue,
                    columnFormat
                );

                columnWidth = Math.max(
                    columnWidth,
                    measureText(nullFormattedValue),
                    measureText(highestFormattedValue),
                    measureText(lowestFormattedValue)
                );
            }
            else if (Ren.SpreadsheetColumnFormatEnum.IsDate(columnFormat)) {

                // Dates are generally similar in length, so measure a handful of dates plus NULL.

                const nullFormattedValue = Ren.ValueFormatter.formatValueSimple(null, columnFormat);

                const distinctColumnCVsArray = Array.from(distinctColumnCVs);
                const sampleSize = Math.min(10, distinctColumnCVsArray.length);

                let maxSampleDateWidth = measureText(nullFormattedValue);

                for (let i = 0; i < sampleSize; i++) {

                    const decompressedValue = tabularData.CompressionDictionary.decompressValue(
                        distinctColumnCVsArray[i],
                        columnIndex
                    );

                    const formattedDate = Ren.ValueFormatter.formatValueSimple(
                        decompressedValue,
                        columnFormat
                    );

                    const width = measureText(formattedDate);
                    if (width > maxSampleDateWidth) maxSampleDateWidth = width;
                }

                columnWidth = Math.max(columnWidth, maxSampleDateWidth);
            }
            else {

                const distinctColumnCVsArray = Array.from(distinctColumnCVs);

                const widestValue = getWidestOfSample(distinctColumnCVsArray.length, (i) => {

                    const cellValue = tabularData.CompressionDictionary.decompressValue(
                        distinctColumnCVsArray[i],
                        columnIndex
                    );

                    return cellValue
                        ? measureCellValue(
                            Ren.ValueFormatter.formatValueSimple(cellValue, columnFormat),
                            measureText
                        )
                        : 0;
                });

                columnWidth = Math.max(columnWidth, widestValue);
            }
        }

        // Traverse the group rows, since aggregated values can be longer than the leaf rows.
        const groupingsEntries = dataGroupingSettings.groupings.entries;
        const groupingsLength = groupingsEntries.length;

        for (let i = 0; i < groupingsLength; i++) {

            const grouping = groupingsEntries[i];

            const groups = grouping.groups();
            const groupEntries = Array.from(groups.values());

            // This only measures the group rows which have been rendered and therefore have
            // formattedRowValues populated.

            if (groupEntries.length === 0 || !groupEntries[0].formattedRowValues) continue;

            const indicatorWidth = getAggregationIndicatorWidth(
                tabularData,
                dataGroupingSettings,
                grouping,
                columnIndex,
                measureText
            );

            const widestValue = getWidestOfSample(groupEntries.length, (j) => {

                const width = measureCellValue(
                    groupEntries[j].formattedRowValues[columnIndex],
                    measureText
                );

                return width && width + indicatorWidth;
            });

            columnWidth = Math.max(columnWidth, widestValue);
        }

        if (columnWidth > 0) {

            columnWidth += cellPadding * 2 + 18;

            if (showColumnHeaderDownArrows) columnWidth += 12;
        }

        return columnWidth;
    };

    return {
        calculateColumnWidth
    };
})();
