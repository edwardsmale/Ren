describe("Ren.ChartWheel", () => {

    const wheel = (element, options) => {

        const event = new WheelEvent("wheel", Object.assign({ cancelable: true }, options));

        element.dispatchEvent(event);

        return event;
    };

    const attach = (options) => {

        const element = document.createElement("div");
        const props = {};
        const applied = [];

        document.body.appendChild(element);
        Ren.ChartWheel.attach(element, props, "wheelRun", Object.assign({
            apply: (notches, run) => applied.push({ notches, isPan: run.isPan })
        }, options));

        return { element, props, applied };
    };

    beforeEach(() => {

        jest.spyOn(window, "requestAnimationFrame").mockImplementation(callback => {

            callback();
            return 0;
        });
    });

    afterEach(() => {

        jest.restoreAllMocks();
        document.body.innerHTML = "";
    });

    test("attach_LinesScrolled_ReadAsNotches", () => {

        const { element, applied } = attach();

        wheel(element, { ctrlKey: true, deltaY: -5, deltaMode: 1 });

        expect(applied).toEqual([{ notches: -2, isPan: false }]);
    });

    test("attach_PanAfterZoom_StartsARunOfItsOwn", () => {

        const { element, props, applied } = attach();

        wheel(element, { ctrlKey: true, deltaY: -30 });
        const zoomRun = props.wheelRun;
        wheel(element, { shiftKey: true, deltaY: 60 });

        expect(props.wheelRun).not.toBe(zoomRun);
        expect(applied).toEqual([{ notches: 0.6, isPan: true }]);
    });

    test("attach_CannotZoomOut_LeftAlone", () => {

        const { element, props, applied } = attach({ canZoomOut: () => false });

        wheel(element, { ctrlKey: true, deltaY: 100 });

        expect(props.wheelRun).toBeUndefined();
        expect(applied).toEqual([]);
    });

    test("attach_PanOutsidePlot_LeftToScrollThePage", () => {

        const { element, applied } = attach({ getPlotX: () => null });

        const event = wheel(element, { shiftKey: true, deltaY: 100 });

        expect(event.defaultPrevented).toBe(false);
        expect(applied).toEqual([]);
    });
});
