/**
 * Suggests the charts that suit a selection of columns, judged by what each column holds: its type,
 * and its values' granularity, range and number of distinct values.  A suggestion may use only
 * some of the selected columns, and comes with the settings it is drawn with, such as its date
 * period, split, subdivision, bar layout or series type.  The grid's chart browser previews them.
 *
 * Each suggestion is { chartTypeName, title, xAxisType, xColumn, dateColumn,
 * dateGroupCalcFunction, valueColumns, valueAxes, splitColumn, subdivideColumn, barLayout,
 * seriesChartType, aggregationType, valueFormatNames, xAxisPointCount }, where columns are keys,
 * valueColumns is empty where the chart counts rows, valueAxes, where not null, names the axis each
 * value column is drawn on, valueFormatNames, where not null, names the format each value column,
 * or the row count, is shown in, and xAxisPointCount, where not null, is the number of bars or
 * points drawn side by side across the x axis.  A pie's suggestion also has pieSliceLimit, where
 * not null the most slices it draws before gathering the rest into one.  A suggestion may have
 * chartSettings, further settings the chart is created with, such as its line layout or its pies'
 * holes.  A word cloud's suggestion also has wordColumn, the column of words it draws.
 */
Ren.DateValueChart_ChartSuggestions = (() => {

    // The most periods a chart over dates is drawn with by default, which a finer granularity is
    // coarsened to stay within, and the fewest it is worth drawing.
    const MAX_PERIODS = 60;
    const MIN_PERIODS = 3;

    // A chart over dates spans at most this many periods for each distinct date, so that few dates
    // spread over a long time aren't drawn as a few bars among many empty periods.
    const MAX_PERIODS_PER_DATE = 1.5;

    // Over more periods than this, a trend reads better as a line than as bars.
    const MAX_BAR_PERIODS = 24;

    // A bar chart of a category with names longer than this, in characters, or with more values
    // than this, reads better with its bars across, named down the left, than up from names
    // squeezed along the bottom.
    const MAX_UPRIGHT_BAR_NAME_LENGTH = 12;
    const MAX_UPRIGHT_BAR_CATEGORIES = 12;

    // The most periods a line over dates is drawn with, where the dates are fine enough to be
    // drawn at a finer period than MAX_PERIODS allows.
    const MAX_LINE_PERIODS = 400;

    // The most periods a chart over dates is suggested at.
    const MAX_TREND_PERIODS = 3;

    // The most categories drawn across a bar chart, and the most a chart is split or stacked by,
    // or a pie sliced by, before it is too crowded to read.
    const MAX_BAR_CATEGORIES = 40;
    const MAX_SPLIT_CATEGORIES = 12;
    const MAX_PIE_SLICES = 6;

    // The most of a category's rows that may hold its commonest value for it to be sliced into a
    // pie, as one with more is a circle.
    const MAX_PIE_TOP_SHARE = 0.95;

    // The radius of a pie's hole, as a share of the pie's, as the chart's Holes menu item draws it.
    const PIE_HOLE_RADIUS = 0.4;

    // The years a chart of a pie per year shows side by side, a slider beneath them stepping back
    // through the earlier ones.
    const PIE_YEARS_SHOWN = 2;

    // The fewest rows each of a column's values is in, on average, for a bar chart to be drawn
    // across it where it has more values than are drawn, the least being gathered into one bar.
    // Values that are nearly all different, such as IDs, would draw bars of one row each.
    const MIN_ROWS_PER_GATHERED_CATEGORY = 2;

    // A bar chart draws only the categories with at least this share of the commonest one's rows,
    // the rest, whose bars would be too short to see, gathered into one, where that gathers at
    // least MIN_LIMIT_GATHERED_CATEGORIES.
    const MIN_VISIBLE_CATEGORY_ROW_SHARE = 0.1;
    const MIN_LIMIT_GATHERED_CATEGORIES = 2;

    // A histogram needs enough rows, and enough distinct numbers among them, to have a shape.
    const MIN_HISTOGRAM_ROWS = 30;
    const MIN_HISTOGRAM_DISTINCT_VALUES = 12;

    // A histogram with more than this share of its values in one bin shows little but that bin,
    // as where a few values far above the rest stretch its range.
    const MAX_HISTOGRAM_TOP_BIN_SHARE = 0.5;

    // The fewest rows a period holds on average for the average of a value in each to be worth
    // drawing, rather than the few values themselves.
    const MIN_ROWS_PER_AVERAGED_PERIOD = 3;

    // A value column whose values are typically above this is shown abbreviated, as 32k, being
    // hard to read in full.
    const MAX_UNABBREVIATED_VALUE = 9999;

    // The most of a value column's size, as a share of the sum of its numbers' sizes, that may be
    // in negative numbers for it to be stacked or sliced into a pie.
    const MAX_NEGATIVE_SHARE = 0.05;

    // The most value columns drawn on one chart.
    const MAX_VALUE_COLUMNS = 4;

    // The most categories bars are subdivided by: the chart gathers all but the largest few into
    // one band anyway (see Ren.DateValueChart_SeriesSubdivisions).
    const MAX_SUBDIVIDE_CATEGORIES = MAX_BAR_CATEGORIES;

    const MAX_SUGGESTIONS = 16;

    // Value columns whose totals differ by this many times or more are drawn on different axes, as
    // the smaller would be squashed flat on the larger's.
    const MAX_SCALE_RATIO = 10;

    // Distinct values are counted only up to this, which is more than any chart here draws.
    const MAX_DISTINCT_VALUES_COUNTED = 1000;

    // The most rows a column is profiled from.  More are sampled, spread evenly through them, as
    // profiling a million rows keeps the Create menu from opening for seconds.
    const MAX_PROFILED_ROWS = 10000;

    // The average length of each period from a day up, in days, for counting the periods a range
    // of dates spans.
    const PERIOD_DAYS = {

        [Ren.DatePeriodEnum.Day]: 1,
        [Ren.DatePeriodEnum.Week]: 7,
        [Ren.DatePeriodEnum.Month]: 365.25 / 12,
        [Ren.DatePeriodEnum.Quarter]: 365.25 / 4,
        [Ren.DatePeriodEnum.Year]: 365.25
    };

    const DAY_MS = 24 * 60 * 60 * 1000;

    /**
     * Gets a value indicating whether a column has enough values for a histogram of them, given
     * its profile (see profileColumn).
     */
    const hasHistogramRows = (profile) => profile.valueCount >= MIN_HISTOGRAM_ROWS;

    /**
     * Gets the number of periods a range of dates spans, roughly, counting both ends'.
     */
    const countPeriods = (minTime, maxTime, period) => {

        const periodDays = PERIOD_DAYS[period];

        return periodDays
            ? Math.floor((maxTime - minTime) / DAY_MS / periodDays) + 1
            : Infinity;
    };

    /**
     * Gets the periods a chart over a date column is suggested at, up to MAX_TREND_PERIODS: first
     * the finest at or above the dates' granularity that spans no more than MAX_PERIODS, nor many
     * more than there are distinct dates, or the grid's own where it groups the dates by one no
     * finer than they are; then the next finer, where the dates are as fine as it and nearly as
     * many as its periods, and it spans no more than MAX_LINE_PERIODS; then the coarser ones that
     * still span MIN_PERIODS.  Where no period is coarse enough for the dates' number yet spans
     * MIN_PERIODS, the coarsest that spans MIN_PERIODS is used.  None is suggested where the dates
     * span fewer than MIN_PERIODS, as there is no trend to see.
     */
    const getTrendPeriods = (dateProfile, existingDateGroupCalcFunction) => {

        const Period = Ren.DatePeriodEnum;
        const span = (period) => countPeriods(dateProfile.minTime, dateProfile.maxTime, period);

        const maxDensePeriods =
            Math.max(MIN_PERIODS, Math.ceil(dateProfile.distinctCount * MAX_PERIODS_PER_DATE));

        const maxPeriods = Math.min(MAX_PERIODS, maxDensePeriods);

        // Times of day are charted by the day at the finest.
        const finestPeriod = Math.max(dateProfile.datePeriod, Period.Day);
        let period = finestPeriod;

        while (period < Period.Year && span(period) > maxPeriods) period++;

        // A few dates close together span too few of any period coarse enough to leave none of
        // them sparse, so they are charted by the coarsest that spans MIN_PERIODS instead.
        while (period > finestPeriod && span(period) < MIN_PERIODS
            && span(period - 1) <= MAX_PERIODS) {

            period--;
        }

        const existingPeriod = existingDateGroupCalcFunction
            ? Ren.DatePeriodDetector.getPeriodForCalcFunction(existingDateGroupCalcFunction)
            : undefined;

        if (existingPeriod >= dateProfile.datePeriod && existingPeriod >= Period.Day
            && span(existingPeriod) >= MIN_PERIODS) {

            period = existingPeriod;
        }

        if (span(period) < MIN_PERIODS) return [];

        const periods = [period];
        const finerPeriod = period - 1;

        if (finerPeriod >= finestPeriod
            && span(finerPeriod) <= Math.min(MAX_LINE_PERIODS, maxDensePeriods)) {

            periods.push(finerPeriod);
        }

        for (let coarser = period + 1; coarser <= Period.Year; coarser++) {

            if (periods.length >= MAX_TREND_PERIODS || span(coarser) < MIN_PERIODS) break;

            periods.push(coarser);
        }

        return periods;
    };

    const getPeriodName = (period) =>
        Ren.ObjectUtils.getEnumKey(Ren.DatePeriodEnum, period);

    /**
     * Gets a value indicating whether a column's values can be added together and shared out:
     * stacked, or sliced into a pie.  Percentages can't, nor can values with more than
     * MAX_NEGATIVE_SHARE of their size in negatives, though a few, such as refunds among sales,
     * leave the totals they are added into positive.
     */
    const isAdditive = (profile) => !profile.isPercentage
        && !(profile.negativeTotal > profile.total * MAX_NEGATIVE_SHARE);

    /**
     * Gets the unit a column's numbers are in: "currency", "percentage" or "number".
     */
    const getUnit = (profile) => profile.unit ?? (profile.isPercentage ? "percentage" : "number");

    /**
     * Gets the name of the format that abbreviates numbers in a unit, as getUnit gets it.
     */
    const getAbbreviatedFormatName = (unit) => unit + "-abbreviated-auto-dp";

    /**
     * Gets a value indicating whether a category can be sliced into a pie, not nearly all its rows
     * holding one value.
     */
    const isPieCategory = (profile) => profile.topShare < MAX_PIE_TOP_SHARE;

    /**
     * Gets a pie's slice limit for a category: MAX_PIE_SLICES where it has more values, the rest
     * gathered into "Other", or null.
     */
    const getPieSliceLimit = (profile) =>
        profile.distinctCount > MAX_PIE_SLICES ? MAX_PIE_SLICES : null;

    /**
     * Gets a value indicating whether two value columns can be read off one axis: they are in the
     * same unit, and their totals differ by less than MAX_SCALE_RATIO times.
     */
    const isSameScale = (profile, otherProfile) => {

        if (getUnit(profile) !== getUnit(otherProfile)) return false;

        if (!(profile.total > 0 && otherProfile.total > 0)) return true;

        const ratio = Math.max(profile.total, otherProfile.total)
            / Math.min(profile.total, otherProfile.total);

        return ratio < MAX_SCALE_RATIO;
    };

    /**
     * Gets the axis each value column is drawn on, where they can't all be read off one.  The
     * first that isn't a percentage goes on the left, and those in other units on the right.
     * Where any in its unit isn't of the same scale as it, they are split at the widest gap
     * between their sizes, those on its side of the gap on the left and the rest on the right, so
     * that values of similar sizes share an axis.  Null where they all go on the left.
     */
    const getValueAxes = (measures) => {

        if (measures.length < 2) return null;

        const leftMeasure = measures.find(profile => !profile.isPercentage) ?? measures[0];
        const unit = getUnit(leftMeasure);

        const isSpread = measures.some(profile =>
            getUnit(profile) === unit && !isSameScale(profile, leftMeasure));

        // Totals at or above this are on the large side of the widest gap.
        let splitTotal = Infinity;

        if (isSpread) {

            const totals = measures
                .filter(profile => getUnit(profile) === unit && profile.total > 0)
                .map(profile => profile.total)
                .sort((a, b) => a - b);

            let widestRatio = 0;

            for (let i = 1; i < totals.length; i++) {

                const ratio = totals[i] / totals[i - 1];

                if (ratio > widestRatio) {

                    widestRatio = ratio;
                    splitTotal = totals[i];
                }
            }
        }

        const isLeftLarge = leftMeasure.total >= splitTotal;

        const valueAxes = measures.map(profile => {

            if (getUnit(profile) !== unit) return "rightAxis";
            if (!(profile.total > 0)) return "leftAxis";

            return (profile.total >= splitTotal) === isLeftLarge ? "leftAxis" : "rightAxis";
        });

        return valueAxes.includes("rightAxis") ? valueAxes : null;
    };

    const joinHeadings = (profiles) => {

        const headings = profiles.map(profile => profile.heading);

        return headings.length <= 1
            ? headings.join("")
            : headings.slice(0, -1).join(", ") + " and " + headings[headings.length - 1];
    };

    /**
     * Gets the number of categories a bar chart across the given category profile draws, those
     * with rows enough for their bars to be seen, or null where that would
     * gather fewer than MIN_LIMIT_GATHERED_CATEGORIES more than the chart does by default.
     */
    const getCategoryLimit = (profile) => {

        if (!(profile.visibleCategoryCount > 0)) return null;

        const maxCategories = Ren.DateValueChart_SlotAxis.MAX_CATEGORIES;
        const defaultShownCount = profile.distinctCount > maxCategories
            ? maxCategories - 1
            : profile.distinctCount;

        if (defaultShownCount - profile.visibleCategoryCount < MIN_LIMIT_GATHERED_CATEGORIES) {
            return null;
        }

        return profile.visibleCategoryCount;
    };

    /**
     * Gets the charts that suit the profiled columns (see profileColumn), most useful first:
     *
     *  - Over time, where there is a date column spanning enough periods: the values at the
     *    period that suits the dates' granularity and range, as bars, or as lines over many
     *    periods, and again at the other periods that suit them (see getTrendPeriods).
     *  - Over time, split by each column of a few categories: stacked where the values add up.
     *  - Over time, as bars subdivided by each column of categories, where the values add up.
     *  - Over time, as lines of the average of each value spread across many distinct values,
     *    where each period holds several rows, so that how a typical row changes can be seen.
     *  - Across a column of categories, as a bar chart, and stacked by a second.  One with more
     *    categories than are drawn is drawn across too, where its values repeat, the least being
     *    gathered into one bar.  Categories with too few rows for their bars to be seen are
     *    gathered so too (see MIN_VISIBLE_CATEGORY_ROW_SHARE).
     *  - Shared out between a few categories, as a pie.
     *  - As a word cloud, where the only column is one of text, and rows are counted.
     *  - Spread across their range, as a histogram, where a column of numbers has enough distinct
     *    values to have a shape, and they aren't nearly all in one of its bins (see
     *    MAX_HISTOGRAM_TOP_BIN_SHARE).  Numbers that aren't a quantity of each row, such as IDs
     *    or a month's total repeated on each of its rows, aren't spread so.
     *
     * Where no column holds numbers, the charts count rows instead, where canCountRows is set.
     * Columns with a single value, or too many categories to draw, take no part.  Value columns in
     * different units, or of very different sizes, are drawn on different axes (see
     * getValueAxes).
     */
    const getChartSuggestions = (profiles, options) => {

        const XAxisType = Ren.DateValueChart_SlotAxis.XAxisType;
        const suggestions = [];

        const dateProfile = profiles.find(profile =>
            profile.kind === "date" && profile.distinctCount > 1);

        const measures = profiles
            .filter(profile => profile.kind === "measure" && profile.valueCount > 0)
            .slice(0, MAX_VALUE_COLUMNS);

        const categories = profiles.filter(profile => profile.kind === "category"
            && profile.distinctCount > 1
            && profile.distinctCount <= MAX_BAR_CATEGORIES);

        // Categories with more values than a bar chart draws, the least gathered into one bar.
        const gatheredCategories = profiles.filter(profile => profile.kind === "category"
            && profile.distinctCount > MAX_BAR_CATEGORIES
            && profile.valueCount >= profile.distinctCount * MIN_ROWS_PER_GATHERED_CATEGORY);

        const subdivideCategories = categories
            .filter(profile => profile.distinctCount <= MAX_SUBDIVIDE_CATEGORIES)
            .sort((a, b) => a.distinctCount - b.distinctCount);

        const splitCategories = subdivideCategories
            .filter(profile => profile.distinctCount <= MAX_SPLIT_CATEGORIES);

        const countsRows = measures.length === 0;

        if (countsRows && !options?.canCountRows) return [];

        // Percentages are drawn as lines or dots rather than bars, as they don't add up across a
        // bar's height.
        const isAllPercentages = !countsRows && measures.every(profile => profile.isPercentage);

        // Gets the number of periods the date column spans.
        const countDatePeriods = (period) =>
            countPeriods(dateProfile.minTime, dateProfile.maxTime, period);

        const valueColumns = measures.map(profile => profile.key);
        const valueAxes = getValueAxes(measures);
        const valueName = countsRows ? "Rows" : joinHeadings(measures);

        // The value a chart stacks or slices: the first that adds up, or the row count.
        const additiveMeasure = measures.find(isAdditive);
        const canShareOut = countsRows || !!additiveMeasure;
        const shareValueColumns = countsRows ? [] : [additiveMeasure?.key];
        const shareValueName = countsRows ? "Rows" : additiveMeasure?.heading;

        // A pie's hole holds its total, abbreviated, as it is drawn small there.
        const holedPieSettings = canShareOut
            ? {
                pieHoleRadius: PIE_HOLE_RADIUS,
                pieTotalFormatFunction: [{
                    name: getAbbreviatedFormatName(countsRows ? "number" : getUnit(additiveMeasure))
                }]
            }
            : null;

        const add = (score, suggestion) => suggestions.push(withXAxisPointCount(withValueFormats({
            score,
            xAxisType: XAxisType.Date,
            xColumn: null,
            dateColumn: null,
            dateGroupCalcFunction: null,
            valueColumns,
            valueAxes: null,
            splitColumn: null,
            subdivideColumn: null,
            barLayout: null,
            seriesChartType: null,
            aggregationType: null,
            visualisationTypeName: "Chart",
            ...suggestion
        })));

        const profilesByKey = new Map(profiles.map(profile => [profile.key, profile]));
        const rowCount = Math.max(0, ...profiles.map(profile => profile.valueCount));

        // Gets a value indicating whether a suggestion is drawn across periods or categories,
        // rather than across counts of its values, as a histogram is.
        const isDrawnAcrossPeriodsOrCategories = (suggestion) =>
            suggestion.xAxisType === XAxisType.Date || suggestion.xAxisType === XAxisType.Category;

        // Gets the number of places along its x axis a suggestion draws values at: one for each
        // period and category it is drawn across, and each subdivision of them.
        const countXAxisPlaces = (suggestion) => countSuggestionPeriods(suggestion)
            * countXCategories(suggestion)
            * countCategories(suggestion.subdivideColumn);

        /**
         * Gets how many values a suggestion draws of each value column: one for each period and
         * category it is drawn across, split or subdivided by.  Returns null where it draws counts
         * of each column's values, as a histogram does.
         */
        const countPlottedValues = (suggestion) => isDrawnAcrossPeriodsOrCategories(suggestion)
            ? Math.max(countXAxisPlaces(suggestion) * countCategories(suggestion.splitColumn), 1)
            : null;

        // Gets the number of periods a suggestion is drawn across, or 1 where it isn't drawn
        // across dates.
        const countSuggestionPeriods = (suggestion) => {

            if (suggestion.dateGroupCalcFunction == null) return 1;

            const period = Ren.DatePeriodDetector
                .getPeriodForCalcFunction(suggestion.dateGroupCalcFunction);

            return countDatePeriods(period);
        };

        // Gets the number of categories drawn of the given column, or 1 where there is none.
        const countCategories = (key) => key == null
            ? 1
            : Math.min(profilesByKey.get(key).distinctCount, MAX_BAR_CATEGORIES);

        // Gets the number of categories a suggestion draws across its x axis, its limited
        // categories and the one the rest are gathered into, or 1 where there are none.
        const countXCategories = (suggestion) => suggestion.chartSettings?.categoryLimit > 0
            ? suggestion.chartSettings.categoryLimit + 1
            : countCategories(suggestion.xColumn);

        /**
         * Gives a suggestion drawn across periods or categories the number of bars or points drawn
         * side by side across its x axis: one for each period or category, and for each
         * subdivision of it, and, where bars are drawn side by side, for each split or value
         * column.  The chart browser widens the previews of those with many.
         */
        function withXAxisPointCount(suggestion) {

            suggestion.xAxisPointCount = null;

            if (suggestion.visualisationTypeName !== "Chart"
                || suggestion.seriesChartType === Ren.SeriesChartTypeEnum.Pie
                || !isDrawnAcrossPeriodsOrCategories(suggestion)) return suggestion;

            const isSideBySideBars = suggestion.seriesChartType === Ren.SeriesChartTypeEnum.Bar
                && suggestion.barLayout !== Ren.BarLayoutEnum.Stacked;

            const barsEach = !isSideBySideBars ? 1
                : suggestion.splitColumn != null ? countCategories(suggestion.splitColumn)
                    : Math.max(1, suggestion.valueColumns.length);

            suggestion.xAxisPointCount = countXAxisPlaces(suggestion) * barsEach;

            return suggestion;
        }

        /**
         * Gives a suggestion the abbreviated format for each value column, or the row count, whose
         * values are typically over MAX_UNABBREVIATED_VALUE, judged by its total shared between
         * the values drawn, or by its average size where averaged.
         */
        function withValueFormats(suggestion) {

            const plottedCount = countPlottedValues(suggestion);

            if (plottedCount == null) return suggestion;

            const isAveraged = suggestion.aggregationType === Ren.AggregationTypeEnum.Average;

            const formatNames = suggestion.valueColumns.length === 0
                ? [rowCount / plottedCount > MAX_UNABBREVIATED_VALUE
                    ? getAbbreviatedFormatName("number")
                    : null]
                : suggestion.valueColumns.map(key => {

                    const profile = profilesByKey.get(key);
                    const unit = getUnit(profile);
                    const typicalValue = profile.total
                        / (isAveraged ? profile.valueCount : plottedCount);

                    if (unit === "percentage" || !(typicalValue > MAX_UNABBREVIATED_VALUE)) {
                        return null;
                    }

                    return getAbbreviatedFormatName(unit);
                });

            if (formatNames.some(name => name != null)) suggestion.valueFormatNames = formatNames;

            return suggestion;
        }

        /**
         * Adds lines over time of the average of each value that differs from row to row, at the
         * finest of the given periods, where each of them holds several rows on average.
         */
        const addAverages = (periods, dateSettings) => {

            const period = Math.min(...periods);
            const periodCount = countDatePeriods(period);

            // Values spread as widely as a histogram's need, rather than a few such as noughts
            // and ones.
            const averagedMeasures = measures.filter(profile =>
                profile.distinctCount >= MIN_HISTOGRAM_DISTINCT_VALUES
                && profile.valueCount / periodCount >= MIN_ROWS_PER_AVERAGED_PERIOD);

            if (averagedMeasures.length === 0) return;

            // Averages are on different axes where they differ widely, as totals are.
            const averages = averagedMeasures.map(profile =>
                Object.assign({}, profile, { total: profile.total / profile.valueCount }));

            add(84, Object.assign({}, dateSettings, {
                chartTypeName: "Date/Value Chart",
                title: "Average " + joinHeadings(averagedMeasures) + " by " + getPeriodName(period)
                    + ", as lines",
                dateGroupCalcFunction: Ren.DatePeriodDetector.getCalcFunctionForPeriod(period),
                valueColumns: averagedMeasures.map(profile => profile.key),
                valueAxes: getValueAxes(averages),
                seriesChartType: Ren.SeriesChartTypeEnum.Line,
                aggregationType: Ren.AggregationTypeEnum.Average
            }));
        };

        /**
         * Adds a pie with a hole for each year, of a value that adds up split by a category, its
         * total in the hole and its slices labelled with their values, the latest PIE_YEARS_SHOWN
         * years side by side, to compare what each year's total is made of.  A slider beneath them
         * steps back through the earlier years.
         */
        const addPiesByYear = () => {

            const Year = Ren.DatePeriodEnum.Year;

            const category = splitCategories.find(isPieCategory);
            const yearCount = countDatePeriods(Year);

            if (countsRows || !additiveMeasure || !category || yearCount < PIE_YEARS_SHOWN) return;

            add(87, {
                chartTypeName: "Date/Value Chart",
                title: "Share of " + shareValueName + " by " + category.heading
                    + ", as a pie per year",
                dateColumn: dateProfile.key,
                dateGroupCalcFunction: Ren.DatePeriodDetector.getCalcFunctionForPeriod(Year),
                valueColumns: shareValueColumns,
                splitColumn: category.key,
                seriesChartType: Ren.SeriesChartTypeEnum.Pie,
                pieSliceLimit: getPieSliceLimit(category),
                chartSettings: {

                    ...holedPieSettings,
                    pieLabelValues: true,
                    pieValuePosition: "below",
                    multiChartPeriod: "year",
                    multiChartMaxCount: PIE_YEARS_SHOWN,
                    multiChartSlider: true
                }
            });
        };

        if (dateProfile) {

            const periods = getTrendPeriods(dateProfile, options?.existingDateGroupCalcFunction);

            periods.forEach((period, periodIndex) => {

                const periodCount = countDatePeriods(period);
                const isLine = periodCount > MAX_BAR_PERIODS || isAllPercentages;

                const dateSettings = {
                    dateColumn: dateProfile.key,
                    dateGroupCalcFunction: Ren.DatePeriodDetector.getCalcFunctionForPeriod(period)
                };

                add(100 - periodIndex * 25, Object.assign({
                    chartTypeName: "Date/Value Chart",
                    title: valueName + " by " + getPeriodName(period)
                        + (isLine ? ", as lines" : ""),
                    valueAxes,
                    seriesChartType: isLine
                        ? Ren.SeriesChartTypeEnum.Line
                        : Ren.SeriesChartTypeEnum.Bar
                }, dateSettings));

                // Splits, subdivisions and averages over time are suggested only at the first
                // period, to keep to a few.
                if (periodIndex > 0) return;

                addAverages(periods, dateSettings);

                const isStacked = canShareOut && periodCount <= MAX_PERIODS;
                const periodName = getPeriodName(period);

                // A split drawn as lines takes the first value, or the row count.
                const splitValueName = isStacked || countsRows
                    ? shareValueName
                    : measures[0].heading;
                const splitValueColumns = isStacked || countsRows
                    ? shareValueColumns
                    : [measures[0].key];

                subdivideCategories.forEach((category, categoryIndex) => {

                    const score = 90 - categoryIndex * 4;

                    if (category.distinctCount <= MAX_SPLIT_CATEGORIES) {

                        add(score, Object.assign({
                            chartTypeName: "Date/Value Chart",
                            title: splitValueName + " by " + periodName + ", split by "
                                + category.heading + (isStacked ? ", stacked" : ", as lines"),
                            valueColumns: splitValueColumns,
                            splitColumn: category.key,
                            barLayout: isStacked ? Ren.BarLayoutEnum.Stacked : null,
                            seriesChartType: isStacked
                                ? Ren.SeriesChartTypeEnum.Bar
                                : Ren.SeriesChartTypeEnum.Line
                        }, dateSettings));

                        // A value that adds up, split by the first category, is also drawn as
                        // lines stacked one on another, shaded, to show its total's make-up over
                        // time as well as each part's trend.
                        if (categoryIndex === 0 && !countsRows && additiveMeasure) {

                            add(score - 1, Object.assign({
                                chartTypeName: "Date/Value Chart",
                                title: shareValueName + " by " + periodName + ", split by "
                                    + category.heading + ", as stacked, shaded lines",
                                valueColumns: shareValueColumns,
                                splitColumn: category.key,
                                seriesChartType: Ren.SeriesChartTypeEnum.Line,
                                chartSettings: {
                                    lineLayout: Ren.LineLayoutEnum.Stacked,
                                    shadeLines: true
                                }
                            }, dateSettings));
                        }
                    }

                    // Subdivided bars show what each period's total is made of, so need values
                    // that add up.
                    if (!canShareOut) return;

                    add(score - 2, Object.assign({
                        chartTypeName: "Date/Value Chart",
                        title: shareValueName + " by " + periodName + ", subdivided by "
                            + category.heading,
                        valueColumns: shareValueColumns,
                        subdivideColumn: category.key,
                        seriesChartType: Ren.SeriesChartTypeEnum.Bar
                    }, dateSettings));
                });

                addPiesByYear();
            });
        }

        // Categories with fewer values are the more readable to draw across, though one with
        // only two says little drawn across that a pie or a split doesn't.
        const barCategories = categories.slice()
            .sort((a, b) => Math.abs(a.distinctCount - 8) - Math.abs(b.distinctCount - 8))
            .concat(gatheredCategories);

        // Only one bar chart is stacked: the first with another category to stack it by.
        let isStackSuggested = false;

        barCategories.forEach((category, index) => {

            const categoryLimit = getCategoryLimit(category);
            const limitSettings = categoryLimit === null ? null : { categoryLimit };
            const limitTitle = categoryLimit === null ? "" : ", top " + categoryLimit;

            const barSuggestion = {
                chartTypeName: "Bar Chart",
                title: valueName + " by " + category.heading + limitTitle,
                chartSettings: limitSettings,
                valueAxes,
                xAxisType: XAxisType.Category,
                xColumn: category.key,
                seriesChartType: isAllPercentages
                    ? Ren.SeriesChartTypeEnum.Dot
                    : Ren.SeriesChartTypeEnum.Bar
            };

            add(80 - index * 10, barSuggestion);

            // Drawn across as well: ahead of the upright chart where the category's names are long
            // or many, and otherwise just behind it, for the first category alone.
            const isBetterAcross = category.longestNameLength > MAX_UPRIGHT_BAR_NAME_LENGTH
                || category.distinctCount > MAX_UPRIGHT_BAR_CATEGORIES;

            if (isBetterAcross || index === 0) {

                const ChartOrientation = Ren.DateValueChart_HorizontalLayout.ChartOrientation;

                add((isBetterAcross ? 85 : 75) - index * 10, Object.assign({}, barSuggestion, {
                    chartTypeName: "Horizontal Bar Chart",
                    chartSettings: Object.assign({}, limitSettings, {
                        chartOrientation: ChartOrientation.Horizontal
                    })
                }));
            }

            const stackCategory = splitCategories.find(profile => profile !== category);

            if (!canShareOut || !stackCategory || isStackSuggested) return;

            isStackSuggested = true;

            add(70, {
                chartTypeName: "Stacked Bar Chart",
                title: shareValueName + " by " + category.heading + limitTitle + ", split by "
                    + stackCategory.heading + ", stacked",
                chartSettings: limitSettings,
                xAxisType: XAxisType.Category,
                xColumn: category.key,
                valueColumns: shareValueColumns,
                splitColumn: stackCategory.key,
                barLayout: Ren.BarLayoutEnum.Stacked,
                seriesChartType: Ren.SeriesChartTypeEnum.Bar
            });
        });

        // A lone category, with at most one value, is drawn as bars and as pies, with and without
        // a hole, whatever its number of values: slices for the largest MAX_PIE_SLICES, and the
        // rest gathered into an "Other" slice.
        const isLoneCategory = !dateProfile
            && measures.length <= 1
            && profiles.filter(profile => profile.kind === "category").length === 1;

        const pieCategory = (isLoneCategory
            ? subdivideCategories.concat(gatheredCategories)
            : splitCategories.filter(profile => profile.distinctCount <= MAX_PIE_SLICES))
            .find(isPieCategory);

        if (canShareOut && pieCategory) {

            const pie = {
                chartTypeName: "Pie Chart",
                title: "Share of " + shareValueName + " by " + pieCategory.heading,
                valueColumns: shareValueColumns,
                splitColumn: pieCategory.key,
                seriesChartType: Ren.SeriesChartTypeEnum.Pie,
                pieSliceLimit: getPieSliceLimit(pieCategory)
            };

            add(60, pie);

            if (isLoneCategory) add(58, {

                ...pie,
                chartTypeName: "Pie Chart with Hole",
                chartSettings: holedPieSettings
            });
        }

        // A word cloud draws each value of a single column of words, as large as it is common.
        const wordProfile = profiles.length === 1 ? profiles[0] : null;

        if (countsRows && wordProfile?.kind === "category" && wordProfile.isText
            && wordProfile.distinctCount > 1) {

            add(55, {
                chartTypeName: "Word Cloud",
                title: "Rows by " + wordProfile.heading,
                xAxisType: null,
                wordColumn: wordProfile.key,
                visualisationTypeName: "WordCloud"
            });
        }

        profiles
            .filter(profile => profile.kind === "measure"
                && !profile.isNonQuantity
                && hasHistogramRows(profile)
                && profile.distinctCount >= MIN_HISTOGRAM_DISTINCT_VALUES
                && profile.max > profile.min
                && !(profile.histogramTopShare > MAX_HISTOGRAM_TOP_BIN_SHARE))
            .forEach((profile, index) => add(50 - index * 5, {
                chartTypeName: "Histogram",
                title: "Distribution of " + profile.heading,
                xAxisType: XAxisType.Number,
                xColumn: profile.key,
                valueColumns: []
            }));

        // Kept in the order they were added where scored the same.
        return suggestions
            .map((suggestion, index) => ({ suggestion, index }))
            .sort((a, b) => (b.suggestion.score - a.suggestion.score) || (a.index - b.index))
            .slice(0, MAX_SUGGESTIONS)
            .map(entry => entry.suggestion);
    };

    /**
     * Profiles a column from its values: { key, heading, kind, isPercentage, unit, valueCount,
     * distinctCount, topShare } and, for a category column, { longestNameLength,
     * visibleCategoryCount }, the most characters in one of its values and the number of its
     * values with at least MIN_VISIBLE_CATEGORY_ROW_SHARE of the commonest one's rows, or for a
     * date column, { datePeriod, minTime, maxTime }, or for a column of numbers, { min, max,
     * hasNegatives, total, negativeTotal, histogramTopShare }, total being the sum of the
     * numbers' sizes, negativeTotal that of the negative numbers', and histogramTopShare the share
     * of them in the fullest bin of the histogram drawn of them by default.  column is { key,
     * heading, kind, isPercentage, unit, isText, isNonQuantity }, kind being "date", "measure" or
     * "category", isText set for a column of words and isNonQuantity for numbers that aren't a
     * quantity of each row, and getValue(rowIndex) gets each of rowCount rows' values.  Values
     * that don't read as the column's kind are left out.
     */
    const profileColumn = (column, rowCount, getValue) => {

        const profile = Object.assign({
            valueCount: 0,
            distinctCount: 0,
            topShare: 0
        }, column);

        const valueCounts = new Map();
        const dateTimes = new Set();
        const numbers = [];
        let min = Infinity;
        let max = -Infinity;
        let total = 0;
        let negativeTotal = 0;

        for (let i = 0; i < rowCount; i++) {

            const value = getValue(i);

            if (Ren.IsNullOrEmpty(value)) continue;

            if (column.kind === "date") {

                const time = typeof value === "string"
                    ? Ren.DateUtils.parseDateTimeUniversalToTime(value, true)
                    : value instanceof Date ? value.getTime() : null;

                if (time === null || isNaN(time)) continue;

                dateTimes.add(time);
            }
            else if (column.kind === "measure") {

                const number = typeof value === "number"
                    ? value
                    : Number(String(value).trim().replace(/,/g, ""));

                if (isNaN(number)) continue;

                numbers.push(number);

                if (number < min) min = number;
                if (number > max) max = number;

                total += Math.abs(number);

                if (number < 0) negativeTotal -= number;
            }

            profile.valueCount++;

            const count = valueCounts.get(value);

            if (count !== undefined) valueCounts.set(value, count + 1);
            else if (valueCounts.size < MAX_DISTINCT_VALUES_COUNTED) valueCounts.set(value, 1);
        }

        profile.distinctCount = column.kind === "date" ? dateTimes.size : valueCounts.size;

        let topCount = 0;

        valueCounts.forEach(count => { if (count > topCount) topCount = count; });

        profile.topShare = profile.valueCount > 0 ? topCount / profile.valueCount : 0;

        if (column.kind === "category") {

            let longestNameLength = 0;

            valueCounts.forEach((count, value) => {

                longestNameLength = Math.max(longestNameLength, String(value).length);
            });

            profile.longestNameLength = longestNameLength;
            profile.visibleCategoryCount = countVisibleCategories(valueCounts, topCount);
        }

        if (column.kind === "date" && dateTimes.size > 0) {

            const dates = [];

            // Found in a loop, as spreading a million dates into Math.min overflows the stack.
            let minTime = Infinity;
            let maxTime = -Infinity;

            dateTimes.forEach(time => {

                dates.push(new Date(time));

                if (time < minTime) minTime = time;
                if (time > maxTime) maxTime = time;
            });

            profile.datePeriod = Ren.DatePeriodDetector.detectDatePeriod(dates).datePeriod;
            profile.minTime = minTime;
            profile.maxTime = maxTime;
        }

        if (column.kind === "measure") {

            profile.min = min;
            profile.max = max;
            profile.hasNegatives = min < 0;
            profile.total = total;
            profile.negativeTotal = negativeTotal;
            profile.histogramTopShare = getHistogramTopShare(numbers, min, max);
        }

        return profile;
    };

    /**
     * Gets the number of a column's values, counted in the given map of value to row count, with
     * at least MIN_VISIBLE_CATEGORY_ROW_SHARE of topCount, the commonest one's rows.
     */
    const countVisibleCategories = (valueCounts, topCount) => {

        let visibleCount = 0;

        valueCounts.forEach(count => {

            if (count >= topCount * MIN_VISIBLE_CATEGORY_ROW_SHARE) visibleCount++;
        });

        return visibleCount;
    };

    /**
     * Gets the share of the given numbers, from min to max, in the fullest bin of the histogram
     * drawn of them where no bin width is given (see Ren.DateValueChart_SlotAxis).
     */
    const getHistogramTopShare = (numbers, min, max) => {

        if (numbers.length === 0 || !(max > min)) return 1;

        const width = Ren.DateValueChart_SlotAxis.getDefaultBinWidth(numbers, min, max);
        const binCounts = new Map();
        let topCount = 0;

        for (let i = 0; i < numbers.length; i++) {

            const bin = Math.floor(numbers[i] / width);
            const count = (binCounts.get(bin) ?? 0) + 1;

            binCounts.set(bin, count);

            if (count > topCount) topCount = count;
        }

        return topCount / numbers.length;
    };

    /**
     * Gets the kind of values a data source's column holds: "date", "measure" for quantities
     * that add up or average, such as revenue, or "category" for those that name things, IDs,
     * true/false values and enums among them.
     */
    const getColumnKind = (tabularData, columnIndex) => {

        const columnModel = tabularData.ColumnModels[columnIndex];
        const key = tabularData.columnResolver.getColumnIdOrHeading(columnIndex);
        const Formats = Ren.SpreadsheetColumnFormatEnum;

        const isDate = Formats.IsDate(columnModel.ColumnFormat)
            || columnModel.ColumnType === "Date"
            || columnModel.ColumnType === "Date/Time"
            || Ren.DateValueChart_InputColumns.getDateColumns(tabularData)
                .some(dateColumn => dateColumn.columnIndex === columnIndex);

        if (isDate) return "date";

        const hasEnumValues = Ren.ObjectUtils.isObject(columnModel.EnumValues)
            && Object.keys(columnModel.EnumValues).length > 0;

        const isMeasure = !hasEnumValues
            && !Ren.DateValueChart_ChartChoices.isCategoryFormat(columnModel.ColumnFormat)
            && Ren.DateValueChart_InputColumns.getValueColumns(tabularData).indexOf(key) !== -1;

        return isMeasure ? "measure" : "category";
    };

    /**
     * Gets a value indicating whether a column's values are words, rather than IDs, true or
     * false, or numbers.
     */
    const isTextColumnModel = (columnModel) => {

        const Formats = Ren.SpreadsheetColumnFormatEnum;

        return (columnModel.ColumnType === "String" || columnModel.ColumnType === "Text")
            && columnModel.ColumnFormat !== Formats.Id
            && columnModel.ColumnFormat !== Formats.Boolean;
    };

    /**
     * Gets the unit a column format's numbers are in (see getUnit).
     */
    const getFormatUnit = (format) => {

        const Formats = Ren.SpreadsheetColumnFormatEnum;

        if (format === Formats.Currency) return "currency";
        if (format === Formats.Percentage) return "percentage";

        return "number";
    };

    /**
     * Profiles a column (see profileColumn) from a sample of its rows where it has more than
     * MAX_PROFILED_ROWS, with its counts and totals scaled up to all of them.  Its distinct values,
     * least and greatest values and dates are the sample's.
     */
    const profileSampledColumn = (column, rowCount, getValue) => {

        const { count, getIndex } =
            Ren.ArrayUtils.getEvenlySpacedIndexes(rowCount, MAX_PROFILED_ROWS);

        const profile = profileColumn(column, count, i => getValue(getIndex(i)));

        if (count < rowCount) {

            const scale = rowCount / count;

            profile.valueCount = Math.round(profile.valueCount * scale);

            if (profile.total !== undefined) profile.total *= scale;
            if (profile.negativeTotal !== undefined) profile.negativeTotal *= scale;
        }

        return profile;
    };

    /**
     * Profiles a grid's selected columns (see profileColumn) from the data source's rows, which a
     * chart of whole columns is drawn from, or else from the given rows of the grid, keyed by
     * column, which a chart of selected cells is.  nonQuantityColumns are those whose numbers
     * aren't a quantity of each row, as the grid shows by aggregating them other than by adding
     * them up or averaging them.
     */
    const getColumnProfilesForData = (
        tabularData,
        selectedColumns,
        gridRows,
        nonQuantityColumns
    ) => {

        const columnResolver = tabularData?.columnResolver;

        if (!columnResolver || !selectedColumns) return [];

        const profiles = [];

        for (let i = 0; i < selectedColumns.length; i++) {

            const columnIndex = columnResolver.getColumnIndex(selectedColumns[i]);

            if (columnIndex == null) continue;

            const key = columnResolver.getColumnIdOrHeading(columnIndex);

            if (Ren.DateValueChart_InputColumns.isInternalColumn(key)) continue;
            if (profiles.some(profile => profile.key === key)) continue;

            const columnModel = tabularData.ColumnModels[columnIndex];

            const column = {
                key,
                heading: columnModel.Heading ?? key,
                kind: getColumnKind(tabularData, columnIndex),
                isPercentage:
                    columnModel.ColumnFormat === Ren.SpreadsheetColumnFormatEnum.Percentage,
                isText: isTextColumnModel(columnModel),
                unit: getFormatUnit(columnModel.ColumnFormat)
            };

            if (gridRows) {

                const profile = profileSampledColumn(
                    column,
                    gridRows.length,
                    rowIndex => gridRows[rowIndex][key]
                );

                // A grid row of each category says nothing of how many rows each holds.
                delete profile.visibleCategoryCount;

                profiles.push(profile);
                continue;
            }

            // The grid's rows hold what it aggregates them to, but the data source's rows don't.
            column.isNonQuantity = nonQuantityColumns?.indexOf(key) > -1;

            const rowModels = tabularData.RowModels;
            const isCompressed = tabularData.IsColumnCompressed[columnIndex];
            const decompressValue = tabularData.CompressionDictionary.decompressValue;

            profiles.push(profileSampledColumn(
                column,
                Math.min(tabularData.DataRowCount, rowModels.length),
                rowIndex => {

                    const value = rowModels[rowIndex].CV[columnIndex];

                    return isCompressed ? decompressValue(value, columnIndex) : value;
                }
            ));
        }

        return profiles;
    };

    /**
     * Gets the charts that suit a grid's selected columns (see getChartSuggestions), given their
     * profiles (see getColumnProfilesForData).  isOfGridRows is set where they are profiled from
     * the grid's rows rather than the data source's, and existingDateGroupCalcFunction is how the
     * grid groups the date column, if it does.
     */
    const getChartSuggestionsForData = (
        tabularData,
        profiles,
        isOfGridRows,
        existingDateGroupCalcFunction
    ) => {

        const columnResolver = tabularData?.columnResolver;

        if (!columnResolver) return [];

        return getChartSuggestions(profiles, {
            canCountRows: isOfGridRows
                || columnResolver.getColumnIndex(Ren.DateValueChart_RowCount.COUNT_COLUMN) != null,
            existingDateGroupCalcFunction
        });
    };

    /**
     * Gets the options a suggestion is created with (see Ren.CreateDateValueChartCreator), its
     * columns named as getColumnName names them: by heading for a chart of selected cells, whose
     * data name their columns so.  countColumn is the column a chart counting rows takes as its
     * value, where it must be selected.
     */
    const getCreateOptions = (suggestion, getColumnName, countColumn) => {

        const SeriesChartType = Ren.SeriesChartTypeEnum;
        const name = (columnKey) => columnKey == null ? null : getColumnName(columnKey);

        const valueColumns = suggestion.valueColumns.length > 0
            ? suggestion.valueColumns.map(name)
            : (countColumn ? [countColumn] : []);

        // A subdivide column isn't selected, as the chart would take it as a value or split.
        const selectedColumns = [
            name(suggestion.dateColumn),
            name(suggestion.xColumn),
            name(suggestion.splitColumn)
        ].filter(column => column != null);

        valueColumns.forEach(column => {

            if (selectedColumns.indexOf(column) === -1) selectedColumns.push(column);
        });

        const visualisationOptions = {
            selectedColumns,
            initialChartSplitColumn: name(suggestion.splitColumn)
        };

        if (suggestion.barLayout != null) visualisationOptions.barLayout = suggestion.barLayout;

        // As choosing it from the chart's own menu sets it.
        if (suggestion.pieSliceLimit != null) {
            visualisationOptions.legendSeriesLimit = suggestion.pieSliceLimit;
        }

        Object.assign(visualisationOptions, suggestion.chartSettings);

        // As choosing the aggregation or format from the chart's own menu sets it for each value
        // column.
        const columnSettings = valueColumns.map((column, index) => {

            const settings = {};
            const formatName = suggestion.valueFormatNames?.[index];

            if (suggestion.aggregationType != null) {
                settings.aggregationType = suggestion.aggregationType;
            }

            if (formatName != null) settings.valueFormatFunction = [{ name: formatName }];

            return [column, settings];
        });

        if (columnSettings.some(([, settings]) => Object.keys(settings).length > 0)) {

            visualisationOptions.initialChartGroupColumnAggregations =
                Object.fromEntries(columnSettings);
        }

        if (suggestion.subdivideColumn != null) {

            const subdivideColumn = name(suggestion.subdivideColumn);

            visualisationOptions.subdivideColumn = subdivideColumn;

            // As choosing it from the chart's Subdivide by menu names its subdivisions.
            const nameFormatFunction = Ren.DateValueChart_SeriesSubdivisions
                .getInitialNameFormatFunction(subdivideColumn);

            if (nameFormatFunction) {
                visualisationOptions.subdivisionNameFormatFunction = nameFormatFunction;
            }
        }

        // A split chart's series are made from its values, so take their type from its defaults.
        const seriesChartType = suggestion.seriesChartType;
        const hasSeriesChartType =
            seriesChartType != null && seriesChartType !== SeriesChartType.Bar;
        const valueAxes = suggestion.valueAxes;

        if (suggestion.splitColumn != null) {

            if (hasSeriesChartType) {
                visualisationOptions.splitSeriesDefaults = { chartType: seriesChartType };
            }
        }
        else if (hasSeriesChartType || valueAxes) {

            visualisationOptions.series = valueColumns.map((column, index) => Object.assign(
                hasSeriesChartType ? { chartType: seriesChartType } : {},
                valueAxes ? { valueAxis: valueAxes[index] } : {}
            ));
        }

        return {
            dateGroupCalcFunction: suggestion.dateGroupCalcFunction,
            xAxisType: suggestion.xAxisType,
            xColumn: name(suggestion.xColumn),
            visualisationOptions
        };
    };

    return {
        countPeriods,
        getTrendPeriods,
        getValueAxes,
        getChartSuggestions,
        profileColumn,
        hasHistogramRows,
        getColumnProfilesForData,
        getChartSuggestionsForData,
        getCreateOptions
    };
})();
