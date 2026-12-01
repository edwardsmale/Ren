/**
 * Shows a window with a preview of each chart suggested for a selection (see
 * Ren.DateValueChart_ChartSuggestions), so the user can pick the one that looks right.  Up to three
 * are shown side by side, and more in a grid, which grows and shrinks with the window.  A chart
 * with many bars or points across its x axis, or drawn as several side by side, such as a pie per
 * year, is previewed two or three columns wide.  Clicking a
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

    // The width a chart needs for each bar or point across its x axis, so that their labels fit,
    // and for its value axis, and the most columns its preview spans to give it that.
    const WIDTH_PER_X_AXIS_POINT = 24;
    const VALUE_AXIS_WIDTH = 60;
    const MAX_PREVIEW_SPAN = 3;

    // The width a picked chart's window opens at, as a new chart's does, unless its preview was
    // wider.
    const CHART_WIDTH = 640;

    /**
     * Gets the number of columns a suggested chart's preview spans (see
     * Ren.DateValueChart_ChartSuggestions), up to MAX_PREVIEW_SPAN: one for each of the charts it
     * is drawn as side by side, or enough for each bar or point across its x axis to have
     * WIDTH_PER_X_AXIS_POINT.
     */
    const getPreviewSpan = (suggestion) => {

        const chartCount = suggestion.chartSettings?.multiChartMaxCount;

        if (chartCount > 1) return Math.min(MAX_PREVIEW_SPAN, chartCount);

        if (!suggestion.xAxisPointCount) return 1;

        const width = VALUE_AXIS_WIDTH + suggestion.xAxisPointCount * WIDTH_PER_X_AXIS_POINT;

        return Math.min(MAX_PREVIEW_SPAN, Math.max(1, Math.ceil(width / (PREVIEW_WIDTH + GAP))));
    };

    // Up to three columns side by side, and more in a grid as near square as it can be, and as
    // many as the widest preview spans.
    const getPreferredColumns = (spans) => {

        const cellCount = spans.reduce((total, span) => total + span, 0);

        return Math.max(
            cellCount <= MAX_PREVIEWS_IN_A_ROW ? cellCount : Math.ceil(Math.sqrt(cellCount)),
            ...spans
        );
    };

    /**
     * Gets the number of rows the previews, spanning the given numbers of columns, take in a grid
     * of the given number of columns, each put in the first place it fits, as the grid's dense
     * flow puts them.  A preview spans no more than all the columns.
     */
    const countRows = (spans, columns) => {

        const rows = [];

        spans.forEach(span => {

            const width = Math.min(span, columns);

            for (let row = 0; ; row++) {

                if (row === rows.length) rows.push(new Array(columns).fill(false));

                const cells = rows[row];
                const start = cells.findIndex((_, column) => column + width <= columns
                    && cells.slice(column, column + width).every(taken => !taken));

                if (start >= 0) {

                    cells.fill(true, start, start + width);
                    break;
                }
            }
        });

        return rows.length;
    };

    /**
     * Gets the number of columns and rows of previews, a column's width, and the window's width
     * and height, for charts whose previews span the given numbers of columns: up to three
     * columns side by side, and more in a grid that is as near square as it can be.  The
     * previews are narrowed to fit the given space, and put in fewer columns where they would be
     * too narrow.  The window scrolls where the rows don't fit in it.
     */
    const getLayout = (spans, availableWidth, availableHeight) => {

        const getPreviewWidth = (columns) =>
            Math.min(PREVIEW_WIDTH, Math.floor((availableWidth - GAP) / columns - GAP));

        let columns = getPreferredColumns(spans);

        while (columns > 1 && getPreviewWidth(columns) < MIN_PREVIEW_WIDTH) columns--;

        columns = Math.max(1, columns);

        const previewWidth = Math.max(MIN_PREVIEW_WIDTH, getPreviewWidth(columns));
        const rows = countRows(spans, columns);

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
     * Gets the number of columns of previews, a column's width, and the previews' height, that
     * fill the window's content, of the given size, as it is resized: as many columns as it
     * opened with, or fewer where they would be narrower than MIN_PREVIEW_WIDTH, and rows that
     * share its height, or scroll where they would be shorter than MIN_PREVIEW_HEIGHT.
     */
    const getGridLayout = (spans, contentWidth, contentHeight) => {

        const getPreviewWidth = (columns) => Math.floor((contentWidth - GAP) / columns - GAP);

        let columns = getPreferredColumns(spans);

        while (columns > 1 && getPreviewWidth(columns) < MIN_PREVIEW_WIDTH) columns--;

        columns = Math.max(1, columns);

        const rows = countRows(spans, columns);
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

        const spans = suggestions.map(getPreviewSpan);

        const layout = getLayout(
            spans,
            window.innerWidth * 0.9,
            window.innerHeight * 0.85
        );

        const choiceElements = [];
        const previewElements = [];
        let popupWindow = null;
        let resizeObserver = null;
        let resizeFrame = null;
        let applyGridLayout = null;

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

            applyGridLayout = () => {

                const gridLayout = getGridLayout(
                    spans,
                    contentContainer.clientWidth,
                    contentContainer.clientHeight
                );

                grid.style.gridTemplateColumns =
                    "repeat(" + gridLayout.columns + ", minmax(0, 1fr))";
                grid.style.gridAutoRows = (CAPTION_HEIGHT + gridLayout.previewHeight) + "px";

                choiceElements.forEach((choiceElement, index) => {

                    choiceElement.style.gridColumn =
                        "span " + Math.min(spans[index], gridLayout.columns);
                });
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

            // The grid is laid out again in the next frame rather than here, as laying it out can
            // show or hide the window's scrollbar, so resizing the content it is observing; a
            // resize observer doing that is in a loop, which the browser reports as an error.
            resizeObserver = new ResizeObserver(() => {

                if (resizeFrame !== null) cancelAnimationFrame(resizeFrame);

                resizeFrame = requestAnimationFrame(() => {

                    resizeFrame = null;
                    applyGridLayout();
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
                choiceElements.push(choiceElement);
                previewElements.push(preview);
            });

            contentContainer.appendChild(grid);
        };

        popupWindow = Ren.PopupWindow(
            "ren-chart-browser-window",
            renderContent,
            "Suggested charts",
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

        // Drawn once the window is on the page, and its grid laid out to fit it, so each preview is
        // sized to its place in it.
        applyGridLayout?.();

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
        getPreviewSpan,
        getLayout,
        getGridLayout,
        getChartSize,
        show
    };
})();
