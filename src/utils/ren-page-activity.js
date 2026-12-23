/**
 * Tells when the page has finished catching up with a change, for the spinners shown until it has.
 */
Ren.PageActivity = (() => {

    // A gap longer than this between two checks means work ran in it, so the page hadn't settled.
    const LONG_TASK_MS = 50;

    // How many checks in a row must find nothing running before the update counts as finished.
    const QUIET_CHECKS_NEEDED = 2;

    // How many checks in a row must find nothing queued before the update counts as finished
    // however long the gaps between them, as a slow page's frames can all be further apart than
    // LONG_TASK_MS.
    const IDLE_CHECKS_NEEDED = 10;

    /**
     * Calls back once the next frame has been painted, which a requestAnimationFrame callback alone
     * runs before.
     */
    const afterNextPaint = (callback) => {

        requestAnimationFrame(() => setTimeout(callback, 0));
    };

    /**
     * Calls back once the page has caught up: no messages or redraws queued, and no long task
     * between frames, unless nothing has been queued for a while.
     */
    const whenSettled = (callback) => {

        let quietChecks = 0;
        let idleChecks = 0;
        let lastCheckTime = performance.now();

        const check = () => {

            const now = performance.now();
            const isIdle = Ren.MessageBus.isIdle() && Ren.InViewFirstQueue.isIdle();
            const isQuiet = isIdle && now - lastCheckTime < LONG_TASK_MS;

            lastCheckTime = now;
            quietChecks = isQuiet ? quietChecks + 1 : 0;
            idleChecks = isIdle ? idleChecks + 1 : 0;

            if (quietChecks >= QUIET_CHECKS_NEEDED || idleChecks >= IDLE_CHECKS_NEEDED) {

                callback();
                return;
            }

            afterNextPaint(check);
        };

        afterNextPaint(check);
    };

    return {
        afterNextPaint,
        whenSettled
    };
})();
