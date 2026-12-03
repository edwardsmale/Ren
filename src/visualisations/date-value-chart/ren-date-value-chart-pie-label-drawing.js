/**
 * Writes and moves the text of the labels of a chart drawn as pies, shortens a label too long for
 * its room, and shows a label and its connector once placed.
 */
Ren.DateValueChart_PieLabelDrawing = (() => {

    const INSIDE_CLASS = "ren-pie-label--inside";

    const LINE_HEIGHT_EMS = 1.15;

    /**
     * Writes a label's lines into its text node, a tspan each, stacked so that the block of them
     * is centred on the text node's y.
     */
    const writeLines = (textNode, lines) => {

        textNode.textContent = "";

        const firstDy = -(lines.length - 1) / 2 * LINE_HEIGHT_EMS;

        for (let i = 0; i < lines.length; i++) {

            const lineNode = Ren.Svg.append(textNode, "tspan", {
                "dy": (i === 0 ? firstDy : LINE_HEIGHT_EMS) + "em"
            });

            lineNode.textContent = lines[i];
        }
    };

    /** Rewrites a label's first line, leaving any below it, as when it is shortened. */
    const setFirstLine = (textNode, text) => {

        textNode.firstElementChild.textContent = text;
    };

    /** Moves a label's text, every line of it, the x of each being its own. */
    const placeText = (textNode, x, y) => {

        textNode.setAttribute("x", x);
        textNode.setAttribute("y", y);

        for (let i = 0; i < textNode.children.length; i++) {
            textNode.children[i].setAttribute("x", x);
        }
    };

    const showLabel = (label, box, isInside) => {

        label.groupNode.style.display = "";
        placeText(label.textNode, (box.left + box.right) / 2, (box.top + box.bottom) / 2);
        label.textNode.style.textAnchor = "";
        label.textNode.classList.toggle(INSIDE_CLASS, isInside);
    };

    const showConnector = (label, points) => {

        label.connectorNode.style.display = "";
        label.connectorNode.setAttribute("points", points.map(point => point.join(",")).join(" "));
    };

    /**
     * Measures a label drawn in full with an ellipsis after its first line, for that line to be
     * shortened by: its height, the length of each leading run of the first line's characters
     * with the ellipsis, as for Ren.ChartLabels.fitText, and the length of the longest line below
     * it, which is never shortened.  Gets null where it is not shown.
     */
    const measureForShortening = (textNode, firstLine) => {

        try {

            const box = textNode.getBBox();

            if (!box.width) return null;

            const prefixLengths = Ren.ChartLabels.measurePrefixLengths(
                textNode,
                firstLine,
                textNode.firstElementChild.getComputedTextLength()
            );

            let restWidth = 0;

            for (let i = 1; i < textNode.children.length; i++) {

                restWidth = Math.max(restWidth, textNode.children[i].getComputedTextLength());
            }

            return {
                width: Math.max(prefixLengths[firstLine.length], restWidth),
                height: box.height,
                prefixLengths,
                restWidth
            };
        }
        catch (error) {

            return null;
        }
    };

    return {
        INSIDE_CLASS,
        LINE_HEIGHT_EMS,
        writeLines,
        setFirstLine,
        placeText,
        showLabel,
        showConnector,
        measureForShortening
    };
})();
