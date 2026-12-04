/**
 * Checks a report's settings against the minRenVersion they may name: the earliest version of Ren
 * the report is known to work with.  A report that names none works with any.  One that names a
 * later version than this Ren's is still shown, with a warning that it may not work properly.
 */
Ren.ReportSettings_MinRenVersion = (() => {

    // The versions already warned about, so that reading the settings again doesn't warn again.
    const versionsWarnedAbout = new Set();

    /**
     * Gets a version's major, minor and patch numbers, or null where it doesn't start with them.
     * Anything after them, such as a development build's "+dev.7b75f12", is ignored.
     */
    const parseVersion = (version) => {

        const match = /^\s*(\d+)\.(\d+)\.(\d+)/.exec(String(version));

        return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
    };

    /**
     * Gets a value indicating whether a version is at least the minimum version.  A version that
     * can't be read is taken to be compatible, as there's no telling otherwise.
     */
    const isAtLeast = (version, minVersion) => {

        const parsedVersion = parseVersion(version);
        const parsedMinVersion = parseVersion(minVersion);

        if (!parsedVersion || !parsedMinVersion) return true;

        for (let i = 0; i < 3; i++) {

            if (parsedVersion[i] !== parsedMinVersion[i]) {
                return parsedVersion[i] > parsedMinVersion[i];
            }
        }

        return true;
    };

    const warn = (minRenVersion) => {

        if (versionsWarnedAbout.has(minRenVersion)) return;

        versionsWarnedAbout.add(minRenVersion);

        // Once the page has finished applying the settings, as the report is still shown.
        setTimeout(() => {

            Ren.PopupMessage(
                `This report expects Ren ${Ren.HtmlUtils.escapeHtml(minRenVersion)} or later, ` +
                `but this page uses Ren ${Ren.HtmlUtils.escapeHtml(Ren.version)}, so the ` +
                "report may not work properly.",
                Ren.PopupMessageTypeEnum.SuccessWithWarning,
                {
                    title: "Newer version of Ren expected",
                    warningTriangle: true,
                    closeWhenFocusLost: false
                }
            );

        }, 0);
    };

    /**
     * Warns where the settings name a later minRenVersion than this Ren's.  Where they are the
     * page's own settings, rather than a popup report's, also keeps their minRenVersion, or its
     * absence, to be saved with them.
     */
    const apply = (reportSettings, isForPage) => {

        if (!reportSettings) return;

        const minRenVersion = reportSettings.minRenVersion;

        if (isForPage) {
            Ren.GlobalReportSettingsCollection.setMinRenVersion(minRenVersion);
        }

        if (minRenVersion == null || minRenVersion === "") return;

        if (!parseVersion(minRenVersion)) {

            Ren.GlobalErrorHandler.logError(
                `The report settings' minRenVersion "${minRenVersion}" isn't a version such as ` +
                "\"2.0.1\", so it's ignored."
            );

            return;
        }

        if (!isAtLeast(Ren.version, minRenVersion)) {

            warn(String(minRenVersion));
        }
    };

    return {
        apply,
        isAtLeast
    };
})();
