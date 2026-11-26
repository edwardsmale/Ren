describe("Ren.VisualisationTypes type name aliases", () => {

    test("getByTypeName_OldChartName_FindsChart", () => {

        const type = Ren.VisualisationTypes.getByTypeName("DateValueChart");

        expect(type.visualisationTypeName).toBe("Chart");
        expect(type.tagName).toBe("ren-chart");
    });

    test("getByTagName_OldChartElement_NotFound", () => {

        expect(Ren.VisualisationTypes.getByTagName("ren-date-value-chart")).toBeUndefined();
        expect(Ren.VisualisationTypes.tagNames).not.toContain("ren-date-value-chart");
    });

    test("normaliseTypeName_OldChartName_RenamedWithDefaultSettingsGroup", () => {

        const visualisation = {
            visualisationTypeName: "DateValueChart",
            visualisationSettingsGroup: "DateValueChart-None"
        };

        Ren.VisualisationTypes.normaliseTypeName(visualisation);

        expect(visualisation.visualisationTypeName).toBe("Chart");
        expect(visualisation.visualisationSettingsGroup).toBe("Chart-None");
    });

    test("normaliseTypeName_OwnSettingsGroup_Kept", () => {

        const visualisation = {
            visualisationTypeName: "DateValueChart",
            visualisationSettingsGroup: "Shared charts"
        };

        Ren.VisualisationTypes.normaliseTypeName(visualisation);

        expect(visualisation.visualisationSettingsGroup).toBe("Shared charts");
    });

    test("normaliseTypeName_CurrentName_Unchanged", () => {

        const visualisation = { visualisationTypeName: "GridSet" };

        Ren.VisualisationTypes.normaliseTypeName(visualisation);

        expect(visualisation.visualisationTypeName).toBe("GridSet");
    });

    test("addFromReportSettings_KeyWithOldChartName_FoundUnderNewName", () => {

        Ren.ReportSettings_VisualisationPropertiesCollection.addFromReportSettings({
            visualisationProperties: {
                "DateValueChart alias-test.sql 2": { showLegend: false },
                "DateValueChartElementId": { showLegend: true }
            }
        });

        const collection = Ren.ReportSettings_VisualisationPropertiesCollection;

        expect(collection.getProperties("Chart alias-test.sql 2")).toEqual({ showLegend: false });
        expect(collection.getProperties("DateValueChartElementId")).toEqual({ showLegend: true });
    });
});
