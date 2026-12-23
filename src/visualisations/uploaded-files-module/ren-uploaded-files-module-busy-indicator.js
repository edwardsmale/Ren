/**
 * The uploaded files module's spinner, shown to the right of its buttons from when files are
 * uploaded or data is pasted until the visualisations using them have been redrawn.
 */
Ren.UploadedFilesModuleBusyIndicator = () => {

    const element = Ren.HtmlTemplateFunctions.reifyHtmlTemplate(
        "UploadedFilesModuleBusySpinner",
        {}
    );

    // More than one upload can be under way at once.
    let runCount = 0;

    const update = () => {

        element.hidden = runCount === 0;
    };

    /**
     * Shows the spinner until the promise has settled and the page has caught up with its result.
     */
    const showUntilDone = (promise) => {

        runCount++;
        update();

        promise.finally(() => Ren.PageActivity.whenSettled(() => {

            runCount--;
            update();
        }));
    };

    update();

    return {
        element,
        showUntilDone
    };
};
