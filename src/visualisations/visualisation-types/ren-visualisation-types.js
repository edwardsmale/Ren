/**
 * Contains a list of objects detailing the various types of visualisation that can be created.
 */
Ren.VisualisationTypes = (() => {

    const selfClosingTagNames = [
        "ren-chart",
        "ren-data-source",
        "ren-date-range-summary",
        "ren-date-selector",
        "ren-default-dates",
        "ren-embedded-report",
        "ren-filter-module",
        "ren-format-function-content-module",
        "ren-grid",
        "ren-key-value-grid",
        "ren-paging-bar",
        "ren-parameter",
        "ren-parameter-option",
        "ren-parameters-module",
        "ren-stat-bar",
        "ren-uploaded-files-module",
        "ren-word-cloud"
    ];

    const nestedTagNames = {
        "ren-parameters-module": [
            "ren-parameter"
        ],
        "ren-parameter": [
            "ren-parameter-option"
        ]
    };

    // These ren-* elements contain HTML elements as a way of specifying input.
    const htmlContainingTagNames = [
        "ren-content-module",
        "ren-expandable-module",
        "ren-filters-bar",
        "ren-html-content",
        "ren-mind-map",
        "ren-pre",
        "ren-tabbed-module"
    ];

    /**
     * Specify the visualisation types and their properties.
     */
    const types = [
        Ren.VisualisationTypes_Calendar,
        Ren.VisualisationTypes_ContentModule,
        Ren.VisualisationTypes_DataGridVariationsWindow,
        Ren.VisualisationTypes_DataGroupingSettingsEditor,
        Ren.VisualisationTypes_DataSource,
        Ren.VisualisationTypes_DateRangeSummary,
        Ren.VisualisationTypes_DateSelector,
        Ren.VisualisationTypes_DateValueChart,
        Ren.VisualisationTypes_DefaultDates,
        Ren.VisualisationTypes_EmbeddedReport,
        Ren.VisualisationTypes_ExpandableModule,
        Ren.VisualisationTypes_FilterModule,
        Ren.VisualisationTypes_FiltersBar,
        Ren.VisualisationTypes_FindWindow,
        Ren.VisualisationTypes_FormatFunctionContentModule,
        Ren.VisualisationTypes_GridSet,
        Ren.VisualisationTypes_HtmlContent,
        Ren.VisualisationTypes_KeyValueGrid,
        Ren.VisualisationTypes_LinkTile,
        Ren.VisualisationTypes_MindMap,
        Ren.VisualisationTypes_PagingBar,
        Ren.VisualisationTypes_ParametersModule,
        Ren.VisualisationTypes_Pre,
        Ren.VisualisationTypes_StatBar,
        Ren.VisualisationTypes_TaskBoard,
        Ren.VisualisationTypes_TaskLane,
        Ren.VisualisationTypes_TaskTile,
        Ren.VisualisationTypes_TileGroup,
        Ren.VisualisationTypes_UploadedFilesModule,
        Ren.VisualisationTypes_LoadSaveReportSettingsWindow,
        Ren.VisualisationTypes_JsonReportSettingsEditor,
        Ren.VisualisationTypes_Preview,
        Ren.VisualisationTypes_WordCloud,
        Ren.VisualisationTypes_ChangeChart,
        Ren.VisualisationTypes_TabbedModule
    ];

    const commonOptions = {};
    const commonDefaults = {};

    for (let i = 0; i < Ren.VisualisationTypes_CommonOptions.length; i++) {
        Object.assign(commonOptions, Ren.VisualisationTypes_CommonOptions[i]);
    }

    for (let i = 0; i < Ren.VisualisationTypes_CommonDefaultOptions.length; i++) {
        Object.assign(commonDefaults, Ren.VisualisationTypes_CommonDefaultOptions[i]);
    }

    const prepareType = (type) => {

        type.availableOptions = Object.assign({}, commonOptions, type.availableOptions);
        type.defaultOptions = Object.assign({}, commonDefaults, type.defaultOptions);
        type.synchronisedOptions = type.synchronisedOptions || {};

        // Gets a value indicating whether the type offers the "Effects..." menu item.  Effects are
        // only applied to elements with Ren.VisualisationEffects.EFFECTS_APPLY_CLASS_NAME, so a
        // type setting this must add that class to its elements.
        type.supportsEffects = type.supportsEffects === true;

        // Gets a value indicating whether the type offers focus mode (see
        // Ren.VisualisationFocusMode), shown by a button at the top-right of the visualisation.
        type.supportsFocusMode = type.supportsFocusMode === true;

        // Gets a value indicating whether the type can be resized on the page in edit mode (see
        // Ren.VisualisationResize).
        type.supportsResizing = type.supportsResizing === true;

        // How the type is offered on the page's "Create" menu, for a type whose visualisations
        // need no data source or anything else to be given them: { text, getOptions }, text being
        // the menu item's and getOptions, if given, giving the options a new one starts with.
        // Null for a type that can't be created on its own.
        type.standaloneCreation = type.standaloneCreation ?? null;
    };

    types.forEach(prepareType);

    // The names types once had, which saved settings and hosts may still use.  Only the type name
    // is kept on: a type's old element names are not read.
    const typeNameAliases = {
        DateValueChart: "Chart"
    };

    /**
     * Gets the name a type now goes by, from the one given or a name it once had.
     */
    const getCanonicalTypeName = (typeName) =>
        Object.prototype.hasOwnProperty.call(typeNameAliases, typeName)
            ? typeNameAliases[typeName]
            : typeName;

    /**
     * Renames a visualisation read from saved settings or made by a host whose type is given by a
     * name the type once had, along with the settings group its type shares by default.
     */
    const normaliseTypeName = (visualisation) => {

        if (!visualisation) return;

        const typeName = visualisation.visualisationTypeName;
        const canonicalTypeName = getCanonicalTypeName(typeName);

        if (canonicalTypeName === typeName) return;

        visualisation.visualisationTypeName = canonicalTypeName;

        if (visualisation.visualisationSettingsGroup === typeName + "-None") {

            visualisation.visualisationSettingsGroup = canonicalTypeName + "-None";
        }
    };

    const getByTagName = (tagName) => types.find(type => type.tagName === tagName.toLowerCase());

    const getByTypeName = (typeName) => {

        const canonicalTypeName = getCanonicalTypeName(typeName);

        return types.find(type => type.visualisationTypeName === canonicalTypeName);
    };

    // The host's own defaults for a type, by its visualisationTypeName, kept apart from the type
    // itself, which may be registered after them.
    const registeredDefaultsByTypeName = {};

    const getRegisteredDefaults = (typeName) =>
        registeredDefaultsByTypeName[getCanonicalTypeName(typeName)] || {};

    Ren.Extensions.handle("visualisationDefaults", (registration) => {

        const typeName = getCanonicalTypeName(registration.typeName);

        registeredDefaultsByTypeName[typeName] = Object.assign(
            {},
            registeredDefaultsByTypeName[typeName],
            registration.defaults
        );
    });

    const tagNames = Array.from(Object.values(types).map(type => type.tagName));

    // The page can be painted before the scanifier replaces its <ren-*> elements, so they're
    // hidden until then rather than flashing their unstyled headings and text.
    // In the head, since this runs before the body exists.
    const unscannedElementsStylesheet = document.createElement("style");

    const updateUnscannedElementsStylesheet = () => {

        unscannedElementsStylesheet.textContent = tagNames.join(",") + " { opacity: 0; }";
    };

    updateUnscannedElementsStylesheet();

    document.head.appendChild(unscannedElementsStylesheet);

    // The tag name lists are added to in place, since they're exported.
    Ren.Extensions.handle("visualisationType", (registration) => {

        const type = registration.type;
        const tagOptions = registration.tagOptions;

        prepareType(type);
        types.push(type);
        tagNames.push(type.tagName);

        if (tagOptions.selfClosing) selfClosingTagNames.push(type.tagName);

        if (tagOptions.htmlContaining) htmlContainingTagNames.push(type.tagName);

        if (tagOptions.nestedTagNames) nestedTagNames[type.tagName] = tagOptions.nestedTagNames;

        updateUnscannedElementsStylesheet();
    });

    /**
     * Gets the types whose visualisations can be created on their own, from the page's "Create"
     * menu (see standaloneCreation).
     */
    const getStandaloneTypes = () => types.filter(type => type.standaloneCreation);

    return {
        getCanonicalTypeName,
        normaliseTypeName,
        getByTagName,
        getByTypeName,
        getRegisteredDefaults,
        getStandaloneTypes,
        tagNames,
        selfClosingTagNames,
        nestedTagNames,
        htmlContainingTagNames
    };
})();
