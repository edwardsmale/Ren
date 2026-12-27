/**
 * A visualisation module that applies a format function to each row of data and renders the result
 * as HTML, or shows the elements its row renderer gives instead. The rows, keyed by heading, may be
 * given in place of the tabular data, by a visualisation that makes its own.
 */
Ren.CreateFormatFunctionContentModule = (() => {

    const getRowHtml = (visualisation, data) => {

        const formatFunction = Ren.ArrayUtils.ensureArray(Ren.FormatFunctions.createFunction(
            { name: visualisation.formatFunction },
            Ren.ReportInputParameters.getInputParameters(visualisation.containingReport)
        ));

        return data.map(row => Ren.ValueFormatter.formatValue(
            "",
            Object.keys(row).length,
            Ren.SpreadsheetColumnFormatEnum.General,
            formatFunction,
            row
        ));
    };

    /**
     * Gets each row's element from the named row renderer, with null for a row without one.
     */
    const getRowElements = (rowRendererName, data) => {

        const renderer = Ren.RowRenderers.getRenderer(rowRendererName);

        return data.map((rowVals, rowIndex) =>
            renderer ? Ren.RowRenderers.renderElement(renderer, { rowVals, rowIndex }) : null);
    };

    /**
     * Gets a fragment of the rows' elements, leaving out the rows without one.
     */
    const toFragment = (elements) => {

        const fragment = document.createDocumentFragment();

        for (let i = 0; i < elements.length; i++) {
            if (elements[i] !== null) fragment.appendChild(elements[i]);
        }

        return fragment;
    };

    const createModule = (tabularData, visualisation, rows) => {

        const data = rows ?? Ren.TabularDataAdapter_Array.getDataArray(
            tabularData,
            visualisation,
            null,
            false,
            false,
            undefined,
            undefined,
            true // Key values by heading too, so format functions can read columns that carry a
                 // ColumnId.
        );

        const module = document.createElement("div");
        module.classList.add("ren-format-function-content-module");

        Ren.HtmlUtils.addClass(module, visualisation.moduleCssClass);

        // Each row's HTML, or with a row renderer, its element.
        const usesRowRenderer = !!visualisation.rowRenderer;
        const results = usesRowRenderer
            ? getRowElements(visualisation.rowRenderer, data)
            : getRowHtml(visualisation, data);

        const joinHtml = (rowResults) => usesRowRenderer ? "" : rowResults.join("");

        const n = visualisation.collapsedRowCount;
        const useShowMore = n && data.length > n * 2;

        if (useShowMore) {

            const hiddenCount = data.length - n * 2;
            const firstResults = results.slice(0, n);
            const middleResults = results.slice(n, data.length - n);
            const lastResults = results.slice(data.length - n);

            Ren.HtmlUtils.setHTML(module,
                joinHtml(firstResults) +
                `<div class="ren-format-function-content-module__show-more">` +
                    `<div class="ren-format-function-content-module__show-more-arrow ren-format-function-content-module__show-more-arrow--up">&#9650;</div>` +
                    `<a class="ren-format-function-content-module__show-more-link" href="javascript:void(0)">${hiddenCount} more</a>` +
                    `<div class="ren-format-function-content-module__show-more-arrow ren-format-function-content-module__show-more-arrow--down">&#9660;</div>` +
                `</div>` +
                `<div class="ren-format-function-content-module__hidden-rows" style="display: none">${joinHtml(middleResults)}</div>` +
                joinHtml(lastResults)
            );

            const showMore = module.querySelector(".ren-format-function-content-module__show-more");
            const hiddenRows = module.querySelector(".ren-format-function-content-module__hidden-rows");

            if (usesRowRenderer) {

                showMore.before(toFragment(firstResults));
                hiddenRows.append(toFragment(middleResults));
                hiddenRows.after(toFragment(lastResults));
            }

            module.querySelector(".ren-format-function-content-module__show-more-link")
                .addEventListener("click", (e) => {

                    e.preventDefault();
                    hiddenRows.style.display = "contents";
                    showMore.style.display = "none";
                });

        }
        else if (usesRowRenderer) {

            module.append(toFragment(results));
        }
        else {

            Ren.HtmlUtils.setHTML(module, joinHtml(results));
        }

        // Collapsing counts the module's laid-out rows, so it only makes sense for a grid whose
        // children are all cards - not one already broken up by the show-more markup above.
        if (visualisation.collapsedGridRowCount && !useShowMore) {

            Ren.GridRowCollapser.apply(module, visualisation.collapsedGridRowCount);
        }

        if (visualisation.maxHeight && !visualisation.fillAvailableSpace) {

            module.style.maxHeight = visualisation.maxHeight;
            module.style.overflowY = "auto";
        }

        if (visualisation.initialMaxHeight) {

            module.dataset.initialMaxHeight = visualisation.initialMaxHeight;
        }

        Ren.FnUtils.defer(() => {

            Ren.PopupReports.setupPopupReports();
        });

        return {
            element: module
        };
    };

    return createModule;
})();
