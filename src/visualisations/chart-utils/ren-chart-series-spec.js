/**
 * Provides functionality to create series specifications for charts.
 */
Ren.ChartSeriesSpec = (() => {

    // The class of a bar's path, which charts colour and find bars by.
    const BAR_CLASS = "ren-data-series__bar";

    /**
     * Creates a series specification object for a chart.
     */
    const createSeriesSpec = (props, data, mainValueFn, crossValueFn) => {

        const seriesSpec = {
            props,
            data,
            mainValueFn,
            crossValueFn
        };

        return seriesSpec;
    };

    return {
        BAR_CLASS,
        createSeriesSpec
    };
})();
