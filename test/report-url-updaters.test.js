describe("Report URL updaters", () => {

    let updateReportUrl;

    beforeEach(() => {

        updateReportUrl = jest.spyOn(Ren.ReportContextUrlUpdater, "updateReportUrl")
            .mockImplementation(() => {});
    });

    afterEach(() => {

        jest.restoreAllMocks();
    });

    const getUpdatedUrl = () => new URL(updateReportUrl.mock.calls[0][0], "http://localhost/");

    test("updateDateRange_ComparedDates_SetsAllFour", () => {

        const visualisation = { containingReportUrl: "/GardenSales?StartDate=2024-01-01&Plot=3" };

        Ren.DateSelectorDateUpdater.updateDateRange(
            visualisation,
            "2025-01-01",
            "2025-01-31",
            "2024-02-01",
            "2024-02-28"
        );

        const url = getUpdatedUrl();

        expect(url.pathname).toBe("/GardenSales");
        expect(Object.fromEntries(url.searchParams)).toEqual({
            StartDate: "2025-01-01",
            EndDate: "2025-01-31",
            CompareStartDate: "2024-02-01",
            CompareEndDate: "2024-02-28",
            Plot: "3"
        });
        expect(updateReportUrl.mock.calls[0][1]).toBe(visualisation);
    });

    test("updateDateRange_NoComparedDates_SetsTheTwo", () => {

        Ren.DateSelectorDateUpdater.updateDateRange(
            { containingReportUrl: "/GardenSales" },
            "2025-01-01",
            "2025-01-31"
        );

        expect(Object.fromEntries(getUpdatedUrl().searchParams))
            .toEqual({ StartDate: "2025-01-01", EndDate: "2025-01-31" });
    });

    test("updateParameter_AValue_SetsIt", () => {

        const visualisation = { containingReportUrl: "/GardenSales?Plot=3&Bed=2" };

        Ren.ParametersModuleParameterUpdater.updateParameter(visualisation, "Plot", "4");

        expect(getUpdatedUrl().pathname).toBe("/GardenSales");
        expect(Object.fromEntries(getUpdatedUrl().searchParams)).toEqual({ Plot: "4", Bed: "2" });
        expect(updateReportUrl.mock.calls[0][1]).toBe(visualisation);
    });

    test("clearParameter_AParameter_SameAsSettingItToNull", () => {

        const visualisation = { containingReportUrl: "/GardenSales?Plot=3&Bed=2" };

        Ren.ParametersModuleParameterUpdater.clearParameter(visualisation, "Plot");
        Ren.ParametersModuleParameterUpdater.updateParameter(visualisation, "Plot", null);

        expect(updateReportUrl.mock.calls[0][0]).toBe(updateReportUrl.mock.calls[1][0]);
        expect(getUpdatedUrl().searchParams.get("Bed")).toBe("2");
    });

    test("update_TrailingEncodedHash_Removed", () => {

        const visualisation = { containingReportUrl: "/GardenSales" };

        Ren.ParametersModuleParameterUpdater.updateParameter(visualisation, "Plot", "4#");
        Ren.DateSelectorDateUpdater.updateDateRange(visualisation, "2025-01-01", "2025-01-31#");

        expect(updateReportUrl.mock.calls[0][0].endsWith("Plot=4")).toBe(true);
        expect(updateReportUrl.mock.calls[1][0].endsWith("EndDate=2025-01-31")).toBe(true);
    });

    // Reloading the page would lose the embedded report.
    test("update_ReloadsPageInsideEmbeddedReport_UpdatesItsReportContext", () => {

        const visualisation = {
            containingReportUrl: "/GardenSales",
            reloadsPage: true,
            isInsideEmbeddedReport: true
        };

        Ren.ParametersModuleParameterUpdater.updateParameter(visualisation, "Plot", "4");
        Ren.DateSelectorDateUpdater.updateDateRange(visualisation, "2025-01-01", "2025-01-31");

        expect(updateReportUrl.mock.calls.length).toBe(2);
    });
});
