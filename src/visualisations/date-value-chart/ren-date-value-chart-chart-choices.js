/**
 * Works out the charts a set of selected columns can be drawn as: across the dates of a date
 * column, as a bar chart across a column of categories, or as a histogram of a column of
 * numbers.  There may be several of each type but the first, one for each column it could be
 * drawn across.  The grid's Create menu offers them, and the chart's Chart type menu offers the
 * columns each type can be drawn across.
 */
Ren.DateValueChart_ChartChoices = (() => {

    /**
     * Gets a value indicating whether a column's values are categories, which can be drawn across
     * or can split or subdivide the data: dates and quantities such as revenue can't, having too
     * many values to tell apart, though true/false values, enums and IDs can.
     */
    const isCategoryFormat = (columnFormat) => {

        const formats = Ren.SpreadsheetColumnFormatEnum;

        if (formats.IsDate(columnFormat)) return false;

        return columnFormat === formats.Boolean || !formats.IsArithmetic(columnFormat);
    };

    /**
     * Gets a value indicating whether a chart can be drawn across a column as the given x axis
     * type: as a bar chart, a column of categories that isn't one of valueColumns; as a histogram,
     * a column of numbers that is.  valueColumns are the columns holding numbers, or the chart's
     * values, by ID or heading.
     */
    const isXColumn = (columnModel, xAxisType, valueColumns) => {

        if (!columnModel || Ren.DateValueChart_InputColumns.isInternalColumn(columnModel)) {
            return false;
        }

        const isValueColumn = valueColumns.indexOf(columnModel.ColumnIdOrHeading) !== -1;

        return Ren.DateValueChart_SlotAxis.isHistogramType(xAxisType)
            ? !isCategoryFormat(columnModel.ColumnFormat) && isValueColumn
            : isCategoryFormat(columnModel.ColumnFormat) && !isValueColumn;
    };

    /**
     * Gets the charts the selected columns can be drawn as, each { xAxisType, columnKey, heading },
     * in the order they are offered: across dateColumnKey's dates, where it is given, then a bar
     * chart across each selected column of categories, then a histogram of each selected column
     * of numbers.  columnModels are the data's columns, and valueColumns those holding numbers.
     */
    const getChartChoices = (columnModels, selectedColumns, valueColumns, dateColumnKey) => {

        const XAxisType = Ren.DateValueChart_SlotAxis.XAxisType;
        const choices = [];
        const selectedModels = [];

        for (let i = 0; i < (selectedColumns ?? []).length; i++) {

            const columnModel = columnModels.find(model =>
                model.ColumnIdOrHeading === selectedColumns[i]);

            if (columnModel && selectedModels.indexOf(columnModel) === -1) {
                selectedModels.push(columnModel);
            }
        }

        const findHeading = (columnKey) =>
            selectedModels.find(model => model.ColumnIdOrHeading === columnKey)?.Heading
                ?? columnKey;

        if (dateColumnKey != null) {

            choices.push({
                xAxisType: XAxisType.Date,
                columnKey: dateColumnKey,
                heading: findHeading(dateColumnKey)
            });
        }

        [XAxisType.Category, XAxisType.Number].forEach(xAxisType => {

            for (let i = 0; i < selectedModels.length; i++) {

                const columnModel = selectedModels[i];

                if (columnModel.ColumnIdOrHeading === dateColumnKey) continue;
                if (!isXColumn(columnModel, xAxisType, valueColumns)) continue;

                choices.push({
                    xAxisType,
                    columnKey: columnModel.ColumnIdOrHeading,
                    heading: columnModel.Heading
                });
            }
        });

        return choices;
    };

    /**
     * Gets the charts the selected columns of a grid's data can be drawn as (see
     * getChartChoices), the columns holding numbers being found from its rows.
     */
    const getChartChoicesForData = (tabularData, selectedColumns, dateColumnKey) => {

        if (!tabularData?.ColumnModels) return [];

        return getChartChoices(
            tabularData.ColumnModels,
            selectedColumns,
            Ren.DateValueChart_InputColumns.getValueColumns(tabularData),
            dateColumnKey
        );
    };

    return {
        isCategoryFormat,
        isXColumn,
        getChartChoices,
        getChartChoicesForData
    };
})();
