/**
 * Converts an array of objects, one per row, into a Ren tabular data set collection.  The columns'
 * types are inferred from their values, unless the array comes with hints that say otherwise:
 *
 *   { "columns": [{ "name": "Price", "format": "currency" }], "rows": [{ "Price": 1.5 }, ...] }
 *
 * where a column with no hint needn't be listed.  See Ren.DataSourceColumnHints.
 * With a "rowKey" too, naming the column that says which row is which, the rows can be changed
 * later by Ren.DataSources.setRows and the like.
 */
Ren.DataSourcesAdapter_ArrayOfObjects = (() => {

    /**
     * Gets a value indicating whether a parsed response is an array of objects, on its own or with
     * column hints.
     */
    const isArrayOfObjects = (parsedJson) => {

        if (Array.isArray(parsedJson)) return true;

        if (!parsedJson || !Array.isArray(parsedJson.rows)) return false;
        if (!Array.isArray(parsedJson.columns) && !parsedJson.rowKey) return false;

        if (parsedJson.rows.length === 0) return !!parsedJson.rowKey;

        const firstRow = parsedJson.rows[0];

        return !!firstRow && typeof firstRow === "object" && !Array.isArray(firstRow);
    };

    /**
     * Converts a parsed response that isArrayOfObjects into a Ren tabular data set collection.
     */
    const adaptResponse = (parsedJson, dataSourceUri, tabularDataTitle) => {

        if (Array.isArray(parsedJson)) {
            return adaptArrayOfObjects(parsedJson, dataSourceUri, tabularDataTitle);
        }

        const columns = Ren.DataSourceColumnHints.read(parsedJson.columns ?? []);
        const rowKey = parsedJson.rowKey;
        const hasRowKey = rowKey !== undefined && rowKey !== null;

        // Rows can be added later where there's a row key, so there may be none to begin with.
        const collection = adaptArrayOfObjects(
            parsedJson.rows,
            dataSourceUri,
            tabularDataTitle,
            columns.hints,
            hasRowKey ? columns.names : undefined
        );

        if (collection && hasRowKey) {

            setRowKey(collection, rowKey, columns.hints);
        }

        return collection;
    };

    /**
     * Records which column holds the rows' keys, along with what's needed to convert the values
     * given later as the ones here have been.
     */
    const setRowKey = (collection, rowKey, columnHints) => {

        const tabularData = collection.TabularDataSets[0].TabularDatas[0];
        const columnModels = tabularData.ColumnModels;
        const columnIndex = columnModels.findIndex(c => c.ColumnId === rowKey);

        if (columnIndex < 1) throw new Error(`The row key column "${rowKey}" isn't in the rows.`);

        tabularData.KeyedRows = {
            keyColumnIndex: columnIndex,
            columns: columnModels.map((columnModel, index) => ({
                name: columnModel.ColumnId,
                columnType: columnModel.ColumnType,
                isHinted: index > 0 && !!columnHints[columnModel.ColumnId]?.columnType
            }))
        };

        const isCompressed = tabularData.IsColumnCompressed[columnIndex];

        // Throws where a key is empty or repeated.
        Ren.TabularDataRowModels.createIndexByKey(tabularData.RowModels.map(({ CV }) =>
            isCompressed ? collection.CompressionDictionary[CV[columnIndex]] : CV[columnIndex]
        ));
    };

    /**
     * Converts a value to what its column holds before being compressed.
     *
     * @param {object} column - The column's { name, columnType, isHinted }, isHinted being whether
     *     its type was given rather than inferred.
     */
    const convertValue = (value, column) => {

        if (column.isHinted) {

            value = Ren.DataSourceColumnHints.convertValue(value, column.columnType, column.name);

            // An empty value in a hinted date column stays empty.
            if (isEmptyValue(value)) return value;
        }

        if (column.columnType === "Date/Time") {

            return Ren.DateUtils.formatAsSortableUtcDateTime(
                Ren.DateUtils.parseDateTimeUniversal(value)
            );
        }

        if (column.columnType === "Date") {
            return Ren.DateUtils.formatAsSortableDate(Ren.DateUtils.parseDateTimeUniversal(value));
        }

        return value;
    };

    const isEmptyValue = (value) => value === null || value === "";

    /**
     * Converts an array of objects to a Ren tabular data set collection.  The column hints, by
     * column name, are optional, as are the column names, which give an empty array its columns.
     * Without them an empty array has none, so gives null.
     */
    const adaptArrayOfObjects = (
        arrayOfObjects,
        dataSourceUri,
        tabularDataTitle,
        columnHints,
        columnNames) => {

        if (!Array.isArray(arrayOfObjects)) return null;
        if (arrayOfObjects.length === 0 && !columnNames) return null;

        if (arrayOfObjects.length > 0) validateArrayOfObjects(arrayOfObjects);

        const columnHeadings = arrayOfObjects.length > 0
            ? Object.keys(arrayOfObjects[0])
            : columnNames.slice();

        if (columnHints) validateColumnHints(columnHints, columnHeadings);

        columnHeadings.unshift("__Count"); // Add a count column.

        const columnModels = [];

        const uniqueCompressibleValues = new Set();

        const isColumnCompressed = [];
        const isHintedColumnIndex = [];

        for (let i = 0; i < columnHeadings.length; i++) {

            const columnHeading = columnHeadings[i];

            const columnModel = {
                Heading: columnHeading,
                ColumnId: columnHeading,
                ColumnIdOrHeading: columnHeading,
                Visible: true,
                AggregationType: Ren.AggregationTypeEnum.NoTotal
            };

            const hint = i > 0 && columnHints ? columnHints[columnHeading] : undefined;

            if (hint && hint.heading) columnModel.Heading = hint.heading;
            if (hint && hint.sortsAlphabetically) columnModel.SortsAlphabetically = true;

            if (i === 0) {

                // Add the automatic count column.
                columnModel.ColumnFormat = Ren.SpreadsheetColumnFormatEnum.Number;
                columnModel.AggregationType = Ren.AggregationTypeEnum.Sum;
                columnModel.ColumnType = "Number";
                columnModel.Heading = "Count";
                columnModel.Visible = false;
            }
            else if (hint && hint.columnType) {

                columnModel.ColumnType = hint.columnType;
                columnModel.ColumnFormat = hint.columnFormat;
                isHintedColumnIndex[i] = true;

                if (hint.columnType !== "Number") isColumnCompressed[i] = true;
            }
            else {

                let nonEmptyValues = arrayOfObjects
                    .map(row => row[columnHeading])
                    .filter(value => value !== null && value !== "");

                if (!nonEmptyValues.length) {

                    columnModel.ColumnFormat = Ren.SpreadsheetColumnFormatEnum.Number;
                    columnModel.ColumnType = "Number";
                }
                else {

                    if (Ren.ArrayUtils.isArrayOfNumericStrings(nonEmptyValues)) {

                        nonEmptyValues = nonEmptyValues.map(value => parseFloat(value));
                    }

                    const isNumberColumn = Ren.ArrayUtils.isArrayOfNumbers(nonEmptyValues);

                    if (isNumberColumn) {

                        const isIntColumn = nonEmptyValues.every(value => Number.isInteger(value));

                        const isIdColumn =
                            isIntColumn &&
                            columnHeading.endsWith("Id") &&
                            nonEmptyValues.every(value => value > 0);

                        columnModel.ColumnType = "Number";

                        if (isIdColumn) {
                            columnModel.ColumnFormat = Ren.SpreadsheetColumnFormatEnum.Id;
                        }
                        else if (isIntColumn) {

                            columnModel.ColumnFormat = Ren.SpreadsheetColumnFormatEnum.Integer;
                        }
                        else {

                            columnModel.ColumnFormat = Ren.SpreadsheetColumnFormatEnum.Number;
                        }
                    }
                    else {

                        const dateValues = nonEmptyValues
                            .map(value => Ren.DateUtils.parseDateTimeUniversal(value, true))
                            .filter(date => date !== null);

                        if (dateValues.length === nonEmptyValues.length) {

                            // All values are dates or date/times.

                            if (dateValues.every(value => Ren.DateUtils.isDateOnly(value))) {

                                columnModel.ColumnFormat = Ren.SpreadsheetColumnFormatEnum.Date;
                                columnModel.ColumnType = "Date";
                            }
                            else {

                                columnModel.ColumnFormat = Ren.SpreadsheetColumnFormatEnum.DateTime;
                                columnModel.ColumnType = "Date/Time";
                            }
                        }
                        else {

                            columnModel.ColumnFormat = Ren.SpreadsheetColumnFormatEnum.General;
                            columnModel.ColumnType = "String";
                        }

                        isColumnCompressed[i] = true;
                    }
                }
            }

            columnModels.push(columnModel);
        }

        const columns = columnModels.map((columnModel, index) => ({
            name: columnHeadings[index],
            columnType: columnModel.ColumnType,
            isHinted: !!isHintedColumnIndex[index]
        }));

        const rowModels = arrayOfObjects.map(row => {

            const cv = [];

            for (let i = 0; i < columnHeadings.length; i++) {

                const columnHeading = columnHeadings[i];

                if (i === 0) {

                    cv.push(1); // Count column, which is always 1.
                }
                else {

                    const value = convertValue(row[columnHeading], columns[i]);

                    cv.push(value);

                    // An empty value in a hinted column is left out of the dictionary.
                    if (isColumnCompressed[i] && !(columns[i].isHinted && isEmptyValue(value))) {

                        uniqueCompressibleValues.add(value);
                    }
                }
            }

            return { CV: cv };
        });

        const dictionary = Ren.DataSourcesCompressAdapter.compress(
            rowModels,
            isColumnCompressed,
            uniqueCompressibleValues
        );

        const tabularData = {
            IsColumnCompressed: isColumnCompressed,
            ColumnModels: columnModels,
            RowModels: rowModels,
            Title: tabularDataTitle
        };

        // Currently, only one tabular data instance is supported by the adapter.
        const tabularDataSets = [{
            TabularDatas: [tabularData],
            Title: tabularDataTitle
        }];

        const tabularDataSetCollection = {
            IsVirtualDataSource: true,
            DataSourceUri: dataSourceUri,
            TabularDataSets: tabularDataSets,
            CompressionDictionary: dictionary
        };

        return tabularDataSetCollection;
    };

    /**
     * Checks that every column hinted at is one of the objects' keys; throws an error if not.
     */
    const validateColumnHints = (columnHints, columnHeadings) => {

        const hintedNames = Object.keys(columnHints);

        for (let index = 0; index < hintedNames.length; index++) {

            if (columnHeadings.indexOf(hintedNames[index]) === -1) {
                throw new Error(`The column "${hintedNames[index]}" isn't in the rows.`);
            }
        }
    };

    /**
     * Checks that the objects in the array all have the same keys; throws an error if they do not.
     */
    const validateArrayOfObjects = (arrayOfObjects) => {

        const columnHeadings = Object.keys(arrayOfObjects[0]);

        columnHeadings.sort();

        const columnHeadingsConcatenated = columnHeadings.join("|");

        for (let i = 1; i < arrayOfObjects.length; i++) {

            const headings = Object.keys(arrayOfObjects[i]);

            headings.sort();

            const headingsConcatenated = headings.join("|");

            if (headingsConcatenated !== columnHeadingsConcatenated) {

                throw new Error("The objects in the array do not have the same keys.");
            }
        }
    };

    return {
        adaptArrayOfObjects,
        adaptResponse,
        convertValue,
        isArrayOfObjects
    };
})();
