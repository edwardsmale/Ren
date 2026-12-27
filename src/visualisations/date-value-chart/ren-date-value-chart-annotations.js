/**
 * Draws a chart's annotations: notes a reader writes on the plot, each of which can shade the
 * dates it is about behind the series.  They are the chart's own setting, annotations, each:
 *
 *     { from, to, label, text, colour, position: { date, top } }
 *
 * from and to are the first and last days shaded, either left out to shade up to that end of the
 * chart, or both for a note that shades nothing.  label is the note's bold first line and text the
 * rest of it, each wrapped to fit.
 *
 * position is where the note's top left corner stands: its date, and how far down the plot it is,
 * from 0 at the top to 1 at the bottom, so that it keeps its place however the chart is resized.
 * Without one, the note stands at the top of its shading.  Dragging a note sets it.  A note moved
 * clear of its shading is joined back to it by a line, and is written in its colour.
 *
 * Everything is placed in visual pixels rather than plot units, by the layout pass that runs after
 * the chart is drawn and again whenever it is resized, as how a note wraps depends on its size.
 */
Ren.DateValueChart_Annotations = (() => {

    const COLOURS = ["#C0392B", "#27AE60", "#D68910", "#1E50A3", "#7D3C98"];

    const SHADING_OPACITY = 0.13;

    // A note is written in its shading's hue, darkened to read on it.
    const TEXT_BRIGHTNESS = 0.8;

    const FONT_SIZE_PX = 12;
    const LINE_HEIGHT_PX = 15;
    const PADDING_PX = 4;

    // How wide a note wraps at: its shading's width between these, or the default without one.
    const MIN_WRAP_WIDTH_PX = 90;
    const MAX_WRAP_WIDTH_PX = 260;
    const DEFAULT_WRAP_WIDTH_PX = 160;

    // How far the pointer moves with the button down before a note is dragged, not clicked.
    const DRAG_THRESHOLD_PX = 3;

    const DAY_MILLISECONDS = 24 * 60 * 60 * 1000;

    // A chart of fewer days than this places a note to the minute, not the day.
    const MIN_DAYS_TO_PLACE_BY_DAY = 90;

    // Written with its seconds, without which a time of day isn't read back.
    const formatSortableDateTime = Ren.ChartDateTime.createUtcFormat("yyyy-MM-dd HH:mm:ss");

    const SHADING_CLASS = "ren-annotation-shading";
    const NOTES_CLASS = "ren-annotations";

    const getTime = (date) => {

        if (!date) return null;

        const parsed = Ren.DateUtils.parseDateTimeUniversal(date);

        return parsed && !isNaN(parsed.getTime()) ? parsed.getTime() : null;
    };

    const getColour = (annotation, index) => annotation.colour || COLOURS[index % COLOURS.length];

    const isObject = (annotation) => !!annotation && typeof annotation === "object";

    const getAnnotations = (props) => Array.isArray(props.annotations) ? props.annotations : [];

    /**
     * Gets a value indicating whether the chart can be annotated, which takes dates along the
     * bottom.
     */
    const isAvailable = (props) => props.hasDateColumn !== false
        && !props.isAllTime
        && !props.slotAxis
        && !Ren.DateValueChart_Pies.isShown(props)
        && !Ren.DateValueChart_HorizontalLayout.isShown(props);

    /**
     * Gets the times an annotation shades from and to, the latter exclusive, cut to the chart's
     * dates, or null where it shades none of them.
     */
    const getShadedTimes = (annotation, domain) => {

        const from = getTime(annotation.from);
        const to = getTime(annotation.to);

        if (from === null && to === null) return null;

        const isReversed = from !== null && to !== null && from > to;
        const first = isReversed ? to : from;
        const last = isReversed ? from : to;
        const start = Math.max(first ?? -Infinity, domain[0].getTime());
        const end = Math.min(last === null ? Infinity : last + DAY_MILLISECONDS, domain[1].getTime());

        return end > start ? { start, end } : null;
    };

    const isShading = (annotation) => !!(annotation.from || annotation.to);

    /**
     * Gets what an annotation is listed as: the first of its label, text and dates that it has.
     */
    const getName = (annotation) => {

        const words = annotation.label || annotation.text;

        if (words) return String(words);

        const formatDate = (date) => date ? Ren.ValueFormatter.formatDate(date) : "";

        return `${formatDate(annotation.from)} - ${formatDate(annotation.to)}`;
    };

    /**
     * Splits text into lines no wider than the width given, a word wider than it having a line
     * to itself.  A line break in the text is kept.
     */
    const wrapText = (text, maxWidth, measure) => {

        const lines = [];
        const paragraphs = String(text || "").split("\n");

        for (let i = 0; i < paragraphs.length; i++) {

            const words = paragraphs[i].split(/\s+/);
            let line = "";

            for (let j = 0; j < words.length; j++) {

                if (!words[j]) continue;

                const longerLine = line ? line + " " + words[j] : words[j];

                if (line && measure(longerLine) > maxWidth) {

                    lines.push(line);
                    line = words[j];
                }
                else {

                    line = longerLine;
                }
            }

            if (line) lines.push(line);
        }

        return lines;
    };

    let measuringContext = null;

    const getMeasurer = (fontFamily, isBold) => (text) => {

        measuringContext ??= document.createElement("canvas").getContext("2d");
        measuringContext.font = `${isBold ? "bold " : ""}${FONT_SIZE_PX}px ${fontFamily}`;

        return measuringContext.measureText(text).width;
    };

    const clamp = (value, min, max) => Math.max(min, Math.min(value, Math.max(min, max)));

    const getPlotSize = (props) => ({
        width: props.innerWidth * (props.scaleX || 1),
        height: props.innerHeight * (props.scaleY || 1)
    });

    const getPixel = (props, time) => props.xScale.getPixel(new Date(time)) * (props.scaleX || 1);

    /**
     * Gets the lines a note is written in, bold ones first, and the size of the box they fill.
     */
    const getNoteText = (annotation, shadingWidth, fontFamily) => {

        const wrapWidth = shadingWidth !== null && shadingWidth >= MIN_WRAP_WIDTH_PX
            ? Math.min(shadingWidth, MAX_WRAP_WIDTH_PX)
            : DEFAULT_WRAP_WIDTH_PX;

        const maxWidth = wrapWidth - 2 * PADDING_PX;
        const lines = [];
        let width = 0;

        const addLines = (text, isBold) => {

            const measure = getMeasurer(fontFamily, isBold);
            const wrapped = wrapText(text, maxWidth, measure);

            for (let i = 0; i < wrapped.length; i++) {

                lines.push({ text: wrapped[i], isBold });
                width = Math.max(width, measure(wrapped[i]));
            }
        };

        addLines(annotation.label, true);
        addLines(annotation.text, false);

        return {
            lines,
            width: width + 2 * PADDING_PX,
            height: lines.length * LINE_HEIGHT_PX + 2 * PADDING_PX
        };
    };

    /**
     * Gets the line joining a note to its shading, from the side of the note nearest it to just
     * inside it, or null where the note is over it.
     */
    const getConnector = (box, shading) => {

        if (!shading) return null;

        const y = box.y + box.height / 2;
        const inset = Math.min(PADDING_PX, (shading.right - shading.left) / 2);

        if (box.x > shading.right) return { x1: box.x, x2: shading.right - inset, y };

        if (box.x + box.width < shading.left) {
            return { x1: box.x + box.width, x2: shading.left + inset, y };
        }

        return null;
    };

    /**
     * Gets where a note stands in the plot, kept wholly within it, or null where the date it
     * stands at isn't shown.
     */
    const getNotePlace = (props, annotation, shading, note) => {

        const plot = getPlotSize(props);
        const position = annotation.position;
        const time = getTime(position?.date);
        let x = shading ? shading.left : 0;
        let y = 0;

        if (time !== null) {

            const domain = props.xScale.getDomain();
            const isInRange = time >= domain[0].getTime() && time <= domain[1].getTime();

            if (!isInRange && !shading) return null;

            x = getPixel(props, time);
        }

        if (Number.isFinite(position?.top)) y = position.top * plot.height;

        return {
            x: clamp(x, 0, plot.width - note.width),
            y: clamp(y, 0, plot.height - note.height),
            width: note.width,
            height: note.height
        };
    };

    const placeNote = (group, box, shading) => {

        group.querySelector(".ren-annotation__note")
            .setAttribute("transform", `translate(${box.x}, ${box.y})`);

        const connector = getConnector(box, shading);
        const line = group.querySelector(".ren-annotation__connector");
        const dot = group.querySelector(".ren-annotation__connector-end");

        line.setAttribute("display", connector ? "inline" : "none");
        dot.setAttribute("display", connector ? "inline" : "none");

        if (!connector) return;

        Ren.Svg.setAttrs(line, {
            "x1": connector.x1,
            "y1": connector.y,
            "x2": connector.x2,
            "y2": connector.y
        });

        Ren.Svg.setAttrs(dot, { "cx": connector.x2, "cy": connector.y });
    };

    /**
     * Shades an annotation's dates, returning where its shading starts and ends, or null where it
     * has none to draw.
     */
    const layoutShading = (props, annotation, index) => {

        const rect = props.chartGroup.querySelector(
            `.${SHADING_CLASS} [data-annotation-shading="${index}"]`
        );

        if (!rect) return null;

        const times = getShadedTimes(annotation, props.xScale.getDomain());

        rect.setAttribute("display", times ? "inline" : "none");

        if (!times) return null;

        const left = getPixel(props, times.start);
        const right = getPixel(props, times.end);

        Ren.Svg.setAttrs(rect, {
            "x": left,
            "y": 0,
            "width": Math.max(0, right - left),
            "height": getPlotSize(props).height
        });

        return { left, right };
    };

    /**
     * Places everything the chart's annotations draw, at the size the chart is now shown at.
     */
    const layout = (props) => {

        const notes = props.chartGroup?.querySelector("." + NOTES_CLASS);

        if (!notes || !props.xScale) return;

        const annotations = getAnnotations(props);
        const fontFamily = getComputedStyle(notes).fontFamily || "sans-serif";

        for (let i = 0; i < annotations.length; i++) {

            if (!isObject(annotations[i])) continue;

            const shading = layoutShading(props, annotations[i], i);
            const group = notes.querySelector(`[data-annotation-index="${i}"]`);

            if (!group) continue;

            const note = getNoteText(
                annotations[i],
                shading ? shading.right - shading.left : null,
                fontFamily
            );

            // One whose dates are all out of range is left out with them.
            const box = shading || !isShading(annotations[i])
                ? getNotePlace(props, annotations[i], shading, note)
                : null;

            group.setAttribute("display", box ? "inline" : "none");

            if (!box) continue;

            const text = group.querySelector("text");
            text.textContent = "";

            for (let j = 0; j < note.lines.length; j++) {

                Ren.Svg.append(text, "tspan", {
                    "x": PADDING_PX,
                    "y": PADDING_PX + LINE_HEIGHT_PX * j + FONT_SIZE_PX,
                    "font-weight": note.lines[j].isBold ? "bold" : "normal"
                }).textContent = note.lines[j].text;
            }

            Ren.Svg.setAttrs(group.querySelector(".ren-annotation__box"), {
                "width": note.width,
                "height": note.height
            });

            placeNote(group, box, shading);

            // Kept for dragging, which moves the note without laying it out again.
            group._renAnnotationLayout = { box, shading };
        }
    };

    /**
     * Sets the chart's annotations, saving them with it.
     */
    const setAnnotations = (visualisation, props, annotations, redraw) => {

        props.annotations = annotations;

        if (!visualisation) {

            if (redraw) redraw();
            return;
        }

        visualisation.annotations = annotations;
        Ren.VisualisationSettingsSynchroniser.commitChange(visualisation, redraw);
    };

    /**
     * Gets the position a pixel within the plot stands for, to be saved with an annotation.
     */
    const getPositionAt = (props, x, y) => {

        const plot = getPlotSize(props);
        const domain = props.xScale.getDomain();
        const days = (domain[1].getTime() - domain[0].getTime()) / DAY_MILLISECONDS;
        const unit = days >= MIN_DAYS_TO_PLACE_BY_DAY ? DAY_MILLISECONDS : 60 * 1000;
        const time = props.xScale.getValue(x / (props.scaleX || 1)).getTime();

        // Rounded into the range, as a note at a date before it would be left out.
        const roundedTime = clamp(
            Math.round(time / unit) * unit,
            Math.ceil(domain[0].getTime() / unit) * unit,
            Math.floor(domain[1].getTime() / unit) * unit
        );

        return {
            date: formatSortableDateTime(new Date(roundedTime)).replace(" 00:00:00", ""),
            top: Math.round(clamp(y / plot.height, 0, 1) * 1000) / 1000
        };
    };

    /**
     * Gets the chart's annotations with the one at an index replaced, removed where the
     * replacement is null, or added where the index is null.  The chart's own are left as they
     * were.
     */
    const withAnnotation = (annotations, index, replacement) => {

        const changed = annotations.slice();

        if (index === null) {
            changed.push(replacement);
        }
        else if (replacement) {

            changed[index] = replacement;
        }
        else {

            changed.splice(index, 1);
        }

        return changed;
    };

    const setAnnotation = (visualisation, props, index, annotation) => setAnnotations(
        visualisation,
        props,
        withAnnotation(getAnnotations(props), index, annotation),
        props.redrawChart
    );

    /**
     * Opens the editor on an annotation, or on a new one to be added where the index is null.
     */
    const edit = (visualisation, props, index, newAnnotation) => {

        const annotation = index === null ? newAnnotation || {} : getAnnotations(props)[index];

        if (!isObject(annotation)) return;

        const colour = getColour(annotation, index ?? getAnnotations(props).length);

        Ren.CreateDateValueChartAnnotationPopupWindow({
            title: index === null ? "Add annotation" : "Edit annotation",
            annotation,

            // A colour picker takes only a hex colour, not a name.
            colour: Ren.Colours.scaleBrightness(colour, 1) || COLOURS[0],
            onApply: (edited) => setAnnotation(visualisation, props, index, edited),
            onRemove: index === null
                ? null
                : () => setAnnotation(visualisation, props, index, null)
        });
    };

    const onNotePressed = (props, group, index, event) => {

        if (event.button !== 0) return;

        // Neither the chart's own dragging, which picks out dates, nor text selection starts here.
        event.stopPropagation();
        event.preventDefault();

        const layoutAtStart = group._renAnnotationLayout;

        if (!layoutAtStart) return;

        const start = Ren.Svg.pointer(event, props.chartGroup);
        const { box, shading } = layoutAtStart;
        const plot = getPlotSize(props);
        let movedBox = null;

        const onMouseMove = (moveEvent) => {

            const pointer = Ren.Svg.pointer(moveEvent, props.chartGroup);
            const dx = pointer[0] - start[0];
            const dy = pointer[1] - start[1];

            if (!movedBox && Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;

            movedBox = {
                x: clamp(box.x + dx, 0, plot.width - box.width),
                y: clamp(box.y + dy, 0, plot.height - box.height),
                width: box.width,
                height: box.height
            };

            placeNote(group, movedBox, shading);
        };

        const onMouseUp = () => {

            document.removeEventListener("mousemove", onMouseMove);
            document.removeEventListener("mouseup", onMouseUp);

            const annotation = getAnnotations(props)[index];

            if (!movedBox || !annotation) return;

            const position = getPositionAt(props, movedBox.x, movedBox.y);

            setAnnotations(
                props.visualisation,
                props,
                withAnnotation(
                    getAnnotations(props),
                    index,
                    Object.assign({}, annotation, { position })
                )
            );

            layout(props);
        };

        document.addEventListener("mousemove", onMouseMove);
        document.addEventListener("mouseup", onMouseUp);
    };

    const renderNote = (props, notes, annotation, index) => {

        const colour = getColour(annotation, index);
        const textColour = Ren.Colours.scaleBrightness(colour, TEXT_BRIGHTNESS) || colour;

        const group = Ren.Svg.append(notes, "g", {
            "class": "ren-annotation",
            "data-annotation-index": index
        });

        Ren.Svg.append(group, "line", {
            "class": "ren-annotation__connector",
            "stroke": colour,
            "stroke-width": 1.5,
            "pointer-events": "none"
        });

        Ren.Svg.append(group, "circle", {
            "class": "ren-annotation__connector-end",
            "r": 2.5,
            "fill": colour,
            "pointer-events": "none"
        });

        const note = Ren.Svg.append(group, "g", { "class": "ren-annotation__note" });

        // Nothing to see, but gives the note a solid area to be dragged by.
        Ren.Svg.append(note, "rect", {
            "class": "ren-annotation__box",
            "fill": "transparent"
        });

        Ren.Svg.append(note, "text", {
            "class": "ren-annotation__text",
            "font-size": FONT_SIZE_PX,
            "fill": textColour,
            "stroke": "#FFFFFF",
            "stroke-width": 3,
            "stroke-opacity": 0.8,
            "stroke-linejoin": "round",
            "paint-order": "stroke"
        });

        note.addEventListener("mousedown", event => onNotePressed(props, group, index, event));

        // A click on the chart can filter by the period under it, and a double-click undo a zoom.
        note.addEventListener("click", event => event.stopPropagation());

        note.addEventListener("dblclick", event => {

            event.stopPropagation();
            edit(props.visualisation, props, index);
        });
    };

    /**
     * Draws the annotations afresh on every redraw: the shading behind everything else in the
     * plot, and the notes in front of it, where they can be dragged.
     */
    const render = (props) => {

        const annotations = getAnnotations(props);

        if (annotations.length === 0 || !props.chartGroup || !props.xScale) return;
        if (!isAvailable(props)) return;

        const shading = Ren.Svg.append(props.chartGroup, "g", {
            "class": SHADING_CLASS,
            "pointer-events": "none"
        });

        props.chartGroup.insertBefore(shading, props.chartGroup.firstChild);

        const notes = Ren.Svg.append(props.chartGroup, "g", { "class": NOTES_CLASS });

        for (let i = 0; i < annotations.length; i++) {

            const annotation = annotations[i];

            if (!isObject(annotation)) continue;

            if (isShading(annotation)) {

                Ren.Svg.append(shading, "rect", {
                    "data-annotation-shading": i,
                    "fill": getColour(annotation, i),
                    "fill-opacity": SHADING_OPACITY
                });
            }

            if (annotation.label || annotation.text) renderNote(props, notes, annotation, i);
        }

        layout(props);
    };

    return {
        isAvailable,
        getAnnotations,
        getShadedTimes,
        getName,
        getConnector,
        wrapText,
        withAnnotation,
        getPositionAt,
        getPlotSize,
        setAnnotations,
        setAnnotation,
        edit,
        layout,
        render
    };
})();
