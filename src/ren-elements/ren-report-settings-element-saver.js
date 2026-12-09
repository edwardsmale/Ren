/**
 * Saves a page's settings back to the endpoint that gave them, for a page whose
 * <ren-report-settings> element has an allow-save attribute, such as one that only embeds
 * visualisations, with no settings store of its own.  The settings are POSTed to the element's
 * src as JSON, just as a settings file holds them, for the endpoint to keep in place of what it
 * gave.  The page's root context menu offers it (see Ren.ReportWideContextMenu).
 */
Ren.ReportSettingsElementSaver = (() => {

    const FAILED_MESSAGE = "Failed to save report settings.";

    // Where the settings are saved: the src of the first <ren-report-settings> allowing it.
    let saveUrl = null;

    /**
     * Saves the settings to the given endpoint, unless they're already saved to another.
     */
    const allowSavingTo = (url) => {

        saveUrl ??= url;
    };

    /**
     * Gets a value indicating whether the page's settings can be saved to the endpoint that gave
     * them.
     */
    const canSave = () => !!saveUrl;

    /**
     * Saves the page's settings to the endpoint that gave them, saying whether it worked.
     */
    const save = async () => {

        if (!saveUrl) return;

        const url = saveUrl;

        let response;

        try {

            response = await Ren.FetchUtils.fetch(url, {
                method: "POST",
                headers: {
                    "Accept": "application/json",
                    "Content-Type": "application/json"
                },
                body: Ren.ReportSerializer.serializeReportSettings()
            });
        }
        catch (error) {

            Ren.DataSourceErrorPopup.show(url, error.message, FAILED_MESSAGE);
            return;
        }

        if (response.ok) {

            Ren.PopupSuccessMessage("Report settings saved", { centredYOffset: "-4rem" });
            return;
        }

        const errorDetails = await Ren.DataSourceErrorPopup.readErrorResponse(response);

        Ren.DataSourceErrorPopup.show(url, errorDetails, FAILED_MESSAGE);
    };

    return {
        allowSavingTo,
        canSave,
        save
    };
})();
