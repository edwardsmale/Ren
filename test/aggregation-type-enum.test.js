describe("Ren.AggregationTypeEnum", () => {

    const getNames = (predicate) => {

        const { Names, Values } = Ren.AggregationTypeEnum;

        return Names.filter((_name, index) => predicate(Values[index]));
    };

    test("IsOrdered_EachType_TrueOfThoseOrderedByWithRespectTo", () => {

        expect(getNames(Ren.AggregationTypeEnum.IsOrdered)).toEqual(["First", "Last", "Median"]);
    });

    test("HasSingleResult_EachType_TrueOfThoseGivingOneValue", () => {

        expect(getNames(Ren.AggregationTypeEnum.HasSingleResult)).toEqual([
            "Sum",
            "Average",
            "Count",
            "CountDistinct",
            "Min",
            "Max",
            "MostCommon",
            "First",
            "Last",
            "Median"
        ]);
    });

    test.each([[null], [undefined], ["First"], ["18"]])("Predicates_%s_False", (value) => {

        expect(Ren.AggregationTypeEnum.IsOrdered(value)).toBe(false);
        expect(Ren.AggregationTypeEnum.HasSingleResult(value)).toBe(false);
    });
});
