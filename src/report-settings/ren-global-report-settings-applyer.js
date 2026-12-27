/**
 * Applies global report settings such as raiseReport by managing dynamic stylesheets.
 */
Ren.GlobalReportSettingsApplyer = (() => {

    let stylesheet;

    // Shown in place of the pageBackground setting while a change to it is being previewed.
    let previewedPageBackground = null;

    const createStylesheet = () => {

        if (stylesheet) return;

        stylesheet = Ren.DynamicStylesheets.setupDynamicStylesheet("", "global-report-settings");
    };

    const applyGlobalReportSettings = () => {

        const settings = Ren.GlobalReportSettingsCollection.getAllGlobalSettings();

        const styles = [];

        const showReportHeader = Ren.GlobalReportSettingsCollection.getShowReportHeader();

        // A Home page preview sits below the page's own controls, so raising it would overlap them.
        // Without the header, the report already starts at the top of the page.
        if (settings.raiseReport && showReportHeader && !Ren.UrlContext.onHomePage()) {

            styles.push(".ren-web-report--on-page { margin-top: -2.5rem; }");
        }

        if (!showReportHeader) {

            styles.push(".ren-report-header-module { display: none; }");
        }

        // On the Home page the page is Ren's own, around a preview of the report.
        if (!Ren.UrlContext.onHomePage()) {

            styles.push(...Ren.PageBackground.getStyles(
                previewedPageBackground || settings.pageBackground
            ));
        }

        createStylesheet();

        stylesheet.updateIfChanged(styles);
    };

    /**
     * Shows the page with a background without changing its pageBackground setting, until this is
     * called with null.
     */
    const previewPageBackground = (pageBackground) => {

        previewedPageBackground = Ren.PageBackground.normalise(pageBackground);
        applyGlobalReportSettings();
    };

    Ren.whenDocumentReady(() => {

        createStylesheet();
    });

    Ren.Messages.Requests.applyDeserialisedGlobalReportSettings.handle(() => {

        applyGlobalReportSettings();
    });

    // A downloaded report's images are only read once its page has loaded.
    Ren.Messages.Events.pageLoaded.handleOnce(() => {

        if (Ren.UrlContext.isDownloadedReport()) applyGlobalReportSettings();
    });

    return {
        previewPageBackground
    };
})();
