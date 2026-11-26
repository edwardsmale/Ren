/**
 * A chart's filter: a column whose values it can be narrowed to some of, chosen from the "Filter
 * by:" picker (see Ren.DateValueChart_ColumnPickers) and kept as visualisation.filterBy, { column,
 * values }, values unset to show every row.  A histogram is filtered by a column in place of the
 * split other charts have, which would stack its counts into a tangle of series.
 *
 * The values are chosen from a selector drawn at the plot's top right, which reads as a chip naming
 * the values shown, for those looking at the chart, and opens a menu of the column's values when
 * clicked, for those working with it.  Showing every row, it names nothing worth reading, so shows
 * only while the chart is hovered.  Held still for a moment, it can be dragged anywhere, even off
 * the chart, and is kept there as visualisation.filterChipPosition, { left, top }.
 *
 * A histogram's bins are worked out from every row, so that the x axis keeps still as the values
 * change, and only the rows holding one of the values are counted into them.
 *
 * A chart can also be filtered by each row's value, keeping only the rows whose value meets
 * conditions typed one per line, such as "value != 0" to leave out the zeros, or "rowVals.Qty > 1"
 * to test another of the row's values (see Ren.ValueExpression).  A histogram's value is the
 * number it bins, and another chart's its first value column's.  They are kept as
 * visualisation.filterValues.  Unlike the filter's values, they are applied before a histogram's
 * bins are worked out, the x axis spanning only the numbers drawn.
 */
Ren.DateValueChart_ChartFilter = (() => {

    const CLASS_NAME = "ren-date-value-chart-chart-filter";
    const SHOW_ALL_TEXT = "Show all";

    // Clear of the plot's edges, and of the pickers above it.
    const INSET_PX = 4;

    // How long the selector is held still before it can be dragged, and how far it may move
    // meanwhile.
    const DRAG_HOLD_MS = 250;
    const DRAG_HOLD_TOLERANCE_PX = 3;

    // On the page while the selector is dragged, for the cursor shown wherever it's moved.
    const DRAGGING_CLASS_NAME = CLASS_NAME + "-dragging";

    const POPUP_CLASS_NAME = "ren-report-popup-window";

    // Beneath the popup windows, for a chart on the page, and above them while dragged, though
    // beneath the context menus.
    const PAGE_Z_INDEX = 4999999;
    const DRAG_Z_INDEX = 9999998;

    // How long a chart may be off the page, as while it's moved, before its selector is removed.
    const DISCONNECTED_LIFETIME_MS = 1000;

    // How far the chip is left unclipped beyond the sides of it the chart doesn't clip.
    const CLIP_OVERHANG_PX = 1000;

    // The chip's outline in an image, where it has no shadow to stand out from the background by.
    const IMAGE_BORDER_COLOUR = "#D5DBE5";

    const nameCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

    /**
     * Gets the values a stored filter shows, each once, or an empty array where it shows every row.
     */
    const readStoredValues = (values) => Array.isArray(values)
        ? Array.from(new Set(values.filter(value => typeof value === "string")))
        : [];

    /**
     * Gets a chart's filter as it is drawn from, as { columnKey, columnHeading, values }, values
     * in order of name as the menu lists them, or empty to show every row, or null where it has
     * none, its column is gone, or the column is the one the chart is drawn across.
     */
    const getSettings = (visualisation, columnResolver, slotColumnKey) => {

        const column = visualisation?.filterBy?.column;

        if (column == null || !columnResolver) return null;

        const columnIndex = columnResolver.getColumnIndex(column);

        if (columnIndex == null) return null;

        const columnKey = columnResolver.getColumnIdOrHeading(columnIndex);

        if (columnKey === slotColumnKey) return null;

        return {
            columnKey,
            columnHeading: columnResolver.getColumnHeading(columnIndex),
            values: readStoredValues(visualisation.filterBy.values).sort(nameCollator.compare)
        };
    };

    /**
     * Gets the values a column holds across rows, each once, in order of name.
     */
    const getValues = (rows, columnKey) => Ren.RowObjectFilter.getDistinctValues(rows, columnKey)
        .sort(nameCollator.compare);

    /**
     * Gets the rows holding one of a filter's values, or every row where it shows them all.
     */
    const filterRows = (rows, filter) => {

        if (!filter || filter.values.length === 0) return rows;

        const values = new Set(filter.values);

        return rows.filter(row => values.has(Ren.RowObjectFilter.toValueString(row[filter.columnKey])));
    };

    /**
     * Gets the conditions a chart's values are filtered by, each once, from those stored.
     */
    const readValueFilters = (filters) => {

        if (!Array.isArray(filters)) return [];

        const conditions = [];

        for (let i = 0; i < filters.length; i++) {

            const condition = typeof filters[i] === "string" ? filters[i].trim() : "";

            if (condition !== "" && conditions.indexOf(condition) === -1) conditions.push(condition);
        }

        return conditions;
    };

    /**
     * Gets the conditions typed, one per line.
     */
    const parseValueFilters = (text) => readValueFilters(String(text ?? "").split("\n"));

    /**
     * Gets the error in the first of the conditions typed that can't be compiled, or that reads a
     * column columnResolver, where given, doesn't know, or null.
     */
    const getValueFiltersError = (text, columnResolver) => {

        const lines = String(text ?? "").split("\n");
        const isSeveral = parseValueFilters(text).length > 1;

        for (let i = 0; i < lines.length; i++) {

            if (lines[i].trim() === "") continue;

            const compiled = Ren.ValueExpression.compile(lines[i]);
            let error = compiled.error;

            for (let c = 0; !error && columnResolver && c < compiled.columns.length; c++) {

                if (columnResolver.getColumnIndex(compiled.columns[c]) == null) {
                    error = "There's no column " + compiled.columns[c];
                }
            }

            if (error) return isSeveral ? "Line " + (i + 1) + ": " + error : error;
        }

        return null;
    };

    /**
     * Gets the columns the conditions read from rowVals, each once, as typed.
     */
    const getValueFilterColumns = (filters) => {

        const columns = [];

        for (let i = 0; i < (filters ?? []).length; i++) {

            const filterColumns = Ren.ValueExpression.compile(filters[i]).columns;

            for (let c = 0; c < filterColumns.length; c++) {
                if (columns.indexOf(filterColumns[c]) === -1) columns.push(filterColumns[c]);
            }
        }

        return columns;
    };

    /**
     * Gets the key each column the conditions read is held by in a chart's rows, by the column as
     * typed, leaving out those columnResolver doesn't know.
     */
    const getValueFilterRowKeys = (filters, columnResolver) => {

        const rowKeys = {};
        const columns = getValueFilterColumns(filters);

        for (let i = 0; i < columns.length; i++) {

            const columnIndex = columnResolver.getColumnIndex(columns[i]);

            if (columnIndex != null) {
                rowKeys[columns[i]] = columnResolver.getColumnIdOrHeading(columnIndex);
            }
        }

        return rowKeys;
    };

    /**
     * Gets the conditions as the menu and picker name them, separated by semicolons.
     */
    const getValueFiltersLabel = (filters) => filters.join("; ");

    /**
     * Gets the rows whose number in a column meets every condition, those without a number being
     * left out where there are any.  A condition that can't be compiled is passed over.  rowKeys
     * maps each column the conditions read from rowVals to its key in the rows (see
     * getValueFilterRowKeys), a column it leaves out reading as blank.
     */
    const filterRowsByValue = (rows, columnKey, filters, rowKeys) => {

        if (!filters || filters.length === 0) return rows;

        const tests = [];

        for (let i = 0; i < filters.length; i++) {

            const test = Ren.ValueExpression.compile(filters[i]).test;

            if (test) tests.push(test);
        }

        if (tests.length === 0) return rows;

        const readNumber = Ren.DateValueChart_SlotAxis.readNumber;
        const columns = Object.keys(rowKeys ?? {});

        // Refilled for each row rather than built afresh.
        const rowVals = {};

        return rows.filter(row => {

            const number = readNumber(row, columnKey);

            if (number == null || !isFinite(number)) return false;

            for (let c = 0; c < columns.length; c++) rowVals[columns[c]] = row[rowKeys[columns[c]]];

            for (let i = 0; i < tests.length; i++) {
                if (!tests[i](number, rowVals)) return false;
            }

            return true;
        });
    };

    /**
     * Gets what a chart is filtered by, as its grouping entry holds it: { filter, valueFilters,
     * valueFilterRowKeys, valueColumnKey, valueColumnHeading }, the value column being the one the
     * conditions read as value.  slotAxis is what the chart is drawn across, if not dates (see
     * Ren.DateValueChart_SlotAxis.getSlotAxisSettings), and valueHeadings its value columns.
     */
    const getEntrySettings = (visualisation, columnResolver, slotAxis, valueHeadings) => {

        if (!columnResolver) return null;

        const valueFilters = readValueFilters(visualisation?.filterValues);
        const isHistogram = slotAxis?.type === Ren.DateValueChart_SlotAxis.XAxisType.Number;
        const valueColumnKey = isHistogram ? slotAxis.columnKey : valueHeadings?.[0] ?? null;
        const valueColumnIndex = valueColumnKey != null
            ? columnResolver.getColumnIndex(valueColumnKey)
            : null;

        return {
            filter: getSettings(visualisation, columnResolver, slotAxis?.columnKey ?? null),
            valueFilters: valueColumnKey != null ? valueFilters : [],
            valueFilterRowKeys: getValueFilterRowKeys(valueFilters, columnResolver),
            valueColumnKey,
            valueColumnHeading: valueColumnIndex != null
                ? columnResolver.getColumnHeading(valueColumnIndex)
                : valueColumnKey
        };
    };

    /**
     * Gets the rows a chart's filter keeps, as { includedRows, rows }: those whose value meets its
     * conditions, and of those, the ones holding one of its column's values chosen.
     */
    const applyEntrySettings = (rows, chartFilter) => {

        if (!chartFilter) return { includedRows: rows, rows };

        const includedRows = filterRowsByValue(
            rows,
            chartFilter.valueColumnKey,
            chartFilter.valueFilters,
            chartFilter.valueFilterRowKeys
        );

        return { includedRows, rows: filterRows(includedRows, chartFilter.filter) };
    };

    /**
     * Gets what the chart is drawn from of a compiled entry's filter, as props.chartFilter, its
     * filter's options being the values its column holds, or null where the entry has none.
     */
    const getProps = (groupingEntry) => {

        const chartFilter = groupingEntry?.chartFilter;

        if (!chartFilter) return null;

        return {
            filter: chartFilter.filter
                ? { ...chartFilter.filter, options: groupingEntry.filterOptions ?? [] }
                : null,
            valueFilters: chartFilter.valueFilters,
            valueColumnKey: chartFilter.valueColumnKey,
            valueColumnHeading: chartFilter.valueColumnHeading
        };
    };

    /**
     * Gets the row filter predicates keeping the rows a chart's filter keeps, from props.chartFilter
     * (see getProps), valueColumn and filterColumn naming its value column and its filter's
     * column in the data.  Each condition is in a slot of its own, as compare filters on a column
     * in one slot are ORed, clear of those of a histogram's bin on the same column.
     */
    const buildPredicates = (chartFilter, valueColumn, filterColumn) => {

        const predicates = [];

        if (!chartFilter) return predicates;

        const valueFilters = valueColumn ? chartFilter.valueFilters ?? [] : [];

        for (let i = 0; i < valueFilters.length; i++) {

            predicates.push({
                type: "compare",
                column: valueColumn,
                operator: "valueExpression",
                value: valueFilters[i],
                slot: 2 + i
            });
        }

        const filter = chartFilter.filter;

        if (filterColumn && filter?.values.length > 0) {

            predicates.push({
                type: "includeCombinations",
                columns: [filterColumn],
                tuples: filter.values.map(value => [value])
            });
        }

        return predicates;
    };

    /**
     * Gets a value as the selector and its menu name it.
     */
    const getValueLabel = (value) => Ren.ValueDisplayLabel(value);

    /**
     * Gets the values a filter shows as the selector names them, separated by commas, or
     * "Show all" where it shows every row.
     */
    const getValuesLabel = (values) => values.length === 0
        ? SHOW_ALL_TEXT
        : values.map(getValueLabel).join(", ");

    /**
     * Gets the position the selector was dragged to, as { left, top } in pixels from the chart's
     * top left, or null where it wasn't.
     */
    const readStoredPosition = (position) => Number.isFinite(position?.left)
        && Number.isFinite(position?.top)
        ? { left: Math.round(position.left), top: Math.round(position.top) }
        : null;

    /**
     * The charts whose selectors are drawn, by their elements, as { visualisation, element,
     * selector, anchor, clippers, dragPosition, disconnectedAt }.  The selectors are drawn on the
     * page rather than the charts, which may be clipped by any of the elements they're in, so that
     * they can be dragged anywhere, and are kept on their charts by followCharts.
     */
    const records = new Map();

    let frameRequest = null;

    // Inside a zoomed popup the rects are scaled, unlike the styles set from them.
    const getLayoutScale = (node) => node.offsetWidth
        ? node.getBoundingClientRect().width / node.offsetWidth
        : 1;

    /**
     * Gets a point on the screen as a position in an element, in pixels from its top left as it
     * lays them out, or the other way round.
     */
    const toLayoutPosition = (element, x, y) => {

        const rect = element.getBoundingClientRect();
        const scale = getLayoutScale(element) || 1;

        return {
            left: (x - rect.left) / scale - element.clientLeft,
            top: (y - rect.top) / scale - element.clientTop
        };
    };

    const toScreenPoint = (element, position) => {

        const rect = element.getBoundingClientRect();
        const scale = getLayoutScale(element) || 1;

        return {
            x: rect.left + (position.left + element.clientLeft) * scale,
            y: rect.top + (position.top + element.clientTop) * scale
        };
    };

    /**
     * Gets the elements a chart's element is in that clip what's drawn in them, nearest first.
     */
    const getClippers = (element) => {

        const clippers = [];
        const body = Ren.HtmlUtils.getBody();

        for (let node = element.parentElement; node && node !== body; node = node.parentElement) {

            const style = window.getComputedStyle(node);

            if (style.overflowX !== "visible" || style.overflowY !== "visible") clippers.push(node);
        }

        return clippers;
    };

    /**
     * Gets the part of the screen a rect shows through the clipping elements, as { left, top,
     * right, bottom }, empty where right isn't past left or bottom past top.
     */
    const clip = (rect, clippers) => {

        const clipped = {
            left: Math.max(rect.left, 0),
            top: Math.max(rect.top, 0),
            right: Math.min(rect.right, window.innerWidth),
            bottom: Math.min(rect.bottom, window.innerHeight)
        };

        for (let i = 0; i < clippers.length; i++) {

            const clipperRect = clippers[i].getBoundingClientRect();

            clipped.left = Math.max(clipped.left, clipperRect.left);
            clipped.top = Math.max(clipped.top, clipperRect.top);
            clipped.right = Math.min(clipped.right, clipperRect.right);
            clipped.bottom = Math.min(clipped.bottom, clipperRect.bottom);
        }

        return clipped;
    };

    const isEmpty = (rect) => rect.right <= rect.left || rect.bottom <= rect.top;

    // Stacked with the chart's popup window, so that the windows in front of it cover it too.
    const getZIndex = (element) => {

        const popup = element.closest("." + POPUP_CLASS_NAME);

        if (!popup) return PAGE_Z_INDEX;

        const zIndex = parseInt(window.getComputedStyle(popup).zIndex, 10);

        return Number.isFinite(zIndex) ? zIndex : PAGE_Z_INDEX;
    };

    const isRevealed = (record) => {

        const popup = record.element.closest("." + POPUP_CLASS_NAME);

        return record.element.matches(":hover")
            || record.selector.matches(":hover")
            || record.element.classList.contains("ren-visualisation--focused")
            || !!popup?.matches(":hover")
            || !!popup?.classList.contains(POPUP_CLASS_NAME + "--focused");
    };

    const setStyle = (node, name, value) => {

        if (node.style[name] !== value) node.style[name] = value;
    };

    const hide = (selector) => setStyle(selector, "visibility", "hidden");

    /**
     * Puts a selector where its chart's element now is on the screen, at the scale it's drawn at:
     * where it's being dragged to, or was dropped, or else at the plot's top right, clipped as the
     * chart is.  Hidden while none of the chart is shown.
     */
    const follow = (record) => {

        const element = record.element;
        const selector = record.selector;

        const position = record.dragPosition
            ?? readStoredPosition(record.visualisation.filterChipPosition);

        if (!element.isConnected || (!position && !record.anchor)) {

            hide(selector);
            return;
        }

        const elementRect = element.getBoundingClientRect();

        // Clipped by the chart's own element, too, where it hasn't been dragged off it.
        const shown = clip(elementRect, record.clippers);

        if (isEmpty(shown) || (element.checkVisibility && !element.checkVisibility())) {

            hide(selector);
            return;
        }

        const scale = getLayoutScale(element) || 1;
        let left;
        let top;

        if (position) {

            const point = toScreenPoint(element, position);

            left = point.x;
            top = point.y;
        }
        else {

            left = elementRect.right - (record.anchor.right + selector.offsetWidth) * scale;
            top = elementRect.top + record.anchor.top * scale;
        }

        left = Math.round(left);
        top = Math.round(top);

        setStyle(selector, "left", left + "px");
        setStyle(selector, "top", top + "px");
        setStyle(selector, "transform", scale === 1 ? "" : "scale(" + scale + ")");
        setStyle(
            selector,
            "zIndex",
            String(record.dragPosition ? DRAG_Z_INDEX : getZIndex(element))
        );

        selector.classList.toggle(CLASS_NAME + "--revealed", isRevealed(record));

        let clipPath = "";

        if (!position) {

            const width = selector.offsetWidth * scale;
            const height = selector.offsetHeight * scale;

            // Overhanging the chip on the sides it isn't clipped, for the pencil and shadow.
            const inset = (edge) => (edge > 0 ? edge / scale : -CLIP_OVERHANG_PX) + "px";

            if (shown.top >= top + height || shown.bottom <= top
                || shown.left >= left + width || shown.right <= left) {

                hide(selector);
                return;
            }

            if (shown.top > top || shown.left > left
                || shown.right < left + width || shown.bottom < top + height) {

                clipPath = "inset("
                    + inset(shown.top - top) + " "
                    + inset(left + width - shown.right) + " "
                    + inset(top + height - shown.bottom) + " "
                    + inset(shown.left - left) + ")";
            }
        }

        setStyle(selector, "clipPath", clipPath);
        setStyle(selector, "visibility", "");
    };

    /**
     * Keeps each selector on its chart each frame, while there are any.  A selector whose chart
     * has been off the page for a while is removed, one only moved between elements staying.
     */
    const followCharts = () => {

        frameRequest = null;

        const now = performance.now();

        records.forEach((record, element) => {

            if (!record.selector.isConnected) {

                records.delete(element);
                return;
            }

            if (!element.isConnected) {

                record.disconnectedAt = record.disconnectedAt ?? now;

                if (now - record.disconnectedAt > DISCONNECTED_LIFETIME_MS) {

                    record.selector.remove();
                    records.delete(element);
                    return;
                }
            }
            else if (record.disconnectedAt !== null) {

                record.disconnectedAt = null;
                record.clippers = getClippers(element);
            }

            follow(record);
        });

        if (records.size > 0) frameRequest = window.requestAnimationFrame(followCharts);
    };

    const startFollowing = () => {

        if (frameRequest === null) frameRequest = window.requestAnimationFrame(followCharts);
    };

    /**
     * Works out where a chart's selector, if it has one, sits unless dragged: at its plot's top
     * right, measured from where the plot is laid out.  Done again each time the chart is
     * restyled, as resizing it moves the plot.
     */
    const place = (props) => {

        const element = props?.visualisation?.element;
        const record = element ? records.get(element) : null;
        const svg = props?.svg;

        if (!record || !element.isConnected) return;

        record.clippers = getClippers(element);

        const scale = getLayoutScale(element);

        if (svg?.isConnected && props.margin && scale) {

            const elementRect = element.getBoundingClientRect();
            const svgRect = svg.getBoundingClientRect();

            // Beneath the pickers, where the plot starts higher than they end.
            const pickers = element.querySelector(":scope > .ren-date-value-chart-column-pickers");
            const pickersBottom = pickers
                ? (pickers.getBoundingClientRect().bottom - elementRect.top) / scale
                : 0;

            const plotTop = (svgRect.top - elementRect.top) / scale + props.margin.top;

            record.anchor = {
                top: Math.max(plotTop, pickersBottom) + INSET_PX,
                right: (elementRect.right - svgRect.right) / scale + props.margin.right + INSET_PX
            };
        }

        follow(record);
    };

    /**
     * Lets the selector be dragged once the press on it has been held still for DRAG_HOLD_MS,
     * keeping where it's dropped as the chart's filterChipPosition.  A press that moves sooner, or
     * ends sooner, is left to be a click.
     *
     * @param {Function} onDragged - Called as the drag starts.
     */
    const startHold = (record, downEvent, onDragged) => {

        const element = record.element;
        const selector = record.selector;
        const startX = downEvent.clientX;
        const startY = downEvent.clientY;

        let start = null;
        let scale = 1;

        const startDrag = () => {

            scale = getLayoutScale(element);

            if (!scale || !selector.isConnected || !element.isConnected) {

                finish();
                return;
            }

            const rect = selector.getBoundingClientRect();

            start = toLayoutPosition(element, rect.left, rect.top);
            record.dragPosition = { left: Math.round(start.left), top: Math.round(start.top) };

            selector.classList.add(CLASS_NAME + "--dragging");
            document.documentElement.classList.add(DRAGGING_CLASS_NAME);
            follow(record);
            onDragged();
        };

        const holdTimer = setTimeout(startDrag, DRAG_HOLD_MS);

        const getPosition = (moveEvent) => ({
            left: Math.round(start.left + (moveEvent.clientX - startX) / scale),
            top: Math.round(start.top + (moveEvent.clientY - startY) / scale)
        });

        const finish = () => {

            clearTimeout(holdTimer);
            document.removeEventListener("mousemove", onMouseMove);
            document.removeEventListener("mouseup", onMouseUp);
            selector.classList.remove(CLASS_NAME + "--dragging");
            document.documentElement.classList.remove(DRAGGING_CLASS_NAME);
            record.dragPosition = null;
        };

        const onMouseMove = (moveEvent) => {

            if (!start) {

                if (Math.abs(moveEvent.clientX - startX) > DRAG_HOLD_TOLERANCE_PX
                    || Math.abs(moveEvent.clientY - startY) > DRAG_HOLD_TOLERANCE_PX) {

                    clearTimeout(holdTimer);
                }

                return;
            }

            // A redraw during the drag replaces the selector.
            if (!selector.isConnected) {

                finish();
                return;
            }

            moveEvent.preventDefault();
            record.dragPosition = getPosition(moveEvent);
            follow(record);
        };

        const onMouseUp = (upEvent) => {

            finish();

            if (!start) return;

            record.visualisation.filterChipPosition = getPosition(upEvent);
            follow(record);
            Ren.VisualisationSettingsSynchroniser.commitChange(record.visualisation);
        };

        document.addEventListener("mousemove", onMouseMove);
        document.addEventListener("mouseup", onMouseUp);
    };

    // Removes the selector drawn for a chart's element, if there is one.
    const removeSelector = (element) => {

        records.get(element)?.selector.remove();
        records.delete(element);
    };

    /**
     * Gets a colour as it's computed, or null where it's fully transparent.
     */
    const getOpaqueColour = (colour) => !colour || colour === "transparent"
        || /rgba\([^)]*,\s*0\)$/.test(colour)
        ? null
        : colour;

    /**
     * Gets text cut short with an ellipsis to fit a width when drawn in a font, as the page cuts
     * it short, where it doesn't fit as it is.
     */
    const fitText = (text, font, width) => {

        const context = document.createElement("canvas").getContext("2d");

        if (!context) return text;

        context.font = font;

        if (context.measureText(text).width <= width) return text;

        let length = text.length;

        while (length > 0 && context.measureText(text.slice(0, length) + "…").width > width) {
            length--;
        }

        return text.slice(0, length) + "…";
    };

    /**
     * Draws a chart's selector, as it's shown, for an image of the chart, as { element, left, top,
     * right, bottom }, an SVG group and its bounds, in screen pixels from the top left of origin,
     * the chart's SVG.  Null where it has none, it's hidden, or it shows every row, so names
     * nothing worth reading.
     */
    const buildImageChip = (visualisation, origin) => {

        const record = visualisation?.element ? records.get(visualisation.element) : null;
        const selector = record?.selector;

        if (!selector?.isConnected || !origin) return null;
        if (selector.classList.contains(CLASS_NAME + "--showing-all")) return null;
        if (selector.style.visibility === "hidden") return null;

        const rect = selector.getBoundingClientRect();

        if (rect.width === 0 || rect.height === 0) return null;

        const originRect = origin.getBoundingClientRect();
        const scale = getLayoutScale(record.element) || 1;
        const style = window.getComputedStyle(selector);
        const left = rect.left - originRect.left;
        const top = rect.top - originRect.top;

        const group = document.createElementNS(Ren.Svg.NAMESPACE, "g");

        group.setAttribute("class", CLASS_NAME + "-image");

        // Outlined where the page leaves its border clear, as it has no shadow to stand out by.
        Ren.Svg.append(group, "rect", {
            "x": left + 0.5,
            "y": top + 0.5,
            "width": rect.width - 1,
            "height": rect.height - 1,
            "rx": (rect.height - 1) / 2,
            "fill": getOpaqueColour(style.backgroundColor) ?? "#FFFFFF",
            "stroke": getOpaqueColour(style.borderTopColor) ?? IMAGE_BORDER_COLOUR,
            "stroke-width": 1
        });

        const icon = selector.querySelector(":scope > ." + CLASS_NAME + "__icon");

        if (icon) {

            const iconRect = icon.getBoundingClientRect();
            const iconCopy = icon.cloneNode(true);

            iconCopy.removeAttribute("class");
            iconCopy.setAttribute("x", iconRect.left - originRect.left);
            iconCopy.setAttribute("y", iconRect.top - originRect.top);
            iconCopy.setAttribute("width", iconRect.width);
            iconCopy.setAttribute("height", iconRect.height);
            iconCopy.setAttribute("fill", window.getComputedStyle(icon).fill);
            group.appendChild(iconCopy);
        }

        const value = selector.querySelector(":scope > ." + CLASS_NAME + "__value");

        if (value) {

            const valueRect = value.getBoundingClientRect();
            const fontSize = parseFloat(style.fontSize) * scale;

            const text = Ren.Svg.append(group, "text", {
                "x": valueRect.left - originRect.left,
                "y": valueRect.top - originRect.top + valueRect.height / 2,
                "dominant-baseline": "central",
                "font-family": style.fontFamily,
                "font-size": fontSize,
                "font-weight": style.fontWeight,
                "fill": style.color
            });

            text.textContent = fitText(
                value.textContent,
                style.fontWeight + " " + fontSize + "px " + style.fontFamily,
                valueRect.width
            );
        }

        return { element: group, left, top, right: left + rect.width, bottom: top + rect.height };
    };

    /**
     * Draws the chart's selector, replacing any drawn before, where the chart has a filter.
     *
     * @param {Function} openMenu - Opens the menu of values, given the click.
     */
    const render = (visualisation, props, openMenu) => {

        const element = visualisation?.element;

        if (!element || visualisation.isVirtual) return;

        removeSelector(element);

        const filter = props.chartFilter?.filter ?? null;

        if (!filter) return;

        const valuesLabel = getValuesLabel(filter.values);

        const selector = Ren.HtmlUtils.create("button")
            ._addClass(CLASS_NAME)
            ._addClass("js-ren-context-menu-button")
            ._set("type", "button")
            ._set("title", filter.columnHeading + ": " + valuesLabel);

        if (filter.values.length === 0) selector.classList.add(CLASS_NAME + "--showing-all");

        selector.appendChild(
            Ren.VisualisationCrossFilterIndicators.createFilterIcon(CLASS_NAME + "__icon")
        );

        selector.appendChild(
            Ren.HtmlUtils.create("span")._addClass(CLASS_NAME + "__value")._textContent(valuesLabel)
        );

        selector.appendChild(
            Ren.HtmlUtils.create("span")._addClass(CLASS_NAME + "__pencil")._textContent("✎")
        );

        const record = {
            visualisation,
            element,
            selector,
            anchor: null,
            clippers: [],
            dragPosition: null,
            disconnectedAt: null
        };

        let isDragged = false;

        // Kept from the chart beneath, which may start a drag or selection on it.
        selector.addEventListener("mousedown", e => {

            e.stopPropagation();
            isDragged = false;

            if (e.button === 0) startHold(record, e, () => isDragged = true);
        });

        selector.addEventListener("click", e => {

            e.stopPropagation();

            // The click a drag ends in doesn't open the menu.
            if (isDragged) {

                isDragged = false;
                return;
            }

            openMenu(e);
        });

        hide(selector);
        records.set(element, record);
        Ren.HtmlUtils.getBody().appendChild(selector);
        place(props);
        startFollowing();
    };

    return {
        SHOW_ALL_TEXT,
        readStoredValues,
        getSettings,
        getValues,
        filterRows,
        readValueFilters,
        parseValueFilters,
        getValueFiltersError,
        getValueFiltersLabel,
        getValueFilterColumns,
        getValueFilterRowKeys,
        filterRowsByValue,
        getEntrySettings,
        applyEntrySettings,
        getProps,
        buildPredicates,
        getValueLabel,
        getValuesLabel,
        readStoredPosition,
        buildImageChip,
        place,
        render
    };
})();
