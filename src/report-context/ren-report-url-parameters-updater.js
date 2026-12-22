/**
 * Sets parameters in the URL of the report a visualisation is in, refreshing either the whole page
 * or just the report context.
 */
Ren.ReportUrlParametersUpdater = (() => {

    /**
     * Sets the given parameters, an object of their values by name.  A null value removes one.
     */
    const updateParameters = (visualisation, parameters) => {

        const url = Ren.UrlUtils.makeSiteRelativeUrl(visualisation.containingReportUrl);

        // Retain any settingsName and isPreset parameters.
        let newUrl = Ren.UrlUtils.mergeCurrentQueryStringSettingsParametersIntoUrl(url);

        newUrl = Ren.UrlUtils.upsertAllQueryParameters(newUrl, parameters);
        newUrl = Ren.TextUtils.removeTrailing(newUrl, "%23"); // Remove trailing encoded hash.

        // Reloading the page would lose an embedded report, so only its report context reloads.
        if (visualisation.reloadsPage && !visualisation.isInsideEmbeddedReport) {

            location.href = newUrl;
        }
        else {

            Ren.ReportContextUrlUpdater.updateReportUrl(newUrl, visualisation);
        }
    };

    return {
        updateParameters
    };
})();
