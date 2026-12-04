/**
 * Report settings may name a minRenVersion: the earliest version of Ren the report is known to
 * work with.  A later one than this Ren's is warned about, and the report is shown anyway.
 */
describe("Ren.ReportSettings_MinRenVersion", () => {

    let popupMessageSpy;

    beforeEach(() => {

        jest.useFakeTimers();
        popupMessageSpy = jest.spyOn(Ren, "PopupMessage").mockImplementation(() => { });
        jest.spyOn(console, "error").mockImplementation(() => { });
    });

    afterEach(() => {

        jest.useRealTimers();
        jest.restoreAllMocks();
        Ren.GlobalReportSettingsCollection.setMinRenVersion(null);
    });

    // A version this Ren is not yet at, whatever the build's version.
    const getLaterVersion = (offset) => {

        const [major] = Ren.version.split(".").map(Number);

        return `${major + 1}.0.${offset}`;
    };

    test("version_IsSetByTheBuild", () => {

        expect(Ren.version).toMatch(/^\d+\.\d+\.\d+/);
    });

    test.each([
        ["2.0.1", "2.0.1", true],
        ["2.0.2", "2.0.1", true],
        ["2.1.0", "2.0.9", true],
        ["10.0.0", "9.9.9", true],
        ["2.0.1+dev.7b75f12.dirty", "2.0.1", true],
        ["2.0.0", "2.0.1", false],
        ["1.9.9", "2.0.0", false],
        ["2.0.1+dev.7b75f12", "2.0.2", false]
    ])("isAtLeast_%s_Minimum%s_%s", (version, minVersion, expected) => {

        expect(Ren.ReportSettings_MinRenVersion.isAtLeast(version, minVersion)).toBe(expected);
    });

    test("apply_NoMinRenVersion_NoWarning", () => {

        Ren.ReportSettings_MinRenVersion.apply({ settingsVersion: "Fox" }, true);
        jest.runAllTimers();

        expect(popupMessageSpy).not.toHaveBeenCalled();
    });

    test("apply_MinRenVersionThisVersion_NoWarning", () => {

        Ren.ReportSettings_MinRenVersion.apply({ minRenVersion: Ren.version }, true);
        jest.runAllTimers();

        expect(popupMessageSpy).not.toHaveBeenCalled();
    });

    test("apply_LaterMinRenVersion_WarnsNamingIt", () => {

        const minRenVersion = getLaterVersion(1);

        Ren.ReportSettings_MinRenVersion.apply({ minRenVersion }, true);
        jest.runAllTimers();

        expect(popupMessageSpy).toHaveBeenCalledTimes(1);
        expect(popupMessageSpy.mock.calls[0][0]).toContain(`expects Ren ${minRenVersion}`);
        expect(popupMessageSpy.mock.calls[0][0]).toContain("may not work properly");
    });

    test("apply_SameLaterMinRenVersionTwice_WarnsOnce", () => {

        const minRenVersion = getLaterVersion(2);

        Ren.ReportSettings_MinRenVersion.apply({ minRenVersion }, true);
        Ren.ReportSettings_MinRenVersion.apply({ minRenVersion }, true);
        jest.runAllTimers();

        expect(popupMessageSpy).toHaveBeenCalledTimes(1);
    });

    test("apply_NotAVersion_NoWarning", () => {

        Ren.ReportSettings_MinRenVersion.apply({ minRenVersion: "soon" }, true);
        jest.runAllTimers();

        expect(popupMessageSpy).not.toHaveBeenCalled();
    });

    test("apply_ForPage_KeptForSaving", () => {

        Ren.ReportSettings_MinRenVersion.apply({ minRenVersion: "1.0.0" }, true);

        expect(Ren.GlobalReportSettingsCollection.getAllGlobalSettings().minRenVersion)
            .toBe("1.0.0");
    });

    test("apply_ForPageWithNone_KeptOneCleared", () => {

        Ren.ReportSettings_MinRenVersion.apply({ minRenVersion: "1.0.0" }, true);
        Ren.ReportSettings_MinRenVersion.apply({}, true);

        expect(Ren.GlobalReportSettingsCollection.getAllGlobalSettings())
            .not.toHaveProperty("minRenVersion");
    });

    test("apply_NotForPage_NotKept", () => {

        Ren.ReportSettings_MinRenVersion.apply({ minRenVersion: "1.0.0" }, false);

        expect(Ren.GlobalReportSettingsCollection.getAllGlobalSettings())
            .not.toHaveProperty("minRenVersion");
    });
});
