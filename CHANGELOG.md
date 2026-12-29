# Changelog

Each version's changes, newest first.  Ren follows semantic versioning, and the client library
and the NuGet package (`Ren`) always share a version (see "Versions" in
[docs/development.md](docs/development.md) for what counts as a breaking change).

## 2.10.1 (2026-12-29)

- Run `ren.js` in strict mode, as `ren.esm.js` already does.

## 2.10.0 (2026-12-29)

- Add `rowKey` to data sources made from arrays of objects, and `Ren.DataSources.setRows`, `updateRows`, `addRows` and `removeRows`, which change their rows without redrawing the whole of each grid.
- Send the `dataSourceChanged` message when a data source's rows are changed, with what has changed.
- Add `getRowKey` and `getShownRowKeys` to data grids, which say which row an element is in, and which rows are shown.
- Add an `includeRowKeys` row filter, which shows only the rows with the given keys.
- Add a `sort` column hint, which can be `alphabetical`, for grids to sort a text column ignoring case and accents.
- Send the new `dataGridDataChanged` message when a grid has redrawn itself for a change to its data source's rows.
- Add a `keepUntilRendered` option to a visualisation's `recreate`, which leaves its old content on show until the new is drawn.
- Fix some values not being found by filters where a data source made from an array of objects has nulls.
- Fix group rows sometimes losing their expand button when the groups change while scrolling.
- Fix cell renderers' controls keeping their old state and event listeners when their row's values are changed.
- Fix the selection staying where it was, rather than following its rows, when only rows out of view are put in another order.
- Fix rows staying in the page, unseen, once filtered out, which made a grid slower each time its filter was changed.
- Fix a grid's stat and paging bars, and so the grid itself, staying in memory once it was destroyed or recreated.
- Fix a recreated grid's old settings being kept, which held the old grid in memory and lost later changes if it was recreated again.
- Fix the INSERT statement menu item being offered on the wrong row headings in sorted, filtered or grouped grids.

## 2.9.0 (2026-12-28)

- Rename the `sortByHeadingClick` grid setting to `simpleColumnHeadings`, and its menu item to "Simple column headings".
- Give simple column headings a plainer look, aligned as their cells are, with the sorted column's in bold blue.
- Select columns by a long press on a simple column heading, or by dragging across several.
- Add the `headingBold`, `headingColour` and `headingBackground` column settings, and add them to "Heading settings...".
- Rename "Heading alignment..." to "Heading settings...", and move it to just before "Column cell alignment..." on column headings' menus.
- Rename "Cell alignment..." to "Column cell alignment..." on column headings' menus, where it aligns the cells at every grouping level.
- Add the Layout menu to column headings' down arrow menus, which simple column headings show when right-clicked.
- Add "Show row and column headings" to a grid's Layout menu.
- Save `showRowAndColumnHeadings` as a grid setting only, rather than in its grid state too, where the two had to match. The grid state's is still read from older settings.
- Add the `showVerticalGridlines`, `showHorizontalGridlines`, `showHeadingGridline` and `gridlineColour` grid settings, and "Gridlines..." on a grid's Layout menu.
- Add the `alternateRowBackgrounds` grid setting, and "Alternate row backgrounds..." on a grid's Layout menu, for the rows of the second-to-outermost grouping.
- Add the `hoveredRowBackground` grid setting, and "Hovered row..." under Highlight on a grid's Layout menu.
- Add the `clickedRowBackground` grid setting, and "Clicked row..." under Highlight on a grid's Layout menu.
- Add the `selectClickedCell` grid setting, and "Select clicked cell" on a grid's Layout menu, to turn off selecting a cell by clicking it.
- Add the `simpleSearchColumns` and `simpleSearchPlaceholder` grid settings, and "Simple search box..." on a grid's Layout menu, for a box above the grid that filters it as the user types.
- Add the `simpleFilterColumns` grid setting, and "Simple filters..." on a grid's Layout menu, for buttons above the grid that each filter a column by its ticked values.  Its `label` and `placeholder` change a button's text, and the `simpleFilterAlignment` setting puts them at the left or right.
- Add the `redrawColumn` request, which draws a column's cells again, for cell renderers that read something outside the grid.
- Fix filtering a text column to NULL showing no rows where the data is plain JSON.
- Fix clicking a checkbox in the Columns window turning the column off and on again.
- Fix popups that close when clicked outside sometimes closing as soon as a quick click opened them.
- Move a grid's quick links nearer to simple column headings.
- Reorganise a grid's Layout menu into sections, with "Show features" and "Highlight" submenus.
- Add a cog to grids' quick links, which opens the Layout menu's settings as a window.
- Tick the totals row's position on a grid's Layout menu.
- Add text colours to the `headingFontStyle` and `cellFontStyle` grid settings and their windows.
- Add the `headingFontStyle` and `cellFontStyle` grid settings, and "Column heading font..." and "Cell font..." on a grid's Layout menu.
- Add an opacity slider and box to the colour picker, which gives a see-through colour as `#rrggbbaa`.
- Keep the colour picker from opening off the bottom or right of the screen.
- Fix the buttons sticking out of the bottom of the cell and heading settings windows.

## 2.8.0 (2026-12-27)

- Add the `sortByHeadingClick` grid setting, and "Sort by clicking headings" on a grid's Layout menu, to sort by clicking column headings instead of using their down arrow buttons.
- Add the `cellAlignment` and `cellPadding` column settings, and "Cell alignment..." on a grid's menus, to align cells and pad them.
- Add the `headingAlignment` and `headingPadding` column settings, and "Heading alignment..." on a grid's menus, to do the same for headings.

## 2.7.0 (2026-12-27)

- Show a spinner beside the uploaded files module's buttons while uploaded or pasted data is being loaded.
- Keep the report's controls at the top right in front of popped-in popups only, rather than of floating popups and focus mode too.
- Stop the value labels of two lines close together on a chart being swapped, so each reads as the other's.
- Let a chart that sits in the page and has an ID be resized in edit mode.
- Add the `annotations` chart setting, and "Annotations" on the chart's menu: notes that can be dragged around the plot and can shade the dates they're about.
- Add the `valueLabelFrequency` chart setting, and "Value label frequency" under "Labels" on the chart's menu, to label only the first point in each week, month, quarter or so on.
- Fix a chart's value bands and shaded non-working days being drawn at the wrong size.
- Add cell renderers (`registerCellRenderer` and the `cellRenderer` column setting), which put an element, such as a checkbox or button, in a grid's cells.
- Leave mouse presses on buttons, links and form controls in a grid's cells to them, rather than selecting the cell.
- Add the `rowHeight` grid setting, and "Row heights..." on a grid's Layout menu, to make its rows taller, such as for buttons.
- Add the `headingRowHeight` and `totalsRowHeight` grid settings, which override `rowHeight` for the heading row and the totals row.
- Group the items on a grid's Layout menu.
- Add the `pageBackground` report setting, and "Page background..." on the page's menu, for a background colour or image.
- Offer the images on the server, and uploading others, from "Edit image..." on a link tile's menu.
- Add row renderers (`registerRowRenderer` and the format function content module's `rowRenderer` option), which return an element for each row, so its text needs no escaping.
- Add `--ren-data-grid-*` properties for the grids' fonts, padding, borders, headings and more, and let them all be set for one grid as well as for the page.

## 2.6.0 (2026-12-22)

- Add the `maintainAspectRatio` visualisation setting, and "Maintain aspect ratio" on a popup's menu, so resizing a popup keeps its shape.
- Add the `moveFromAnywhere` visualisation setting, and "Move from anywhere" on a popup's menu, so a popup can be moved by dragging anywhere on it.
- Let popups be selected by dragging a lasso over them on an empty part of the page, and moved or resized together.
- Add the `suppressRelativePositioningCircles` visualisation setting, which a visualisation type can also set for all its visualisations, so no circles are shown at a visualisation's corners for positioning popups relative to it.
- Add the mind map visualisation (`ren-mind-map`), with branches, sub-branches and labels edited on the page.
- Select the text in single-line text editor popups when they open, so typing replaces it.
- Stop "ResizeObserver loop completed with undelivered notifications" errors when popups, charts, filters, task boards and mind maps change size.
- Keep the report's controls at the top right in front of popups and their handles, with maximised popups starting below them.
- Add the `disableZoom` visualisation setting, which a visualisation type can also set for all its visualisations, so Ctrl + mouse wheel doesn't zoom its popup.
- List every visualisation that needs no data source on the page's Create menu, in sentence case, and let visualisation types be added to it with `standaloneCreation`.
- Show a value of HTML, such as an email, as its text, line by line, in the key/value grid a double-clicked row opens, rather than as the first link in it.
- Show a grid cell's HTML that reads as more than one line, such as an email, as its text, line by line, in the cell's tooltip, without its `<style>` rules.
- Add "Set label styles..." and "Set all label styles..." to a mind map label's menu, which give the label, or all the labels, CSS declarations entered on one line, kept as the label's `styles` and the map's `mindMapLabelStyles`, a label's own winning.
- Add info icons to mind maps, which show HTML in a popup when clicked, with images pasted into their editor embedded in it, and "Info popup theme" on their menu to show it in light or dark colours.
- Add the preformatted text visualisation (`ren-pre`), which wraps long lines and colours names, dotted expressions and filenames with line numbers, and can be used in a mind map's info popups.
- Let HTML content in a popup loaded from saved settings resize with the popup, and scroll when it's taller, rather than staying the size it was saved at.
- Add "Colours..." and "Effects..." to a mind map's menu, as on a chart's, to recolour its branches in a colour scheme and change their hue, brightness and so on.
- Close the open context menu, or else the most recently opened popup, when Escape is pressed.
- Add the `disableCloseOnEscape` visualisation setting, which a visualisation type can also set for all its visualisations, so Escape doesn't close its popup.
- Stop a filter's spinner staying after the filter has been applied, where the page is slow to draw.
- Open the rows of the bar, line or dot right-clicked when "Show rows" is chosen after the chart has been drawn again behind its menu.

## 2.5.0 (2026-12-15)

- Add "Compare filter aggregation" to grouping-level filter module items, so a compare filter such as "contains" can test the values behind a group's expand icon.
- Add filter module settings for compare filters: the operator they start on, the heading shown inline with them, whether their "and" and "or" links and operator dropdown show, and each one's own placeholder and value box width.
- Add "Show padding" to the filter module, so its popup can be sized down to the filters themselves, and open its Filter Settings window wider.

## 2.4.0 (2026-12-15)

- Let tall popup reports widen to fit their grids.
- Stop giving visualisations other than grids the grid-only settings `showRowAndColumnHeadings` and `showTabTitles`.
- Export data with its data row calc functions applied, as the grid shows the values.
- Export data in the order the grid's data rows are sorted in.
- Offer "Export data rows" and "Export grouped data" when "Export data" is chosen on a grouped grid.
- Fix group totals of a calc function's text values, such as "High", joining them or showing their sort keys.
- Export data with its format functions applied, keeping numbers and dates as such in formats like currency.
- Show thousand separators in exported numbers.

## 2.3.1 (2026-12-10)

- Add "Expand initially if only row" to the grouping menu, to expand a group that is the only row in its parent group.
- Add more task statuses to task tiles, such as "Decision", "Next phase" and "Out of scope".
- Let task board lanes be collapsed and expanded, with a summary to show while collapsed.

## 2.3.0 (2026-12-10)

- Offer "Edit mode" in the page's menu where there's no Edit toggle.
- Let a popup be anchored to a corner of another visualisation, in its settings or by dragging it there in edit mode.
- Add `allow-save` to `<ren-report-settings>`, to save settings back to `src` from the page's menu.
- Offer "Add to report" in a popup's Window menu, and on pages with `allow-save`.
- Leave an anchored popup where it is, unanchored, when its anchor is removed.
- Offer "Stop anchoring" in an anchored popup's Window menu in edit mode.
- Offer "Edit mode" and "Save settings" on empty parts of visualisations, not only the page.
- Stop scroll bars appearing on the page while a popup is dragged or resized.
- Fix group row style functions getting NaN group stats when a group's value isn't a number.

## 2.2.1 (2026-12-09)

- Skip counting the stat bar's distinct values for selections wider than one column, or of everything.
- If only one cell is selected, and it is clicked, clear the selection.

## 2.2.0 (2026-12-09)

- Speed up the stat bar for large selections, and show Distinct only for one column.
- Size the stat bar to fit its figures, and show "Rows: 1,234" when all rows are selected.
- Let the stat bar be moved and resized, and add "Reset position" to its menu.
- Show stat bars in front of filter modules.
- Format SQL dates faster.
- Fix selecting cells in hundreds of thousands of rows, which showed them unselected.
- Fix and speed up right-clicking large selections.

## 2.1.1 (2026-12-04)

- Run the client tests on fewer cores when running in GitHub, to reduce failures.

## 2.1.0 (2026-12-04)

- Warn when a report's settings name a later `minRenVersion` than the page's Ren, and add `Ren.version`.
- Treat user settings named "Default" as ordinary settings, no longer standing in for the preset settings.

## 2.0.1 (2026-12-03)

- Let Filter Rows in the Find window keep groups whose collapsed group rows hold the text.

## 2.0.0 (2026-12-03)

- Rename date/value charts to charts: `<ren-chart>` replaces `<ren-date-value-chart>`.
- Keep reading `DateValueChart` in settings files, for backwards compatibility.
- Let charts plot across a text column's categories (bar charts) or a number column's bins (histograms).
- Narrow a histogram's default bins where a few outliers stretch its range.
- Add "Chart type" to the chart's menu, to draw it across dates, categories or a histogram's bins.
- Add "Date/value chart", "Bar chart" and "Histogram" to the grid's Create menu, shown to suit the columns selected (Histogram only for a column of 30 or more numbers).
- Add "Suggested charts..." to the grid's Create menu, to preview charts suited to the selected data and pick one.
- Suggest average values over time as lines, and no histograms where nearly all values fall in one bin.
- Suggest a bar chart of counts and a word cloud for a single column of words.
- Suggest pies, with and without a hole, for a single column of words, alone or with values.
- Suggest stacked, shaded lines over time, split by a text column, for a date, text and number selection.
- Suggest stacked charts and pies of values with only a few negatives, such as sales with refunds.
- Suggest holed pies per year, two at a time with a slider, for a date, text and number selection.
- Put "Suggested charts..." first in the grid's Create menu, then the chart types, then the grids and modules.
- Draw suggested charts' values on a right axis where their units or sizes differ widely.
- Name a chart's value axes after the series drawn on them, a line each, rather than its first and second.
- Head a chart's value axis "Average Revenue" where its values are averaged.
- Let a chart's value axis labels hold line breaks, each drawn as a line of its own.
- Preview charts with many bars or points, or pies per year, two or three columns wide in Suggested charts.
- Keep a chart's value axis headings clear of its tick labels.
- Draw a small chart's value axis headings smaller, with less space around them.
- Zoom and pan a bar chart or histogram with Ctrl or Shift + mouse wheel, or from its "X axis" menu.
- Add `filterValues` to charts, set by "Filter values...", to keep only rows meeting conditions like `value != 0`.
- Group the chart's menu into Analysis, Filter, Export data, Titles and Window, with Download image and Copy image after Window, hiding date items where they don't apply.
- Add `showFilterSummary` to charts, toggled by "Filter summary" on the Titles menu, to name their filters.
- Stagger a bar chart's crowded x-axis labels up and down, rather than dropping some.
- Fix bar value labels turning black inside bars after being laid out above them.
- Fix a ResizeObserver loop error on resizing the Suggested charts window.
- Fix children sliding too far when a child is dragged out of their container.
- Fix a page with ren.js in its head sometimes not rendering when it loads slowly.
- Fix a page or grid sometimes missing its first setup where other messages came first.
- Add `handleOnce` to message types, for a listener that is removed once called.
- Add horizontal bar charts, with "Chart orientation" on the chart's menu and a suggested chart: bars run across from dates, categories or bins named down the left (up to 150px, then cut short with the full name as a tooltip), with values along the bottom.  Lines are drawn across too, each ending in a circle.
- Limit a bar chart to its top categories with "Categories shown..." and a Show picker with a slider, as split series are, the rest gathered into an "Other" bar drawn in grey, which Show "Other" category hides.
- Suggest bar charts of only the categories with bars tall enough to see, the rest gathered into "Other".
- Draw a word cloud of a column the grid isn't grouped by from its data rows, filtered as the grid is, rather than from group rows with no words.
- Apply a chart's effects to the values and shares written inside its pies' slices, and their backgrounds, as to the slices.

## 1.2.7 (2026-11-26)

- Add `openInNewTab` to link tiles, toggled by "Open in new tab" on the tile's menu.
- Add `showReportHeader` to report settings, toggled by "Show report header" on the report-wide
  menu, to hide the header's buttons and Edit toggle.

## 1.2.6 (2026-11-26)

- Improve the taskboard visualisation further (checkboxes, questions, linking between tasks).

## 1.2.5 (2026-11-26)

- Improve the taskboard visualisation.

## 1.2.4 (2026-11-25)
- Let `<ren-date-value-chart>` set `bar-layout`, `show-legend` and `show-value-labels-when-highlighted`.
- Keep a chart setting turned back to its default after reload, where the markup set it otherwise.
- Stop saving an empty `columnsSkippingCalcFunctions` with each grouping.
- Draw a series with no axis set on the left whatever the order of its value columns, as new charts do.

## 1.2.3 (2026-11-24)
- Fix charts based on calculated columns.
- Add "Archive tile" to link tiles, which collapses them into their tile group's "Archived" section.
- Treat a calculated column as the type its calc function returns, e.g. offer Sum for string lengths.
- Keep group sort orders when a calc function is set, rather than losing them on the next expand.
- Offer number formats for sums and averages of a calc function's numbers, e.g. average string length.
- Show a count as it is, rather than applying a calc function such as string length to it.
- Fix "Show as" percentages for calculated columns, which read the raw stored values.
- Fix sorting by length: shortest first always failed, and longest first misplaced blanks.
- Show the page's current settings in the JSON settings window.
- Replace the JSON settings window's file path and Save button with a Copy all button.
- Add a `<ren-report-settings src="..." />` element that loads settings from a specific endpoint.
- Add "Scroll to bottom on load" to data grids' Layout menu.
- Write Excel downloads with Ren's own code; remove dependency on write-excel-file package.
- Turn filters on in Excel downloads' heading rows.
- Auto-fit columns in exported Excel files.
- Summarise a date range as "Today" when applicable.
- Ensure font styles are consistent.
- Add a hidden `__Count` column in `TabularDataSetCollectionBuilder`.
- Ensure text put into HTML templates is escaped where necessary.

## 1.2.2 (2026-11-22)

- Update the NuGet package heading and README.

## 1.2.1 (2026-11-22)

- Stop a redrawn word cloud drawing a second copy of itself under the first.
- Run the built-in functions without `unsafe-eval`, and custom ones with a nonce instead.

## 1.2.0 (2026-11-21)

- Publish each release's client files and package as a GitHub release.

## 1.1.21 (2026-11-20)

- Add a settings window to date/value charts, opened from a cog beside their pickers.
- Let date/value charts draw some series as pies beside others drawn as bars, lines or dots.
- Rename the date/value chart menu's "Chart type" to "Draw as", and "Chart appearance" to "Appearance".
- Put "Draw as" and "Labels" with a series' own items on its menu.
- Offer a series' colour and axis on the chart settings window's Individual Series tab.
- Replace the pie layout's preset hole sizes with a "Holes" toggle beside "Hole size...".
- Shrink or abbreviate pie totals that don't fit their holes.
- Move "Estimate last period" to the chart's Dates, off the series menus.
- Tick the aggregation a chart series uses by default, not just one it's given.
- Stop the chart settings window shifting when switching between its series tabs.
- Show "Draw as" and "Labels" under Series on the All Series tab, as on Individual Series.
- Leave bar-only and pie-only settings out of the chart settings window, not greyed out, when they don't apply.
- Give a chart's legend entries the same menu as the series they name.
- Add a Reset link to the chart settings window, undoing changes made since it was opened.
- Offer "Subdivide by" and "Series shown" on the chart's menu and settings window, as the pickers do.
- Let charts set how many subdivisions each bar or slice shows, with "Subdivisions shown".
- Mark the settings a split series shares with the others split from its column.
- Put those on the All Series tab instead where the data are split from one column.
- Keep a date/value chart's Group by when its date column is set to None and back.
- Move "Date column" to the Dates section, before "Group by".
- Line up the chart settings window's checkboxes with its radio buttons.
- Mark a series' highest and lowest at its last period's estimate, where it has one.
- Add "Gap between periods" to the chart's bar layout, to set periods apart.
- Add a settings cog beside each filter module item's heading, opening a window of its settings or all items'.
- Start a new filter module item with the last item's value settings.
- Make a hierarchical filter module item's Sort toggle sort all its levels.
- Move a filter module item's "Group by" into its menu's Values section, with "Invert grouping" and "Ungroup" in its submenu.
- Add "Thousands" Number and Currency formats, showing every figure in thousands (£32k).
- Keep a date/value chart's "Split data" and "Subdivide by" settings as one dropdown each.
- Add "Subdivision name format" and "Subdivision value format" to date/value charts.
- Name a date/value chart's subdivisions "Is …" and "Not …" when it is subdivided by an "Is…" column.
- List the filter module's columns as checkboxes on its settings window's Columns tab.

## 1.1.20 (2026-11-20)

- Fix the message bus sometimes losing events passed between parts of a report.
- Fix large grids being slow when the page has no format functions script element.
- Update date/value charts faster after a filter change, by reusing their legend layouts.
- Redraw date/value charts faster, as each is no longer styled twice.
- Redraw date/value charts faster, as drag handles are only added once the pointer is over a chart.
- After a filter change, redraw the visualisations in view first, showing each as it's done.
- Update date/value charts faster when their points come out of date order.
- Grey out visualisations catching up with a filter change only after half a second.
- Lay out date/value chart labels faster, measuring axis and value labels together.
- Stop naming the released branch in release commits and ren.manifest.json.
- Fix the variations window's buttons for a name with quotes, which broke them or could run script.
- Reload the page when its dates or parameters change if Ren made it the report context, rather than putting it inside itself.
- Leave a date/value chart's first period unlabelled when it has no change on the period before.

## 1.1.19 (2026-11-17)

- Scroll grids more smoothly, as scrolling one no longer restyles every grid on the page.
- Scroll very large grids faster by finding the rows in view without checking every row.
- Draw grouped grids faster, as each data row is now drawn once rather than once per grouping.
- Scroll very wide grids much faster, as only the columns near the view are drawn.
- Draw group rows that mix their data rows' backgrounds faster, especially in several columns.

## 1.1.18 (2026-11-16)

- Render large grids faster by caching the results of parsing HTML from cell values.
- Keep scrolling through large grids fast by removing rows far out of view from the page.
- Fix missing grid lines and a jittery Bottom Fixed totals row far down very large grids.

## 1.1.17 (2026-11-15)

- Fix columns-and-rows data with no rows failing to load, as its columns were lost.

## 1.1.16 (2026-11-15)

- Omit groupByColumnIndexes from older date/value charts' saved settings.

## 1.1.15 (2026-11-15)

- Omit groupByColumnIndexes from client-side date/value charts' saved settings.
- Prevent lock errors upon building a release while the ren-watch and ren-serve VS Code tasks are running.

## 1.1.14 (2026-11-15)

- Omit date/value charts' groupByColumnIndexes from saved settings, as they are rebuilt from the column names.
- Omit visualisations' containingReportUrl from saved settings, as the saved value is not used.

## 1.1.13 (2026-11-14)

- In publish.yml only run client tests against minified statics, to speed up releases.

## 1.1.12 (2026-11-14)

- Fix embedded reports' scripts not finding their elements when the report was already loaded.
- Fix Ren.Log.warning logging entries with no log level, as it used Ren.LogLevelEnum.Warning rather than Warn.

## 1.1.11 (2026-11-13)

- Add the released branch to ren.manifest.json, for settings file versioning code to use.

## 1.1.10 (2026-11-12)

- Show a chart's cross filters in its filters subtitle, first and as chips that clear them on hover, rather than again in its corner.
- Retry minifying for a few seconds when another process briefly has the minified file open, rather than failing the build.
- Fix cross filter chips covering the focus mode button in popped-in windows, so it can't be clicked.
- Stop tracing browser tests on CI too, as it nearly doubled the tests' time there.  Set REN_TEST_TRACE=1 to trace them.
- Leave a filter's heading out of a filter summary where each of its values holds a word of the heading, so "New / Returning" filtered to "New customers" reads "New customers".
- Separate the filters in a chart's filters subtitle with the filter symbol rather than a pipe, and lead it with the symbol where no cross filter chip does.
- Show cross filter chips without a background or border.
- Add followChartDates to filter modules, so their options and counts cover only the dates their source group's charts show, following a multi-chart's slider.

## 1.1.9 (2026-11-12)

- Add diagnostic code for flaky test.
- Keep a Playwright trace of each failed browser test when REN_TEST_TRACE=1 (as on CI), as tracing every test made full local runs time out.
- Avoid chart jumping when filter summary appears.
- Update README.
- Fix pie labels outside the pies disappearing when the pies are close together or their charts narrow.
- Keep the build watcher running when a build fails or files are locked.
- Improve display of Boolean filters in filter summaries.
- Shade the bands of a subdivided bar or pie slice alternately a little darker and lighter, so neighbouring bands stand out from each other.
- Improve pie label positioning.

## 1.1.8 (2026-11-11)

- Fix flaky test.
- Run tests and check they pass before publishing to Nuget.org.

## 1.1.7 (2026-11-11)

- Amend GitHub Actions configuration.

## 1.1.6 (2026-11-11)

- Set up GitHub Action to publish releases to Nuget.org.

## 1.1.5 (2026-11-11)

- Fix filter saving when no data grid exists for the data source.
- Add options for initial expansion of hierarchical filter module items.
- Add option to show Boolean filter module items as checkboxes.
- Add style options to filter module items.
- Make expliticly-sized filter module items get wider if they need to.
- Add option to multi-charts to reserve a gap for periods with no data.

## 1.1.4 (2026-11-10)

- Update Nuget package description.

## 1.1.3 (2026-11-10)

- Fix errors with pack command.
- Make minor tweaks to JS code layout + comments.
- Add progress indicator when running Ren tests.

## 1.1.2 (2026-11-10)

- Fix pie chart subdivision hit testing (mouse position wasn't mapping to correct subdivision).
- Show tooltips when data grid cell values are truncated.

## 1.1.1 (2026-11-08)

The NuGet package carries the client's built files, and build targets that copy them into a web
project (ASP.NET or ASP.NET Core) before each build, as its content, so a site gets the files for
the version it references and deploys them with everything else (see "Using Ren in a site" in the
README).  With `RenRepo` set to a clone of Ren, a site whose branch has the same name as the
clone's takes the files from the clone's `dist/` instead.  The .NET library itself is the same as
1.0.0's.

Building, testing and releasing need only the .NET 8 SDK, with
`dotnet run --project build/Ren.Build -- <command>` (see the README):
- `build` and `watch` build the client into `dist/`.  The build downloads the pinned Dart Sass,
  Lightning CSS and esbuild it uses into `.tools/`, and checks their hashes.
- Each build names its version in the licence comment at the top of `ren.js` and `ren.css`, and
  writes `ren.manifest.json` with the version, the commit, whether it's a release, and each
  file's hash.  A build that isn't of a tagged, clean commit has a version like
  `1.1.0+dev.4f2a9c1`.  The version is in `VERSION`, which the client build and the .NET package
  both read.
- `--statics` (or `REN_STATICS`) copies each build into one or more host folders, but only
  into a folder in a git repo while that repo has a branch checked out with the same name as
  Ren's, as the host's build only keeps the files then.  The watcher can be left running when the
  host switches branch.
- `test` and `ci` run the client tests, which are C# (MSTest and Playwright for .NET), in
  `test/Ren.Client.Tests`.  The unit tests in `test/*.test.js` run in Chrome, each file as one
  test.  CI runs them on the minified files too.
- `release <version>` dates the changelog, sets the version, runs CI, and commits and tags it
  as "Ren <version>".
  `pack <version>` builds a release from its tag and packs it as the NuGet package, and
  `export <version> <dir>` builds one and copies it into a host.

## 1.0.0 (2026-11-01)

The first release on its own.  Ren grew up inside a reporting system that's in daily use, so 1.0
isn't new code, but it is the first time it's been separate from that system, with its own build,
tests and docs.

Every class Ren defines or looks for is prefixed, so none can clash with a host page's own
classes.  Most of them weren't while Ren was part of that system, so a page moving over needs
its markup, its overrides of Ren's styles and any script that selects Ren's elements updating.
- `ren-` goes at the front: `ren-data-grid__cell--group`, the date/value chart's `ren-bar`, the
  data grid's per-cell `ren-r-3`, `ren-c-0` and `ren-h`, and generated GUID classes such as
  `ren-data-grid-<guid>`.  The chart axes' `tick` and `domain`, d3's names for them, aren't
  prefixed.
- The `js-*` hooks are `js-ren-*`, including the ones a page puts on its own elements
  (`js-ren-report-context`, `js-ren-report-settings`, `js-ren-report-settings-file` and so on),
  and the `qa-*` test hooks are `qa-ren-*`.
- `report-context-<guid>`, which the host page provides, syntax-highlighting tokens, element
  names and ids aren't prefixed.

[Class renames](docs/class-renames.md) lists every old and new name.

What that system called a "Razor view-based report" is a web report here, since nothing in Ren
cares how the host renders its pages:
- Its classes say `web-report` where they said `razor-view`, `razor-view-report` or
  `razor-view-based-report`: `ren-web-report-page`, `js-ren-web-report-download-module`.
- `Ren.WebReports` (with `getWebReportName`) and `Ren.WebReportDisplay` are what were
  `Ren.RazorViewBasedReports` and `Ren.RazorViewReportDisplay`.
- `ren.config`'s preset settings endpoints are `loadWebReportSettings` and
  `saveWebReportSettings`.
- A visualisation from the report's own markup is `isMarkupOriginVisualisation`.

The charts draw their SVG as plain DOM rather than with d3, with d3's scales, ticks and curves
ported across (so the axes pick the same ticks), so a page doesn't need d3.  For anything that
reached into the charts:
- `Ren.ChartUtils`, `Ren.ChartProps.setScales` and `Ren.DateValueChart_BarResize` are gone.
- A chart's `props.svg`, `props.chartGroup` and `props.defs` are SVG elements rather than d3
  selections, and `Ren.ChartSvgAxis` and `Ren.ChartSvgSeries` take and return elements.
- A series' `curve` is `Ren.ChartPaths.LINEAR` or `Ren.ChartPaths.BASIS`.
- The datum an element was drawn for is on `renDatum` (read it with `Ren.Svg.getDatum`) rather
  than `__data__`.

The client (`ren.js` and `ren.css`):
- Data grids with grouping, multi-level sorting, aggregation, calculated columns, column filters
  (including exclusion filters), format functions and copying to the clipboard.
- Date/value charts, with split series, date and calendar markers (whose labels can show on
  hover), and axis value formats.
- The change chart (`ren-change-chart`), for how a value moved between two periods across a list
  of things: each label gets a row with an arrow from its before value to its after value, all on
  one axis, so the big movers stand out.  `before-label` and `after-label` name the two periods
  in its legend and tooltips, and clicking a label or an arrow can open a popup report from a
  URL template filled in from the row.  It's deliberately simple for now, with no sorting or
  context-menu settings of its own.
- Filter modules, with cross-filtering between them.
- Report settings that can be saved and loaded, and popups and tabbed modules to show them in.
- Data sources as JSON (a tabular data set collection, columns and rows, or an array of objects),
  TSV, or renpack, the binary format the .NET package writes.
- `ren.config`, described by `ren.config.schema.json`, for endpoints, links, menus, the theme,
  working days and feature flags, and `Ren.configure()` for setting the same from script.
- `formatting` in ren.config, which sets the currency prefix and suffix, the decimal and
  thousands separators, the minus sign, and the date and date-time formats.
  `Ren.ValueFormatter.formatDate`, `formatDateTime` and `getExcelFormats` use them, as do the
  date format function templates.
- Its own HTML templates and format functions, so a page doesn't need to provide any.
- Visualisations that contain others.  A container has a `visualisationId`, and each child names
  it with `containerVisualisationId`, picks one of its slots with `containerSlot` when it has
  more than one, and is placed by its `containerOrder`, to any depth.  A container type that
  declares `containerOptions` lets the user add, remove, reorder and drag its children (but not
  in a downloaded report).
- `LinkTile` (an image and a title, the whole tile a link) and `TileGroup` (link tiles under a
  heading, in wrapping rows).
- `TaskBoard` (column headings over task lanes) and `TaskLane` (a lane with a cell for each
  column, which task tiles are added to and dragged between).

The .NET package (`Ren`, for netstandard2.0 and .NET Framework 4.8):
- `TabularDataSetCollectionBuilder`, which builds a collection from an `IDataReader`, a
  `DataTable` or a list of objects.
- Compression of a collection's columns into a shared dictionary.
- Writers for renpack (version 1, `application/x-ren-tabular-v1`) and JSON.

Putting it on a page of your own (see [docs/security.md](docs/security.md)):
- `ren.js` runs in strict mode and inside a function, so the only globals it adds are
  `window.Ren` and Prism's `window.Prism`.  It loads as a classic script, as a
  `<script type="module">`, inside a bundle, or after the page has loaded (injected, lazy-loaded
  or by a single-page app), when it starts up straight away.
- The user and session guids Ren's log records are kept in the page's storage under
  `ren-user-guid` and `ren-session-guid`, and the Editor's dark mode under `ren-dark-mode`.
  Those kept under the older `userGuid`, `sessionGuid` and `DarkMode` are moved to them.  The
  page's own guid is no longer `window.pageGuid`.  The user and session guids are only put in
  storage where `renLogInsert` is configured, as nothing else uses them, and they're made the
  first time an entry is logged.
- `ren.esm.js` is `ren.js` as an ES module, with `Ren` as its default export and as `Ren`, and
  `ren.js` exports `Ren` where it's loaded as a CommonJS module.  `Ren` is `window.Ren` either
  way.
- `ren.min.js`, `ren.esm.min.js` and `ren.min.css` are the same, minified with esbuild, each with
  a source map back to the original sources (about 1.5 MB of script rather than 5 MB).
- `ren.css` only styles Ren's own elements.  While Ren was part of that system it also set the
  page's `body` margin (`0 0.5rem 0.5rem`) and a pointer cursor on every button, so a page that
  relied on them needs to set them itself.
- Ren leaves the rest of the page alone too.  Resizing a compare filter's value box and dragging a
  data grid column put back the body's own `cursor` and `user-select` afterwards, rather than
  clearing them.  The class a container child's drag puts on the page, and the blank drag images
  of filter module items and grouping editor tiles, go on the report context rather than the
  body, where there is one.
- Ren names none of that system's own data sources, and leaves its setup script status module
  with it.  A named data source that should always be fetched afresh, or that the page polls in
  the background (kept out of the log, with its failures out of sight), says so with
  `Ren.Extensions.registerNamedDataSourceOptions(name, { noCache, quiet })`.
- `<ren-date-selector>` and `<ren-date-range-summary>` need no data source.  They show the
  report's own dates, those a data source would be requested with, where in that system they
  fetched its `DateSelector_Data` and `DateRangeSummary_Data`.  A host that works the dates out on
  its server gives every one of them a data source with
  `Ren.Extensions.registerVisualisationDefaults(typeName, defaults)`, which sets the options every
  visualisation of a type starts with; an element's own `src`, `fetch-uri` or `data-source-name`
  still wins.  Both render in a downloaded report whose data source isn't there.
- Numbers aren't formatted with d3 any more.  `Ren.ValueFormatter.locale.format` still takes the
  d3-style specifiers Ren uses (such as `"$,.2f"`, `"0.0%"` and `".1~f"`), but throws for others.
  Excel exports' DateTime columns now include the time.
- A named data source is given with `data-source-name`.  `sql-filename`, its name in that system,
  still works, but `data-source-name` wins where an element has both.
- The global error handler listens for `error` and `unhandledrejection` alongside the page's own
  handlers rather than replacing them, and only where `renLogInsert` is configured.  It no longer
  replaces `console.error`: Ren logs its own errors itself, and the page's `console.error` calls
  are left alone.  The `globalErrorHandler: false` feature flag turns it off, and
  `saveShortcut: false` leaves Ctrl+S to the browser rather than saving the report's settings.
- The library's own HTML templates are compiled into functions by the build, so a report that
  uses no functions, and none of the page's own templates, renders on a page whose content
  security policy doesn't allow `unsafe-eval`.  Format, calculation and binning functions, and the
  page's own templates, are compiled when they're used.  `Ren.Extensions.registerHtmlTemplate`
  takes a function or the template's source.  Turning rows into objects falls back to building
  each object by assignment where the policy blocks the generated function.
- The `userFunctions: false` feature flag stops Ren running code that comes with a report rather
  than with the page: functions and HTML written into report settings or the function editor,
  functions a report's settings add, and parameter values from report settings that could run as
  code once written into a function (anything with ``= ( ) [ ] { } ; ' " ` \`` or a line break).
  Each shows `#VALUE!`, and the function editor says it's turned off rather than opening.  The
  library's own functions and templates, and those the page provides itself (its template elements
  and `Ren.Extensions` registrations), still run.  It's on by default.

Notes:
- Ren needs write-excel-file 1.4 on the page alongside it.  `ren.js` has Prism built in.
- A build of 1.0.0 of the NuGet package went to a private feed before this release, without the
  package readme.  The code in it is the same.
