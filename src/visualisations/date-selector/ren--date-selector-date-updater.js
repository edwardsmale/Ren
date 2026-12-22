/**
 * Updates the report URL (either refreshing the whole page or just a single report context) when
 * the selected date range is changed.
 */
Ren.DateSelectorDateUpdater = (() => {

    const updateDateRange = (visualisation, startDate, endDate, compareStartDate, compareEndDate) => {

        const parameters = { StartDate: startDate, EndDate: endDate };

        if (compareStartDate && compareEndDate) {

            parameters.CompareStartDate = compareStartDate;
            parameters.CompareEndDate = compareEndDate;
        }

        Ren.ReportUrlParametersUpdater.updateParameters(visualisation, parameters);
    };

    return {
        updateDateRange
    };
})();
