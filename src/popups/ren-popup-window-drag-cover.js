/**
 * Covers the browser window while a popup window is dragged or resized by one of its handles, so
 * that the mouse stays over something showing the handle's cursor however fast it moves, and what
 * it passes over doesn't react to it.  The mouse moves are followed on the document, so this only
 * stands in for the handle under the mouse.  Being fixed to the browser window, rather than the
 * handle made bigger where it is, it never reaches past the page to give it scroll bars, nor is it
 * scaled down with a zoomed window.
 */
Ren.PopupWindowDragCover = (() => {

    let cover = null;

    /**
     * Covers the browser window, showing the cursor of the handle being dragged, or the cursor
     * given.
     */
    const show = (handle, cursor = null) => {

        cover ??= Ren.HtmlUtils.create("div")._addClass("ren-popup-window-drag-cover");

        cover.style.cursor = cursor ?? window.getComputedStyle(handle).cursor;

        Ren.HtmlUtils.getBody().appendChild(cover);
    };

    /**
     * Takes the cover away once the drag has ended.
     */
    const hide = () => {

        cover?.remove();
    };

    return {
        show,
        hide
    };
})();
