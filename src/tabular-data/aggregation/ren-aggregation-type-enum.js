/**
 * Copy of AggregationTypeEnum in the C# code.
 */
Ren.AggregationTypeEnum = Ren.DefineEnum({
    Sum: 0,
    Average: 1,
    Count: 2,
    CountDistinct: 3,
    Min: 4,
    Max: 5,
    Concatenate: 6,
    MostCommon: 7,
    DistinctValues: 8,
    DistinctValuesWithCounts: 9,
    NoTotal: 10,
    SingleValuesOnly: 11,
    SingleValueOrPlaceholder: 12,
    ExpandIcon: 13,
    ExpandIconAlways: 14,
    DistinctValuesIncludingEmpty: 15,
    DistinctValuesIncludingEmptyWithCounts: 16,
    ConcatenateIncludingEmpty: 17,
    First: 18,
    Last: 19,
    Median: 20
}, {

    // The aggregation types that read the "with respect to" column as an ordering, rather than as a
    // column to deduplicate rows by.
    IsOrdered: (value) => {

        return value === Ren.AggregationTypeEnum.First
            || value === Ren.AggregationTypeEnum.Last
            || value === Ren.AggregationTypeEnum.Median;
    },

    // The aggregation types that make one value of a group's data rows, such as their sum.
    HasSingleResult: (value) => {

        return value === Ren.AggregationTypeEnum.Sum
            || value === Ren.AggregationTypeEnum.Average
            || value === Ren.AggregationTypeEnum.Count
            || value === Ren.AggregationTypeEnum.CountDistinct
            || value === Ren.AggregationTypeEnum.Min
            || value === Ren.AggregationTypeEnum.Max
            || value === Ren.AggregationTypeEnum.MostCommon
            || Ren.AggregationTypeEnum.IsOrdered(value);
    }
});
