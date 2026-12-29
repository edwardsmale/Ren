/**
 * Gives a new data grid its settings: those it had when it was last in the page, or else those
 * saved in the report settings, or else the defaults.
 */
Ren.DataGridInitialSettings = (() => {

    /**
     * @param {string} gridStateGroup - The grid's own, which can differ from its visualisation's.
     * @param {boolean} hasTransformers - Whether transformers may have changed the columns that the
     *     saved grid state was written for, which is then left alone.
     */
    const applyGridState = (
        gridStateApplyer,
        existingGridState,
        gridStateGroup,
        gridStateTabs,
        dataTabIndex,
        hasTransformers) => {

        if (existingGridState) {

            gridStateApplyer.applyDeserializedGridState(existingGridState, true);
            return;
        }

        // Used by editor page previews.
        const staticGridState = hasTransformers
            ? null
            : Ren.ReportSettings_GridStateCollection.getClonedGridState(
                gridStateGroup,
                null, // variationName
                gridStateTabs,
                dataTabIndex
            );

        if (staticGridState) {

            gridStateApplyer.applyDeserializedGridState(staticGridState);
            return;
        }

        Ren.GridStateInitialiser.initialiseGridState(
            gridStateGroup,
            gridStateApplyer,
            gridStateTabs,
            dataTabIndex
        );
    };

    const applyDataGroupingSettings = (
        visualisation,
        dataGroupingSettingsApplyer,
        existingDataGroupingSettings,
        dataGroupingSettingsGroup,
        dataGroupingSettingsTabs,
        dataTabIndex) => {

        const settings = existingDataGroupingSettings ??
            Ren.ReportSettings_DataGroupingSettingsCollection.getClonedDataGroupingSettings(
                dataGroupingSettingsGroup,
                null, // variationName
                dataGroupingSettingsTabs,
                dataTabIndex
            );

        if (settings) {

            dataGroupingSettingsApplyer.applyDataGroupingSettings(settings);
            return;
        }

        Ren.DataGroupingSettingsInitialiser.initialiseDataGroupingSettings(
            visualisation,
            dataGroupingSettingsApplyer,
            dataGroupingSettingsGroup,
            dataGroupingSettingsTabs,
            dataTabIndex
        );
    };

    return {
        applyDataGroupingSettings,
        applyGridState
    };
})();
