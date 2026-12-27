/**
 * The page's background, from the report settings' pageBackground: a colour, an image, or an image
 * over a colour.
 * { colour, imageUrl, scaling, position, isRepeated, scrollsWithPage }, all optional. The last four
 * are how the image is laid out.
 */
Ren.PageBackground = (() => {

    const SCALINGS = [
        { name: "cover", text: "Fill the page", size: "cover" },
        { name: "contain", text: "Fit within the page", size: "contain" },
        { name: "stretch", text: "Stretch to the page", size: "100% 100%" },
        { name: "original", text: "Original size", size: "auto" }
    ];

    const POSITIONS = [
        { name: "center", text: "Centre" },
        { name: "top", text: "Top" },
        { name: "bottom", text: "Bottom" },
        { name: "left", text: "Left" },
        { name: "right", text: "Right" },
        { name: "left top", text: "Top left" },
        { name: "right top", text: "Top right" },
        { name: "left bottom", text: "Bottom left" },
        { name: "right bottom", text: "Bottom right" }
    ];

    const DEFAULT_SCALING = SCALINGS[0].name;
    const DEFAULT_POSITION = POSITIONS[0].name;

    const hasName = (options, name) => options.some(option => option.name === name);

    /**
     * Gets a pageBackground setting with only what it can hold, leaving out the defaults, or null
     * where that leaves no background.
     */
    const normalise = (pageBackground) => {

        const colour = pageBackground?.colour;
        const imageUrl = pageBackground?.imageUrl;
        const normalised = {};

        if (typeof colour === "string" && Ren.Colours.toRgb(colour)) {

            normalised.colour = colour.trim();
        }

        if (typeof imageUrl === "string" && imageUrl) {

            const { scaling, position, isRepeated, scrollsWithPage } = pageBackground;

            normalised.imageUrl = imageUrl;

            if (scaling !== DEFAULT_SCALING && hasName(SCALINGS, scaling)) {
                normalised.scaling = scaling;
            }

            if (position !== DEFAULT_POSITION && hasName(POSITIONS, position)) {
                normalised.position = position;
            }

            if (isRepeated === true) normalised.isRepeated = true;
            if (scrollsWithPage === true) normalised.scrollsWithPage = true;
        }

        return Ren.ObjectUtils.isEmptyObject(normalised) ? null : normalised;
    };

    /**
     * Gets the address of an image, whose URL starts with / where it is on the page's own server.
     */
    const getImageSource = (imageUrl) => {

        const isOnPageServer = imageUrl.startsWith("/") && !imageUrl.startsWith("//");

        return isOnPageServer ? Ren.HostUrls.reportUrl(imageUrl) : imageUrl;
    };

    // Escaped, so that a URL from report settings can't end the string it is written in.
    const getCssUrl = (source) =>
        "url(\"" + source.replace(/["\\\n\r\f]/g, encodeURIComponent) + "\")";

    /**
     * Gets the CSS rules that show a background, given as it is held in the settings.
     */
    const getStyles = (pageBackground) => {

        if (!pageBackground) return [];

        const { colour, imageUrl } = pageBackground;
        const declarations = [];

        if (colour) {

            const { red, green, blue } = Ren.Colours.toRgb(colour);

            declarations.push(`background-color: ${Ren.Colours.rgbToHex(red, green, blue)};`);
        }

        if (imageUrl) {

            const source = getImageSource(imageUrl);
            const inlinedSource = Ren.ReportImageInliner?.getInlinedImage(source);
            const scaling = pageBackground.scaling || DEFAULT_SCALING;

            declarations.push(
                `background-image: ${getCssUrl(inlinedSource || source)};`,
                `background-size: ${SCALINGS.find(option => option.name === scaling).size};`,
                `background-position: ${pageBackground.position || DEFAULT_POSITION};`,
                `background-repeat: ${pageBackground.isRepeated ? "repeat" : "no-repeat"};`,
                `background-attachment: ${pageBackground.scrollsWithPage ? "scroll" : "fixed"};`
            );
        }

        return [

            // The body's background is drawn over the whole window, but sized by this element.
            ":root { min-height: 100%; }",
            `:root > body { ${declarations.join(" ")} }`
        ];
    };

    return {
        DEFAULT_POSITION,
        DEFAULT_SCALING,
        POSITIONS,
        SCALINGS,
        getImageSource,
        getStyles,
        normalise
    };
})();
