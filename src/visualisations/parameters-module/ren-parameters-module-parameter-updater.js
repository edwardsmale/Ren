/**
* Updates the report URL (either refreshing the whole page or just a single report context) when
* the setting in a report parameters module is changed.
*/
Ren.ParametersModuleParameterUpdater = (() => {

    const updateParameter = (visualisation, key, value) => {

        Ren.ReportUrlParametersUpdater.updateParameters(visualisation, { [key]: value });
    };

    const clearParameter = (visualisation, key) => {

        updateParameter(visualisation, key, null);
    };

    return {
        updateParameter,
        clearParameter
    };
})();
