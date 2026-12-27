/**
 * How often a date/value chart's points are given a value label: every point, or only the first of
 * each week, month, quarter or so on.  The points are chosen by date for the whole chart, so its
 * series are labelled at the same dates.  A label not due is drawn but not displayed, as a label is
 * found by its row's index.
 */
Ren.DateValueChart_ValueLabelFrequency = (() => {

    const EVERY_POINT = "all";

    const DatePeriodEnum = Ren.DatePeriodEnum;

    const OPTIONS = [
        { value: EVERY_POINT, text: "Every point", period: null },
        { value: "hour", text: "Hour", period: DatePeriodEnum.Hour },
        { value: "day", text: "Day", period: DatePeriodEnum.Day },
        { value: "week", text: "Week", period: DatePeriodEnum.Week },
        { value: "month", text: "Month", period: DatePeriodEnum.Month },
        { value: "quarter", text: "Quarter", period: DatePeriodEnum.Quarter },
        { value: "year", text: "Year", period: DatePeriodEnum.Year }
    ];

    /** Gets a value indicating whether the chart's points have dates for a frequency to go by. */
    const isAvailable = (props) => !props.isAllTime && !Ren.DateValueChart_Pies.isShown(props);

    /**
     * Gets a value indicating whether an option is every point, or a period longer than the one
     * each point covers, and so labels fewer of them.
     */
    const isOffered = (props, option) => option.period === null
        || option.period > (props.binPeriod ?? props.datePeriod ?? DatePeriodEnum.Auto);

    /** Gets a value indicating whether there is any frequency to choose but every point. */
    const hasChoice = (props) =>
        OPTIONS.some(option => option.period !== null && isOffered(props, option));

    /**
     * Gets the frequency the chart's labels are drawn at, which is every point where the one set
     * is no longer than the period each point covers.
     */
    const getFrequency = (props) => {

        if (!isAvailable(props)) return EVERY_POINT;

        const option = OPTIONS.find(o => o.value === props.valueLabelFrequency);

        return option && isOffered(props, option) ? option.value : EVERY_POINT;
    };

    const getDateKey = (date) => date && date.getTime ? date.getTime() : date;

    /**
     * Settles which of the rows about to be drawn have labels: the first in each period.  Called on
     * each redraw, before the series are drawn.
     */
    const chooseLabelledDates = (props, rows) => {

        props.valueLabelDates = null;

        const frequency = getFrequency(props);
        if (frequency === EVERY_POINT) return;

        const { period } = OPTIONS.find(option => option.value === frequency);
        const firstDates = new Map();

        for (let i = 0; i < rows.length; i++) {

            const date = rows[i][props.dateHeading];
            if (!date) continue;

            const periodKey = getDateKey(Ren.DateUtils.startOfPeriod(date, period));
            const dateKey = getDateKey(date);
            const firstDate = firstDates.get(periodKey);

            if (firstDate === undefined || dateKey < firstDate) firstDates.set(periodKey, dateKey);
        }

        props.valueLabelDates = new Set(firstDates.values());
    };

    /** Gets a value indicating whether a point at a date is due a label. */
    const isLabelled = (props, date) =>
        !props.valueLabelDates || !date || props.valueLabelDates.has(getDateKey(date));

    /** Hides a label's wrapper where the point it is for is not due one. */
    const applyToLabel = (props, wrapper, date) => {

        if (!isLabelled(props, date)) wrapper.setAttribute("display", "none");
    };

    /** Shows a label whatever the frequency, as an estimate's is, since it explains its mark. */
    const showLabel = (wrapper) => wrapper.removeAttribute("display");

    return {
        OPTIONS,
        isAvailable,
        isOffered,
        hasChoice,
        getFrequency,
        chooseLabelledDates,
        isLabelled,
        applyToLabel,
        showLabel
    };
})();
