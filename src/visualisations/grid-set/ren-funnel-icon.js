/**
 * The funnel drawn on a grid set's simple filter buttons, with a flat top and a square stem.
 */
Ren.FunnelIcon = (() => {

    /**
     * Creates a funnel icon with the given class, which sets its size and fill.
     */
    const create = (className) => {

        const icon = document.createElementNS(Ren.Svg.NAMESPACE, "svg");
        const path = document.createElementNS(Ren.Svg.NAMESPACE, "path");

        icon.setAttribute("viewBox", "0 0 9 8");
        icon.setAttribute("aria-hidden", "true");
        icon.classList.add(className);

        path.setAttribute("d", "M0 0H9V.5L6 3.5V8H3V3.5L0 .5Z");

        icon.appendChild(path);

        return icon;
    };

    return {
        create
    };
})();
