/**
 * Draws a chart across a category or number column rather than dates: a bar chart of each
 * category's values, or a histogram of a number column's values in bins of equal width.
 *
 * The chart is drawn over dates, so each category or bin is given a slot: a day of its own, the
 * first slot on the day every row of a chart without a date column is given.  The days' bars and
 * points are drawn as they are for a chart binned by day, and the axis labels the slots with what
 * they stand for.  The features that only mean something of dates - date ranges, markers, the
 * previous year and the like - are left off, as they are for an all-time chart.
 */
Ren.DateValueChart_SlotAxis = (() => {

    const XAxisType = Object.freeze({
        Date: "Date",
        Category: "Category",
        Number: "Number"
    });

    // The most categories drawn, the least of the rest gathered into one.
    const MAX_CATEGORIES = 50;

    // The most bins a histogram draws at once, the rest left to be panned to, and the most its
    // data can be cut into, its bins widened to keep within it.  Bins narrow enough to show detail
    // where most of the values crowd together can then be had even where a few lie far off.  And
    // how many it is drawn with where no width is given.
    const MAX_BINS = 200;
    const MAX_BINS_ACROSS_DATA = 10000;
    const TARGET_BIN_COUNT = 12;

    // Where most of the values crowd together, short of a few far off, the share of them a
    // histogram drawn with no width given has about TARGET_BIN_COUNT bins across, and the most bins
    // that leaves across all its data.
    const BULK_SHARE = 0.95;
    const MAX_DEFAULT_BINS = 48;

    const OTHER_LABEL = "Other";

    const MS_PER_DAY = 86400000;

    /**
     * Gets a value indicating whether an x axis type draws slots rather than dates.
     */
    const isSlotAxisType = (xAxisType) =>
        xAxisType === XAxisType.Category || xAxisType === XAxisType.Number;

    /**
     * Gets the date the slot with the given index is drawn at.
     */
    const getSlotDate = (index) => Ren.DateUtils.addDaysToSortableDate(
        Ren.DateValueChart_GroupingEntries.NO_DATE_VALUE,
        index
    );

    /**
     * Gets the index of the slot a date of the chart's axis falls in, or null for none.
     */
    const getSlotIndex = (date) => {

        const time = date instanceof Date
            ? date.getTime()
            : Ren.DateUtils.parseDateTimeUniversal(date)?.getTime();

        if (time == null || isNaN(time)) return null;

        const firstTime = Ren.DateUtils.parseDateTimeUniversal(
            Ren.DateValueChart_GroupingEntries.NO_DATE_VALUE
        ).getTime();

        // Rounded, as a day the clocks change on is an hour shorter or longer.
        return Math.round((time - firstTime) / MS_PER_DAY);
    };

    /**
     * Gets what the slot a date falls in is labelled with, or null where it is none of the
     * chart's.
     */
    const getSlotLabel = (props, date) => {

        const index = getSlotIndex(date);
        const labels = props.slotAxis?.labels;

        if (index == null || !labels || index < 0 || index >= labels.length) return null;

        return labels[index];
    };

    /**
     * Gets a value indicating whether a chart is drawn as a histogram, across bins of a number
     * column's values.
     */
    const isHistogram = (props) => isHistogramType(props?.slotAxis?.type);

    /**
     * Gets a value indicating whether an x axis type draws a histogram.
     */
    const isHistogramType = (xAxisType) => xAxisType === XAxisType.Number;

    /**
     * Gets the number at a histogram's bin edge on a date: the left edge of the bin drawn there,
     * or, a day past the last bin, the right edge of that bin.  Null for any other date.
     */
    const getEdgeLabel = (props, date) => {

        const slotAxis = props.slotAxis;
        const index = getSlotIndex(date);

        if (index == null || index < 0 || index > slotAxis.labels.length) return null;

        return formatEdge(slotAxis.firstEdge + index * slotAxis.binWidth);
    };

    /**
     * Gets a bin width of 1, 2, 2.5 or 5 times a power of ten that cuts the span into about as many
     * bins as are drawn by default.
     */
    const getNiceBinWidth = (min, max, targetCount = TARGET_BIN_COUNT) => {

        const span = max - min;

        if (!(span > 0)) return 1;

        const rawWidth = span / targetCount;
        const magnitude = Math.pow(10, Math.floor(Math.log10(rawWidth)));
        const normalised = rawWidth / magnitude;

        const niceNormalised = normalised <= 1 ? 1
            : normalised <= 2 ? 2
                : normalised <= 2.5 ? 2.5
                    : normalised <= 5 ? 5
                        : 10;

        return niceNormalised * magnitude;
    };

    /**
     * Gets the bin width a histogram of the given numbers, from min to max, is drawn with where no
     * width is given: one cutting the span of most of them (see BULK_SHARE) into about
     * TARGET_BIN_COUNT bins, so a few values far off don't leave the rest crowded into a bin or
     * two.  It is no narrower than cuts the whole span into MAX_DEFAULT_BINS, nor than 1 where the
     * numbers are all whole, and no wider than cuts it into TARGET_BIN_COUNT.
     */
    const getDefaultBinWidth = (numbers, min, max) => {

        const widest = getNiceBinWidth(min, max);
        const narrowest = getNiceBinWidth(min, max, MAX_DEFAULT_BINS);

        // Rounded up, so none of a few values is taken to be far off.
        const sorted = Float64Array.from(numbers).sort();
        const bulkMax = sorted[Math.ceil((sorted.length - 1) * BULK_SHARE)];
        const bulkWidth = bulkMax > min ? getNiceBinWidth(min, bulkMax) : 0;

        const leastWholeWidth = numbers.every(Number.isInteger) ? 1 : 0;

        return Math.min(widest, Math.max(narrowest, bulkWidth, leastWholeWidth));
    };

    /**
     * Gets the bin widths a histogram of values from min to max can usefully be drawn with,
     * narrowest first: each of 1, 2, 2.5 or 5 times a power of ten, from one cutting the span into
     * about half the most bins it can be cut into, to one wide enough to hold it all in a bin or
     * two.
     */
    const getBinWidthChoices = (min, max) => {

        const span = max - min;

        if (!(span > 0)) return [1];

        const widths = [];
        const multiples = [1, 2, 2.5, 5];
        const narrowest = getNiceBinWidth(min, max, MAX_BINS_ACROSS_DATA / 2);
        let magnitude = Math.pow(10, Math.floor(Math.log10(narrowest)));

        while (widths.length === 0 || widths[widths.length - 1] < span) {

            for (const multiple of multiples) {

                const width = Number((multiple * magnitude).toPrecision(12));
                const isWideEnough = widths.length > 0 && widths[widths.length - 1] >= span;

                if (width >= narrowest && !isWideEnough) widths.push(width);
            }

            magnitude *= 10;
        }

        return widths;
    };

    /**
     * Gets a number written as a bin edge, without the noise of floating point arithmetic.
     */
    const formatEdge = (value) => String(Number(value.toPrecision(12)));

    /**
     * Gets the number a row holds in a column, or null where it holds none.
     */
    const readNumber = (row, columnKey) => {

        const value = row[columnKey];

        if (Ren.IsNullOrEmpty(value)) return null;

        const number = typeof value === "number" ? value : Ren.TextUtils.parseFloat(value);

        return number === null || isNaN(number) || !isFinite(number) ? null : number;
    };

    /**
     * Gets a histogram's slots: a bin of the given width, or else one of a nice width, for each
     * step from the bin the least value falls in to that of the greatest, empty bins and all, as {
     * getSlotIndex(row), labels, binWidth, firstEdge, valueExtent }.  A row holding no number falls
     * in none.
     *
     * Given a range, { from, to }, only the bins it overlaps are drawn, and the rows of the rest
     * fall in none.  No more than MAX_BINS are drawn: those in the middle of the range, or the
     * first, where there is none.  fullExtent and shownExtent are the edges of every bin and of
     * those drawn, and step the bins' width (see Ren.DateValueChart_SlotRange).
     */
    const buildNumberSlots = (rows, columnKey, binWidth, range) => {

        let min = Infinity;
        let max = -Infinity;
        const numbers = [];

        for (let i = 0; i < rows.length; i++) {

            const number = readNumber(rows[i], columnKey);

            if (number === null) continue;

            numbers.push(number);

            if (number < min) min = number;
            if (number > max) max = number;
        }

        if (min === Infinity) {

            return {
                getSlotIndex: () => null,
                labels: [],
                binWidth: null,
                firstEdge: null,
                valueExtent: null,
                fullExtent: null,
                shownExtent: null,
                step: null
            };
        }

        let width = binWidth > 0 ? Number(binWidth) : getDefaultBinWidth(numbers, min, max);

        if ((max - min) / width >= MAX_BINS_ACROSS_DATA) {
            width = getNiceBinWidth(min, max, MAX_BINS_ACROSS_DATA / 2);
        }

        const dataFirstBin = Math.floor(min / width);
        const dataLastBin = Math.floor(max / width);
        let firstBin = dataFirstBin;
        let lastBin = dataLastBin;

        if (range) {

            const rangeFirstBin = Math.max(dataFirstBin, Math.floor(range.from / width + 1e-9));
            const rangeLastBin = Math.min(dataLastBin, Math.ceil(range.to / width - 1e-9) - 1);

            // A range the data has moved away from shows it all.
            if (rangeFirstBin <= rangeLastBin) {

                firstBin = rangeFirstBin;
                lastBin = rangeLastBin;
            }
        }

        // More bins than can be told apart are left to be panned to.
        if (lastBin - firstBin + 1 > MAX_BINS) {

            if (range) {

                const middleBin = Math.floor((firstBin + lastBin + 1) / 2);

                firstBin = Math.max(dataFirstBin, middleBin - MAX_BINS / 2);
            }

            lastBin = Math.min(dataLastBin, firstBin + MAX_BINS - 1);
            firstBin = lastBin - MAX_BINS + 1;
        }

        const labels = [];

        for (let bin = firstBin; bin <= lastBin; bin++) {

            labels.push(formatEdge(bin * width) + "–" + formatEdge((bin + 1) * width));
        }

        return {
            getSlotIndex: (row) => {

                const number = readNumber(row, columnKey);

                if (number === null) return null;

                const bin = Math.floor(number / width);

                return bin < firstBin || bin > lastBin ? null : bin - firstBin;
            },
            labels,
            binWidth: width,
            firstEdge: firstBin * width,
            valueExtent: [min, max],
            fullExtent: [dataFirstBin * width, (dataLastBin + 1) * width],
            shownExtent: [firstBin * width, (lastBin + 1) * width],
            step: width
        };
    };

    /**
     * Gets a bar chart's slots: one per value of the category column, as { getSlotIndex(row),
     * labels }.  The categories are ordered by rankValueOf(rows), greatest first, or by name where
     * categoryOrder is "Name".  Past the most that are drawn, the least are gathered into one,
     * drawn last.  options can set the most drawn, { limit }, the least then gathered into one
     * only where there are more than that, and can leave that one out, { isOtherShown: false },
     * its rows then falling in none.  categoryCount is how many categories there are in all.
     *
     * Given a range, { from, to }, only the categories at those positions are drawn, counting from
     * 0, and the rows of the rest fall in none.  values are the drawn categories' and keptValues
     * those of every category but the one gathering the rest.  fullExtent and shownExtent are the
     * positions of every category and of those drawn (see Ren.DateValueChart_SlotRange).
     */
    const buildCategorySlots = (rows, columnKey, categoryOrder, rankValueOf, range, options) => {

        const rowsByValue = new Map();

        for (let i = 0; i < rows.length; i++) {

            const value = rows[i][columnKey];
            const key = value === null || value === undefined ? "" : String(value);
            const valueRows = rowsByValue.get(key);

            if (valueRows) {
                valueRows.push(rows[i]);
            }
            else {

                rowsByValue.set(key, [rows[i]]);
            }
        }

        const categories = [];

        rowsByValue.forEach((valueRows, value) => {

            const rank = rankValueOf ? rankValueOf(valueRows) : valueRows.length;

            categories.push({
                value,
                rank: typeof rank === "number" && !isNaN(rank) ? rank : -Infinity
            });
        });

        // By value, so that the categories gathered into one are the least whatever the order.
        categories.sort((a, b) => b.rank - a.rank || compareNames(a.value, b.value));

        const limit = options?.limit > 0 ? Math.floor(options.limit) : null;
        const isGathered = categories.length > (limit ?? MAX_CATEGORIES);
        const keptCount = limit ?? MAX_CATEGORIES - 1;
        const kept = isGathered ? categories.slice(0, keptCount) : categories;
        const isOtherDrawn = isGathered && options?.isOtherShown !== false;

        if (categoryOrder === "Name") kept.sort((a, b) => compareNames(a.value, b.value));

        const indexByValue = new Map();
        const labels = [];
        const values = [];

        for (let i = 0; i < kept.length; i++) {

            indexByValue.set(kept[i].value, i);
            labels.push(Ren.ValueDisplayLabel(kept[i].value));
            values.push(kept[i].value);
        }

        const fullOtherIndex = isOtherDrawn ? kept.length : null;

        if (isOtherDrawn) labels.push(OTHER_LABEL);

        const count = labels.length;
        let from = 0;
        let to = count;

        if (range) {

            const rangeFrom = Math.max(0, Math.floor(range.from));
            const rangeTo = Math.min(count, Math.ceil(range.to));

            // A range the data has moved away from shows it all.
            if (rangeFrom < rangeTo) {

                from = rangeFrom;
                to = rangeTo;
            }
        }

        const otherIndex = fullOtherIndex !== null && fullOtherIndex >= from && fullOtherIndex < to
            ? fullOtherIndex - from
            : null;

        return {
            getSlotIndex: (row) => {

                const value = row[columnKey];
                const key = value === null || value === undefined ? "" : String(value);
                const index = indexByValue.has(key) ? indexByValue.get(key) : fullOtherIndex;

                return index === null || index < from || index >= to ? null : index - from;
            },
            labels: labels.slice(from, to),
            values: values.slice(from, to),
            keptValues: values,
            otherIndex,
            categoryCount: categories.length,
            fullExtent: [0, count],
            shownExtent: [from, to],
            step: 1
        };
    };

    const nameCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

    const compareNames = (a, b) => nameCollator.compare(a, b);

    /**
     * Gets the chart's slot axis settings from the visualisation, resolving its x column, or null
     * where it is drawn over dates.
     */
    const getSlotAxisSettings = (visualisation, columnResolver) => {

        if (!isSlotAxisType(visualisation.xAxisType) || !columnResolver) return null;

        const columnIndex = visualisation.xColumn != null
            ? columnResolver.getColumnIndex(visualisation.xColumn)
            : null;

        if (columnIndex == null) return null;

        const columnKey = columnResolver.getColumnIdOrHeading(columnIndex);

        return {
            type: visualisation.xAxisType,
            columnKey,
            columnHeading: columnResolver.getColumnHeading(columnIndex),
            binWidth: visualisation.xBinWidth > 0 ? Number(visualisation.xBinWidth) : null,
            categoryOrder: visualisation.categoryOrder === "Name" ? "Name" : "Value",
            categoryLimit: visualisation.categoryLimit > 0
                ? Math.floor(visualisation.categoryLimit)
                : null,
            isOtherCategoryShown: visualisation.showOtherCategory !== false,
            range: Ren.DateValueChart_SlotRange.readStoredRange(visualisation.xRange)
        };
    };

    /**
     * Gets what the chart is drawn from of a compiled entry's slot axis, as props.slotAxis, or
     * null where it is drawn over dates.
     */
    const getSlotAxisProps = (groupingEntry) => groupingEntry?.slotAxis
        ? {
            type: groupingEntry.slotAxis.type,
            columnKey: groupingEntry.slotAxis.columnKey,
            columnHeading: groupingEntry.slotAxis.columnHeading,
            labels: groupingEntry.slotLabels ?? [],
            values: groupingEntry.slotValues ?? null,
            otherIndex: groupingEntry.slotOtherIndex ?? null,
            categoryCount: groupingEntry.slotCategoryCount ?? null,
            categoryLimit: groupingEntry.slotAxis.categoryLimit ?? null,
            isOtherCategoryShown: groupingEntry.slotAxis.isOtherCategoryShown !== false,
            binWidth: groupingEntry.slotBinWidth ?? null,
            firstEdge: groupingEntry.slotFirstEdge ?? null,
            valueExtent: groupingEntry.slotValueExtent ?? null,
            keptValues: groupingEntry.slotKeptValues ?? null,
            fullExtent: groupingEntry.slotFullExtent ?? null,
            shownExtent: groupingEntry.slotShownExtent ?? null,
            step: groupingEntry.slotStep ?? null
        }
        : null;

    /**
     * Gets the row filter predicates for the rows a slot was drawn from: those of its category,
     * those of no drawn category for the slot gathering the rest, or those of its bin.  Null where
     * the date falls in no slot.
     */
    const buildSlotPredicates = (slotAxis, column, date) => {

        const index = getSlotIndex(date);

        if (index == null || index < 0 || index >= slotAxis.labels.length) return null;

        if (slotAxis.type === XAxisType.Number) {

            const low = slotAxis.firstEdge + index * slotAxis.binWidth;
            const high = low + slotAxis.binWidth;

            // In slots of their own, as two compare filters on a column in one slot are ORed.
            return [
                { type: "compare", column, operator: "greaterThanOrEqual", value: formatEdge(low) },
                { type: "compare", column, operator: "lessThan", value: formatEdge(high), slot: 1 }
            ];
        }

        const values = slotAxis.values ?? [];

        // Every named category, drawn or not, so that only the rows gathered into "Other" are kept.
        if (index === slotAxis.otherIndex) {

            return [{
                type: "excludeCombinations",
                columns: [column],
                tuples: (slotAxis.keptValues ?? values).map(value => [value])
            }];
        }

        return [{ type: "includeCombinations", columns: [column], tuples: [[values[index]]] }];
    };

    return {
        XAxisType,
        MAX_CATEGORIES,
        MAX_BINS,
        OTHER_LABEL,
        isSlotAxisType,
        getSlotDate,
        getSlotIndex,
        getSlotLabel,
        isHistogram,
        isHistogramType,
        getEdgeLabel,
        formatEdge,
        readNumber,
        getNiceBinWidth,
        getDefaultBinWidth,
        getBinWidthChoices,
        buildNumberSlots,
        buildCategorySlots,
        getSlotAxisSettings,
        getSlotAxisProps,
        buildSlotPredicates
    };
})();
