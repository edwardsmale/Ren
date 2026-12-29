/**
 * Scrolls a data grid, keeping its frozen sections in place, and holds how far it is scrolled in
 * dataGridScrollPos.
 */
Ren.DataGridScroller = (parts) => {

    const {
        visualisation,
        dataGroupingSettings,
        gridState,
        dimensions,
        containerViewport,
        dataGridSections,
        dataGridColumnLeftPositions,
        dataGridScrollPos,
        totalsRowPositioner,
        getRowLayout,
        renderNewlyVisibleRows,
        recordRenderedRows,
        updateDataGridStyles
    } = parts;

    /**
     * How the viewport's scrollTop maps to dataGridScrollPos.y, which is always the true distance
     * scrolled down the rows.  The same, unless the grid is taller than maxScrollableHeight, when
     * it scrolls only that far (see the dimension manager) and scale stretches the scroll position
     * across its rows.  The main section is then moved up by the difference, as the frozen left
     * section is moved, so its rows keep their true positions but are drawn near the viewport.
     *
     * Chrome holds CSS lengths as 32-bit floats, which can't express every pixel past 2^24, so a
     * scaled grid's scroll position is kept to whole pixels and its rows are positioned relative
     * to rowTopBase, a whole number of rowTopBaseStep near it.
     */
    const rowTopBaseStep = 1000000;
    const verticalScroll = {
        scale: 1,
        scrollTop: 0, // The scrollTop last set, to recognise the scroll event it causes.
        maxY: 0, // The furthest a scaled grid scrolls, with the bottom of its rows in view.
        toScrollTop: (y) => verticalScroll.scale === 1 ? y : Math.round(y / verticalScroll.scale)
    };

    const getColumnHeadingHeight = () =>
        visualisation.showRowAndColumnHeadings ? Ren.DataGridConstants.columnHeadingHeight : 0;

    const updateVerticalScrollScale = () => {

        const maxScrollableHeight = Ren.DataGridConstants.maxScrollableHeight;
        const viewportHeight = containerViewport.clientHeight;
        // How far the rows would scroll were the grid not clipped.  The rows start below the
        // column headings, and however far down the grid the main section sits (below the variation
        // links), whose offset counts the report tabs above the grid as well.  The last row's
        // cells, rowHeight + 2 high to overlap their neighbours' borders, overhang it by 2px.
        const mainSection = dataGridSections.dataGridMainSection;
        const mainSectionOffset = mainSection.offsetTop - (parseFloat(mainSection.style.top) || 0);
        const contentHeight = dimensions.dataGridHeight + getColumnHeadingHeight() +
            mainSectionOffset - Ren.DataGridConstants.reportTabsHeight + 2;

        const scale = dimensions.dataGridHeight > maxScrollableHeight
            ? (contentHeight - viewportHeight) / (maxScrollableHeight - viewportHeight)
            : 1;

        verticalScroll.maxY = contentHeight - viewportHeight;

        if (scale === verticalScroll.scale) return;

        verticalScroll.scale = scale;
        scrollToY(dataGridScrollPos.y);
    };

    let scrollRepaintFrame = 0;

    /**
     * Records and positions the rows a scroll rendered, once a frame, before the frame is painted.
     * Done for this grid alone, as a repaint request restyles and remeasures every grid on the
     * page, and a scroll changes neither this grid's dimensions nor any other grid.
     */
    const scheduleScrollRepaint = () => {

        if (scrollRepaintFrame) return;

        scrollRepaintFrame = requestAnimationFrame(() => {

            scrollRepaintFrame = 0;

            if (visualisation.isDestroyed) return;

            recordRenderedRows();
            updateDataGridStyles();
        });
    };

    // Repositions the frozen left and top sections so that they appear to stand still.
    const onDataGridScroll = (scrollPos) => {

        const scaled = verticalScroll.scale !== 1;
        const y = scaled ? Math.round(scrollPos.y) : scrollPos.y;
        const rowTopBase = scaled ? Math.floor(y / rowTopBaseStep) * rowTopBaseStep : 0;

        dataGridScrollPos.x = scrollPos.x;
        dataGridScrollPos.y = y;

        renderNewlyVisibleRows();

        // The rows' tops are rewritten at once, as they'd be out of step with the sections' tops
        // until the next repaint.
        if (rowTopBase !== dataGridScrollPos.rowTopBase) {

            dataGridScrollPos.rowTopBase = rowTopBase;
            updateDataGridStyles();
        }

        const scrollTop = verticalScroll.toScrollTop(y);
        verticalScroll.scrollTop = scrollTop;

        containerViewport.scrollLeft = dataGridScrollPos.x;
        containerViewport.scrollTop = scrollTop;

        dataGridSections.dataGridMainSection.style.top =
            scaled ? (scrollTop - y + rowTopBase) + "px" : "";

        dataGridSections.frozenTopSection.style.left = -scrollPos.x + "px";
        dataGridSections.frozenLeftSection.style.top = -(y - rowTopBase) + "px";

        totalsRowPositioner.positionTotalsRow(); // Done in scroll event handler to avoid lagging.

        scheduleScrollRepaint();
    };

    /**
     * Gets how far down the rows the viewport's scrollTop is.  A scaled grid keeps its scroll
     * position when the viewport reports the scrollTop it was given, which can't express every
     * position, or scrolling sideways would move it up or down a little.
     */
    const toScrollY = (scrollTop) => {

        if (verticalScroll.scale === 1) return scrollTop;
        if (Math.abs(scrollTop - verticalScroll.scrollTop) < 1) return dataGridScrollPos.y;

        return scrollTop * verticalScroll.scale;
    };

    const onViewportScroll = ({ x, y }) => onDataGridScroll({ x, y: toScrollY(y) });

    const scrollDataGridTo = (scrollPos) => {

        const maxScrollY = verticalScroll.scale !== 1 ? verticalScroll.maxY : Math.max(0,
            dimensions.dataGridHeight +
            getColumnHeadingHeight() -
            dataGridSections.frozenLeftSection_Viewport.clientHeight);

        scrollPos.y = Math.min(scrollPos.y, maxScrollY);

        onDataGridScroll(scrollPos);
    };

    /**
     * Scrolls the rows, leaving the grid where it is sideways.
     */
    const scrollToY = (y) => scrollDataGridTo({ x: dataGridScrollPos.x, y });

    /**
     * Puts the viewport back to the scroll position the grid had when it was last shown.
     */
    const restoreScrollPos = () => {

        containerViewport.scrollLeft = dataGridScrollPos.x;
        containerViewport.scrollTop = verticalScroll.toScrollTop(dataGridScrollPos.y);
    };

    /**
     * Scrolls the datagrid by the least amount that brings the given cell fully into view, clear of
     * the frozen rows and columns.
     */
    const scrollCellIntoView = (cell) => {

        const rowLayout = getRowLayout();
        const rowHeight = rowLayout.getHeight(cell.y);
        const cellTop = Math.round(rowLayout.getRowTop(cell.y) + getColumnHeadingHeight());

        let scrollY = dataGridScrollPos.y;

        if (cellTop - scrollY < dimensions.frozenHeight) {

            scrollY = cellTop - dimensions.frozenHeight;
        }
        else if (cellTop + rowHeight - scrollY > containerViewport.clientHeight) {

            scrollY = cellTop + rowHeight - containerViewport.clientHeight;
        }

        const columnIndex = dataGroupingSettings.getColIndex(cell.x);
        const cellLeft = dataGridColumnLeftPositions.columnLeftPositions[columnIndex];
        const cellWidth = gridState.columnWidths[columnIndex];

        let scrollX = dataGridScrollPos.x;

        if (cellLeft - scrollX < dimensions.frozenWidth) {

            scrollX = cellLeft - dimensions.frozenWidth;
        }
        else if (cellLeft + cellWidth - scrollX > containerViewport.clientWidth) {

            scrollX = cellLeft + cellWidth - containerViewport.clientWidth;
        }

        scrollDataGridTo({
            x: Math.max(scrollX, 0),
            y: Math.max(scrollY, 0)
        });
    };

    /**
     * Gets the height in pixels of what a wheel event's distance is measured in: a pixel, a line or
     * a page.
     */
    const getWheelUnitHeight = (deltaMode) => {

        if (deltaMode === WheelEvent.DOM_DELTA_PIXEL) return 1;

        if (deltaMode === WheelEvent.DOM_DELTA_LINE) {
            return Ren.DataGridRowHeight.getRowHeight(visualisation);
        }

        return containerViewport.clientHeight;
    };

    const scrollDownBy = (deltaY) => scrollToY(Math.max(dataGridScrollPos.y + deltaY, 0));

    // The frozen left section is fixed, so generates no scroll events for the mouse wheel.
    dataGridSections.frozenLeftSection.addEventListener("wheel", (e) => scrollDownBy(e.deltaY));

    // Scrolls a scaled grid by the wheel's distance down its rows, which the viewport would
    // otherwise multiply by the scale.  Left to the viewport when the wheel also scrolls sideways
    // or zooms.
    dataGridSections.dataGrid.addEventListener("wheel", (e) => {

        if (verticalScroll.scale === 1 || e.deltaX !== 0 || e.ctrlKey) return;
        if (dataGridSections.frozenLeftSection.contains(e.target)) return;

        e.preventDefault();

        scrollDownBy(e.deltaY * getWheelUnitHeight(e.deltaMode));
    }, { passive: false });

    return {
        onViewportScroll,
        restoreScrollPos,
        scrollCellIntoView,
        scrollDataGridTo,
        scrollToY,
        updateVerticalScrollScale
    };
};
