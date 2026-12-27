/**
 * Holds the renderers of one kind registered through Ren.Extensions, such as cell renderers, and
 * runs them.  A renderer returns an element, so that, unlike a format function's HTML, it can have
 * event listeners of its own, and can show text from the data without escaping it.
 *
 * @param {string} extensionKind - The kind the renderers are registered as, e.g. "cellRenderer".
 * @param {string} description - What to call one in an error, e.g. "cell renderer".
 */
Ren.ElementRenderers = (extensionKind, description) => {

    const renderersByName = new Map();
    const missingNamesLogged = new Set();

    Ren.Extensions.handle(extensionKind, (registration) => {

        renderersByName.set(registration.name, registration.render);
    });

    /**
     * Gets the named renderer, or null, which is logged once, if there is none.
     */
    const getRenderer = (name) => {

        const renderer = renderersByName.get(name);

        if (renderer) return renderer;

        if (!missingNamesLogged.has(name)) {

            missingNamesLogged.add(name);

            Ren.GlobalErrorHandler.logError(
                `[ElementRenderers] No ${description} is registered as "${name}".`
            );
        }

        return null;
    };

    /**
     * Gets the element a renderer returns, or null where it returns nothing, or fails.
     */
    const renderElement = (renderer, info) => {

        try {

            const element = renderer(info) ?? null;

            if (element !== null && !(element instanceof Node)) {
                throw new TypeError(`A ${description} must return an element, or null.`);
            }

            return element;
        }
        catch (e) {

            Ren.GlobalErrorHandler.logError(
                `[ElementRenderers] Error executing ${description}:`,
                e
            );

            return null;
        }
    };

    return {
        getRenderer,
        renderElement
    };
};
