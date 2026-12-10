/**
 * Renders a lane of a task board: its heading, and a cell for each of the board's columns, each
 * one a slot of task tiles (see Ren.VisualisationContainers).  A tile goes in the cell its
 * containerSlot names by the column's ID.  The heading is edited in place, by double-clicking it
 * or from its context menu.  The lane is collapsed and expanded by the [-] or [+] after its heading
 * or from the heading's context menu; collapsed, its cells are hidden, and the lane's summary,
 * HTML set from the same menu, is shown across the columns in their place.
 */
Ren.CreateTaskLane = (_tabularData, visualisation) => {

    const COLLAPSED_CLASS_NAME = "ren-task-lane--collapsed";

    const element = Ren.HtmlTemplateFunctions.reifyHtmlTemplate("TaskLane", {});

    const headingElement = element.querySelector(".js-ren-task-lane-heading");
    const headingTextElement = element.querySelector(".js-ren-task-lane-heading-text");
    const toggleElement = element.querySelector(".js-ren-task-lane-toggle");
    const summaryElement = element.querySelector(".js-ren-task-lane-summary");

    const board = Ren.VisualisationContainers.getContainer(visualisation);
    const columns = board?.columns ?? [];

    // Downloaded reports cannot save their settings back, so there would be nothing to keep an
    // edit.
    const isEditable = !Ren.UrlContext.isDownloadedReport();

    if (visualisation.moduleCssClass) {

        const cssClasses = visualisation.moduleCssClass.split(" ");

        for (let index = 0; index < cssClasses.length; index++) {

            if (cssClasses[index]) element.classList.add(cssClasses[index]);
        }
    }

    const showHeading = () => {

        headingTextElement.textContent = visualisation.heading ?? "";
    };

    const stopEditingHeading = (isCommitted) => {

        if (!headingTextElement.hasAttribute("contenteditable")) return;

        headingTextElement.removeAttribute("contenteditable");

        const heading = headingTextElement.textContent.trim();

        if (isCommitted && heading !== (visualisation.heading ?? "")) {

            if (heading) {
                visualisation.heading = heading;
            }
            else {

                delete visualisation.heading;
            }

            Ren.Messages.Events.visualisationSettingsChanged.notify(visualisation);
        }

        showHeading();
    };

    const startEditingHeading = () => {

        if (headingTextElement.hasAttribute("contenteditable")) return;

        headingTextElement.setAttribute("contenteditable", "plaintext-only");
        headingTextElement.focus();

        const range = document.createRange();
        range.selectNodeContents(headingTextElement);

        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
    };

    const showToggle = () => {

        const isCollapsed = !!visualisation.collapsed;

        toggleElement.setAttribute("aria-expanded", String(!isCollapsed));
        toggleElement.title = isCollapsed ? "Expand lane" : "Collapse lane";
    };

    const showCollapsed = () => {

        element.classList.toggle(COLLAPSED_CLASS_NAME, !!visualisation.collapsed);
        showToggle();
    };

    let heightAnimation = null;

    /**
     * Collapses or expands the lane as its setting says, sliding its height from what it was to
     * what it becomes.  A lane being collapsed keeps its tiles showing until it has closed over
     * them.
     */
    const showCollapsedSliding = () => {

        // A slide still going is finished first, for this one to start from where it ends.
        heightAnimation?.finish();

        const isCollapsed = !!visualisation.collapsed;
        const fromHeight = element.offsetHeight;

        element.classList.toggle(COLLAPSED_CLASS_NAME, isCollapsed);

        const toHeight = element.offsetHeight;

        // Shown expanded while it closes, and collapsed only once it has.
        if (isCollapsed) {
            element.classList.remove(COLLAPSED_CLASS_NAME);
        }

        showToggle();

        heightAnimation = element.animate(
            [
                { height: fromHeight + "px", overflow: "hidden" },
                { height: toHeight + "px", overflow: "hidden" }
            ],
            { duration: 200, easing: "ease-out" }
        );

        heightAnimation.onfinish = () => {

            heightAnimation = null;
            showCollapsed();
        };
    };

    const setCollapsed = (isCollapsed) => {

        if (isCollapsed) {
            visualisation.collapsed = true;
        }
        else {

            delete visualisation.collapsed;
        }

        showCollapsedSliding();

        if (isEditable) {
            Ren.Messages.Events.visualisationSettingsChanged.notify(visualisation);
        }
    };

    const showSummary = () => {

        Ren.HtmlUtils.setHTML(summaryElement, visualisation.summaryHtml ?? "");
    };

    /**
     * Sets the summary shown while the lane is collapsed, removing it when it is cleared.
     */
    const applySummary = (html) => {

        if (html.trim()) {
            visualisation.summaryHtml = html;
        }
        else {

            delete visualisation.summaryHtml;
        }

        showSummary();

        Ren.Messages.Events.visualisationSettingsChanged.notify(visualisation);
    };

    const openSummaryEditor = () => {

        Ren.CreateTextEditorPopupWindow(
            "Lane summary text",
            visualisation.summaryHtml ?? "",
            applySummary,
            {
                label: "HTML shown in place of the lane's tasks while it is collapsed",
                width: 640,
                height: 320
            }
        );
    };

    const getMenuItems = () => {

        const items = [{
            section: "Task board",
            text: visualisation.collapsed ? "Expand lane" : "Collapse lane",
            id: visualisation.collapsed ? "task-lane-expand" : "task-lane-collapse",
            action: () => setCollapsed(!visualisation.collapsed)
        }];

        if (isEditable) {

            items.push({
                section: "Task board",
                text: "Rename lane",
                id: "task-lane-rename",
                action: () => startEditingHeading()
            });

            items.push({
                section: "Task board",
                text: "Set lane summary text...",
                id: "task-lane-set-summary",
                action: () => openSummaryEditor()
            });
        }

        return items;
    };

    const addCell = (column) => {

        const cellElement = Ren.HtmlTemplateFunctions.reifyHtmlTemplate("TaskLaneCell", {});

        element.appendChild(cellElement);

        Ren.VisualisationContainers.registerChildrenElement(visualisation, cellElement, column?.id);
    };

    showHeading();
    showSummary();
    showCollapsed();

    // A downloaded report's lanes can be collapsed too, though not saved so.
    toggleElement.addEventListener("click", () => setCollapsed(!visualisation.collapsed));

    // So that it isn't also the start of dragging the lane or the board.
    toggleElement.addEventListener("pointerdown", (event) => event.stopPropagation());

    Ren.AddContextMenuItems(headingElement, getMenuItems);
    Ren.AddContextMenuItems(summaryElement, getMenuItems);

    if (isEditable) {

        headingElement.addEventListener("dblclick", () => startEditingHeading());

        headingTextElement.addEventListener("blur", () => stopEditingHeading(true));

        headingTextElement.addEventListener("keydown", (event) => {

            if (event.key === "Enter") {

                event.preventDefault();
                headingTextElement.blur();
            }
            else if (event.key === "Escape") {

                stopEditingHeading(false);
            }
        });
    }

    // A lane outside a board, or on a board with no columns, has a single cell.
    if (columns.length === 0) {
        addCell(null);
    }

    for (let index = 0; index < columns.length; index++) {
        addCell(columns[index]);
    }

    return {
        element
    };
};
