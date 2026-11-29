/**
 * Shows a window with a preview of each chart suggested for a selection (see
 * Ren.DateValueChart_ChartSuggestions), so the user can pick the one that looks right.  Up to three
 * are shown side by side, and more in a grid, which grows and shrinks with the window.  Clicking a
 * preview closes the window and creates that chart, and its focus mode button shows it full screen
 * first.
 */
Ren.DateValueChart_ChartBrowser = (() => {

    // A preview's width at most when the window opens, and at least where it can be narrowed to
    // fit the window's row, and its height when the window opens, and at least once resized.
    const PREVIEW_WIDTH = 400;
    const MIN_PREVIEW_WIDTH = 300;
    const PREVIEW_HEIGHT = 260;
    const MIN_PREVIEW_HEIGHT = 180;

    // The height of a preview's caption, and the space around and between the previews.
    const CAPTION_HEIGHT = 28;
    const GAP = 12;

    // The height of the window's title bar, which its height leaves out.
    const TITLE_BAR_HEIGHT = 24;

    const MAX_PREVIEWS_IN_A_ROW = 3;

    // The width a picked chart's window opens at, as a new chart's does, unless its preview was
    // wider.
    const CHART_WIDTH = 640;

    const getPreferredColumns = (choiceCount) => choiceCount <= MAX_PREVIEWS_IN_A_ROW
        ? choiceCount
        : Math.ceil(Math.sqrt(choiceCount));

    /**
     * Gets the number of columns and rows of previews, their width, and the window's width and
     * height, for the given number of charts: up to three side by side, and more in a grid that
     * is as near square as it can be.  The previews are narrowed to fit the given space, and put
     * in fewer columns where they would be too narrow.  The window scrolls where the rows don't
     * fit in it.
     */
    const getLayout = (choiceCount, availableWidth, availableHeight) => {

        const getPreviewWidth = (columns) =>
            Math.min(PREVIEW_WIDTH, Math.floor((availableWidth - GAP) / columns - GAP));

        let columns = getPreferredColumns(choiceCount);

        while (columns > 1 && getPreviewWidth(columns) < MIN_PREVIEW_WIDTH) columns--;

        columns = Math.max(1, columns);

        const previewWidth = Math.max(MIN_PREVIEW_WIDTH, getPreviewWidth(columns));
        const rows = Math.ceil(choiceCount / columns);

        const width = GAP + columns * (previewWidth + GAP);

        const contentHeight = GAP + rows * (CAPTION_HEIGHT + PREVIEW_HEIGHT + GAP);
        const height = Math.min(contentHeight, availableHeight - TITLE_BAR_HEIGHT);

        return {
            columns,
            rows,
            previewWidth,
            width,
            height,
            scrolls: height < contentHeight
        };
    };

    /**
     * Gets the number of columns of previews, and their width and height, that fill the window's
     * content, of the given size, as it is resized: as many columns as it opened with, or fewer
     * where they would be narrower than MIN_PREVIEW_WIDTH, and rows that share its height, or
     * scroll where they would be shorter than MIN_PREVIEW_HEIGHT.
     */
    const getGridLayout = (choiceCount, contentWidth, contentHeight) => {

        const getPreviewWidth = (columns) => Math.floor((contentWidth - GAP) / columns - GAP);

        let columns = getPreferredColumns(choiceCount);

        while (columns > 1 && getPreviewWidth(columns) < MIN_PREVIEW_WIDTH) columns--;

        columns = Math.max(1, columns);

        const rows = Math.ceil(choiceCount / columns);
        const rowHeight = Math.floor((contentHeight - GAP) / rows - GAP);

        return {
            columns,
            previewWidth: Math.max(0, getPreviewWidth(columns)),
            previewHeight: Math.max(MIN_PREVIEW_HEIGHT, rowHeight - CAPTION_HEIGHT)
        };
    };

    /**
     * Gets the width and height of a picked chart's window, which has its preview's aspect ratio:
     * at least CHART_WIDTH wide, but narrowed where it would be taller than the given height.
     */
    const getChartSize = (previewWidth, previewHeight, availableHeight) => {

        if (!previewWidth || !previewHeight) return null;

        const width = Math.max(CHART_WIDTH, previewWidth);
        const scale = Math.min(1, availableHeight / (width * previewHeight / previewWidth));

        return {
            width: Math.round(width * scale),
            height: Math.round(width * scale * previewHeight / previewWidth)
        };
    };

    /**
     * Shows the window.  createChart(suggestion, visualisationOptions) creates the chart for one
     * of the suggestions, with the further settings given (see Ren.CreateDateValueChartCreator):
     * the window has it drawn into a preview, and, once one is picked, as a chart of its own.
     */
    const show = (suggestions, createChart) => {

        const layout = getLayout(
            suggestions.length,
            window.innerWidth * 0.9,
            window.innerHeight * 0.85
        );

        const previewElements = [];
        let popupWindow = null;
        let resizeObserver = null;
        let resizeFrame = null;

        const pick = (suggestion, preview) => {

            // Measured before the previews go.
            const chartSize = getChartSize(
                preview.clientWidth,
                preview.clientHeight,
                window.innerHeight * 0.85 - TITLE_BAR_HEIGHT
            );

            // The previews are destroyed first, so the chart picked takes the settings group the
            // first of them held.
            popupWindow?.closeWindow();

            createChart(suggestion, chartSize
                ? { popupWidth: chartSize.width, popupHeight: chartSize.height }
                : {});
        };

        const renderContent = (contentContainer) => {

            const grid = Ren.HtmlUtils.create("div")._addClass("ren-chart-browser");

            grid.style.gap = GAP + "px";
            grid.style.padding = GAP + "px";

            // Fills the window, so the grid can be fitted to it as it is resized.
            contentContainer.style.height = "100%";
            contentContainer.style.boxSizing = "border-box";

            const applyGridLayout = () => {

                const gridLayout = getGridLayout(
                    suggestions.length,
                    contentContainer.clientWidth,
                    contentContainer.clientHeight
                );

                grid.style.gridTemplateColumns =
                    "repeat(" + gridLayout.columns + ", minmax(0, 1fr))";
                grid.style.gridAutoRows = (CAPTION_HEIGHT + gridLayout.previewHeight) + "px";
            };

            // Each chart is told its preview's new size, once the browser has laid the grid out,
            // as the window's own resizing tells only charts it holds directly.  One shown in focus
            // mode is elsewhere meanwhile.
            const notifyPreviewsResized = () => previewElements.forEach(preview => {

                const element = preview.querySelector(":scope > .ren-visualisation");

                if (!element || !preview.clientWidth) return;

                Ren.Messages.Events.visualisationContainerResize.notify(
                    Ren.HtmlUtils.getGuidClassName(element, "ren-visualisation-"),
                    preview.clientWidth,
                    preview.clientHeight
                );
            });

            resizeObserver = new ResizeObserver(() => {

                applyGridLayout();

                if (resizeFrame !== null) cancelAnimationFrame(resizeFrame);

                resizeFrame = requestAnimationFrame(() => {

                    resizeFrame = null;
                    notifyPreviewsResized();
                });
            });

            resizeObserver.observe(contentContainer);

            suggestions.forEach(suggestion => {

                const choiceElement = Ren.HtmlUtils.create("div")
                    ._addClass("ren-chart-browser__choice")
                    ._addClass("qa-ren-chart-browser-choice");

                choiceElement.title = "Creates this chart";

                const caption = Ren.HtmlUtils.create("div")._addClass("ren-chart-browser__caption");

                // In full, as a narrow preview's caption is cut short.
                caption.title = suggestion.chartTypeName + ": " + suggestion.title;

                caption._append(Ren.HtmlUtils.create("span")
                    ._addClass("ren-chart-browser__chart-type")
                    ._text(suggestion.chartTypeName));

                caption._append(Ren.HtmlUtils.create("span")
                    ._addClass("ren-chart-browser__column")
                    ._text(suggestion.title));

                const preview = Ren.HtmlUtils.create("div")._addClass("ren-chart-browser__preview");

                choiceElement._append(caption);
                choiceElement._append(preview);

                choiceElement.addEventListener("click", () => pick(suggestion, preview));

                grid._append(choiceElement);
                previewElements.push(preview);
            });

            contentContainer.appendChild(grid);
        };

        popupWindow = Ren.PopupWindow(
            "ren-chart-browser-window",
            renderContent,
            "Charts",
            {
                width: layout.width,
                height: layout.height,
                centred: true,
                verticalScrollbar: true,
                horizontalScrollbar: false,
                onClosing: () => {

                    resizeObserver?.disconnect();

                    if (resizeFrame !== null) cancelAnimationFrame(resizeFrame);
                }
            }
        );

        // Drawn once the window is on the page, so each preview is sized to its place in it.
        suggestions.forEach((suggestion, index) => createChart(suggestion, {
            isPopup: false,
            targetElement: previewElements[index],

            // Titles its focus mode window.
            popupTitle: suggestion.chartTypeName + ": " + suggestion.title,
            excludeFromSerialization: true,
            showLegend: false,
            showHoverValues: false,
            showHoverDateLine: false,
            enableCrossFiltering: false
        }));
    };

    return {
        getLayout,
        getGridLayout,
        getChartSize,
        show
    };
})();
