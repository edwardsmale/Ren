![Ren](images/ren-logo.png)

### Quick start

Ren finds everything it needs through the page's DOM, a `ren.config`, and some endpoints.

To get a grid on a page, you'll need to:
- Include `ren.css`
- Include `ren.js`
- Add a `<ren-grid>` element pointing at some data

#### A whole report

Create a page with HTML:

```html
<link rel="stylesheet" href="ren.css">

<script src="ren.js"></script>

<ren-grid src="/data/sales.json" show-row-and-column-headings />
```
On page load, Ren replaces `<ren-grid>` with a grid component using data fetched from your `src`
endpoint.

Ren needs no other scripts: it draws its charts and writes its Excel downloads itself, in the
browser.

In production, use `ren.min.js` and `ren.min.css`, which are the same, minified (about 1.8 MB
rather than 6 MB of script).  Each has a source map, so errors still point at Ren's own source.

To import Ren as an ES module, use `ren.esm.js` (or `ren.esm.min.js`):

```html
<script type="module">
    import Ren from "./ren.esm.js";

    Ren.configure({ featureFlags: { saveShortcut: false } });
</script>
```

A bundler can import `ren.esm.js` the same way, and `require()` of `ren.js` gets `Ren` as a
CommonJS module.  Either way `Ren` is also `window.Ren`, as the elements need it.

Putting Ren on a site of your own, with a content security policy, or where users can save
reports for each other, is covered in [security.md](security.md).

There are examples in `examples/`, one page per data format, all showing the same 15 rows of sales
data.  They need to be served over HTTP, because the pages can't fetch their data from `file://`,
so I've added a small server for them:

```
dotnet run --project build/Ren.Build -- build
dotnet run --project build/Ren.Build -- serve
```

Then open http://localhost:8080/examples/.

### Elements

Each `<ren-*>` element becomes a visualisation.  When the page is scanned, the element is replaced
with a `script.js-ren-report-settings` element holding the settings parsed from it, and a target element
for the visualisation to render into.  (The exceptions are the 'virtual' elements, such as
`<ren-data-source>` and `<ren-default-dates>`, which don't render anything, so they only get the
settings.)

The attributes are read like this:
- Attribute names are kebab-case, and become camel-case options, e.g. `show-row-and-column-headings`
  becomes `showRowAndColumnHeadings`.
- An attribute with no value, or `true`, means `true`.  `false` and `null` mean those values, and
  anything else is a string.
- Self-closing tags such as `<ren-grid ... />` are fine.  HTML5 doesn't actually support
  self-closing custom tags, so Ren fixes them up before it reads them.

Elements added to the page after it has loaded aren't picked up automatically; you have to ask for
a re-scan (see `scanPageForDataSources` under The message bus).

__Where the data comes from__

A visualisation gets its data from the first of these attributes that it has:
- `data-source-uri`: the URI as it is.  Nothing is added to it.
- `src` (or its longer name, `fetch-uri`): a URI, with the report's parameters added to it (see
  Parameters below).
- `data-source-name` (or its older name, `sql-filename`): a named data source.  The name is put
  on the end of the `namedDataSources` endpoint, and the report's parameters are added, as for
  `src`.

__Other common attributes__

- `id` gives the visualisation's saved settings a stable key.  Without one, the settings are keyed
  by the visualisation's type, data source name and position, so moving things around on the page can
  lose them.
- `data-format` says what format the data is in, rather than leaving Ren to work it out (see Data
  formats).
- `settings-group` shares the grouping, grid state and visualisation settings with the other
  visualisations in the same group.  `data-grouping-settings-group` and `grid-state-group` share
  just the one.
- `fill-available-space` sizes the visualisation to fill the space left in its container.
- `exclude-from-downloaded-reports` leaves the visualisation out when the report is downloaded.

__The elements__

The visualisations are `ren-grid`, `ren-key-value-grid`, `ren-chart`, `ren-calendar`,
`ren-word-cloud`, `ren-change-chart`, `ren-stat-bar`, `ren-filter-module`, `ren-filters-bar`,
`ren-paging-bar`, `ren-date-selector`, `ren-date-range-summary`, `ren-content-module`,
`ren-format-function-content-module`, `ren-html-content`, `ren-mind-map`, `ren-pre`, `ren-tabbed-module`,
`ren-expandable-module`, `ren-embedded-report`, `ren-parameters-module`,
`ren-uploaded-files-module`, `ren-tile-group`, `ren-link-tile`, `ren-task-board`, `ren-task-lane`
and `ren-task-tile`.  (The last five are containers or their children, which are easier to write
as report settings - see Containers.)

Each type's options are listed in its `availableOptions`, and the JSON settings editor shows them
too.

A change chart shows how something moved between two periods: a row per label, with an arrow from
its before value to its after value.  It picks the first text column as the labels and the first
two number columns as before and after, unless you name them.  Clicking a label or an arrow can
open a popup report, from a URL template filled in from the row:

```html
<ren-change-chart data-source-name="SearchTerms"
                  label-heading="SearchTerm" before-heading="RateBefore" after-heading="RateAfter"
                  before-label="Before" after-label="After"
                  value-format-function="percentage-no-dp"
                  label-popup-report="/SearchLog?SearchTerm={value}"
                  label-popup-report-title="Searches for {value}"
                  change-popup-report="/SearchTermDetail?SearchTerm={row.SearchTerm}" />
```

`{value}` is the label and `{row.Heading}` any of the row's values, with `{row.Heading:date}`
dropping a date's time.  A row missing a value its template takes isn't linked.

The legend and tooltips call the values by their columns' headings, unless you give them
`before-label` and `after-label`.

A mind map has a centre, with branches coming off it that branch again, each with its text on a
flat line, and labels anywhere on it.  It's drawn and edited on the page: right-click its centre,
a branch, a label or an empty part of it to add branches and labels, edit their text, colour a
branch, change its curve and direction, or move it onto another branch.  Drag a branch's text to
move it, the handle halfway along its curve to bend it, or its centre to move the whole map.  Drop
a label just above or below a branch's text, or use "Attach to branch..." on its menu, and it
moves with that branch, until it's dropped a long way from it.  "Add info icon" adds an icon in place of a label, which
shows more information in a popup when it's clicked.  The information is HTML, and an image pasted
into its editor is embedded in it.  "Info popup theme" on the icon's menu shows its popup in
light or dark colours.  "Colours..." on the map's menu recolours all its branches in a colour scheme,
and "Effects..." changes their hue, brightness, contrast and so on.  The element's own HTML is
the map's centre:

```html
<ren-mind-map settings-id="Plans">Garden <b>plans</b></ren-mind-map>
```

Its branches, its labels, where it was moved to and its colour scheme are saved with the report
settings, in `mindMapBranches`, `mindMapLabels`, `mindMapCentreLeft`, `mindMapCentreTop` and
`colourScheme`.  "Create > Mind map" on the page's menu adds one in a popup.

Preformatted text, such as notes about code, goes in a `ren-pre`.  It keeps its line breaks and
spaces, as a `<pre>` does, but wraps long lines, and colours names (such as `FirstName`), dotted
expressions (such as `Pond.FishName`) and filenames with line numbers (such as
`PondCleaner.cs:40-52`).  It can also be used in the HTML of a mind map's info icon:

```html
<ren-pre>
PondCleaner.cs:40-52 sets Pond.FishName
    from the FirstName given.
</ren-pre>
```

### Report contexts

A report context is the element that a report lives in.  The report's parameters, settings and data
all belong to its context, which is what allows one page to hold several reports.  (Popups and
embedded reports have their own contexts too.)

```html
<div class="js-ren-report-context"
     data-report-name="Sales/Overview"
     data-request-url="/Reports/Sales/Overview?region=North&startDate=2026-01-01">
    <script type="application/json" class="js-ren-input-parameters">{ "region": "North" }</script>

    <ren-grid data-source-name="Sales/Overview" />
</div>
```

The classes and attributes are:
- `js-ren-report-context` marks the element as a report context.
- `data-report-name` is the report's name, which its settings are saved under.
- `data-request-url` is the URL the report was requested with.  Its query parameters are the
  report's parameters.
- `data-report-context-guid` is added by Ren, to identify the context.
- `js-ren-report-context--on-page`, `js-ren-report-context--inside-popup` and
  `js-ren-report-context--embedded-report` say whether it's the page's own report, a report opened in a
  popup, or a report embedded in another.

On a page of your own, the easiest way to make one is a `<ren-report-context>` element, which Ren
turns into the div above when the page loads (keeping whatever's inside it):

```html
<ren-report-context report-name="SearchSynonyms">
    <ren-grid data-source-name="SearchSynonyms" />
</ren-report-context>
```

It's marked as the page's own report (`js-ren-report-context--on-page`), and its request URL is the
page's unless you give it a `request-url` attribute.  Any other attributes, such as an `id` or
`class`, are carried over to the div.

If there's no report context on the page, Ren makes the closest element that contains all of the
page's `<ren-*>` elements one (or the body, if there are none), so the rest of a host page's layout
is left alone.  The exception is a page served
by a host layout (i.e. one that defines `window.reportUrl`, see Page globals), since the layout is
expected to provide its own contexts.

### Parameters

__Input parameters__

The `script.js-ren-input-parameters` element inside the report context holds the request's parameters
as JSON.  Format functions and templates read them through `Ren.ReportInputParameters`.

You should leave out the parameters the host only uses to serve the page (`isPopup`,
`isEmbeddedReport`, `settingsName` and `isPreset`).

__Data source URI parameters__

When a visualisation's data comes from a `src` or `data-source-name`, these query parameters are
added to its URI:
- The report's query parameters, from `data-request-url`
- The element's own attributes that aren't options, so `<ren-grid src="/x" region="North" />`
  requests `/x?region=North`
- The dates: `startDate`, `endDate`, `compareStartDate` and `compareEndDate`, from the page's
  `<ren-default-dates>` or a date selector
- The uploaded file parameters, from an uploaded files module: `uploadedFile`, `uploadedFiles`,
  `uploadedFilesDelimiter`, `uploadedFilesHaveHeaderRows`, `uploadedFilesColumnHeadings`,
  `uploadedFilesSkipIISNoise` and `uploadedFilesApplyBSTCorrection`

All of the names are camel-cased.  Where the same parameter comes from more than one place, the
report's query parameters win over the attributes, and the attributes win over the dates.

Any parameter ending in `Date` is written as a sortable date (e.g. `2026-10-21`), and the query
string is sorted by name.  This means that the same request always ends up with the same URI, no
matter what order the parameters were added in.

__Default dates__

```html
<ren-default-dates date-range="L12M" whole-months />
```

This sets the dates for the report's data sources.  You can give a `start-date` and `end-date`, or
a `date-range` acronym such as `L12M` (the last 12 months), plus the `compare-` versions of each.
`whole-weeks`, `whole-months`, `whole-quarters`, `whole-years` and `up-to-today` round the dates.

`<ren-data-source>` takes the same date attributes, if a data source needs different dates to the
rest of the report.

### Report settings

Everything about a report's visualisations (what they show, and how they're grouped, filtered,
sorted and laid out) is held in report settings, which are JSON in `script.js-ren-report-settings`
elements:

```html
<script type="application/json" class="js-ren-report-settings">
{
    "visualisations": [{ "visualisationTypeName": "DataGrid", "targetSelector": "#sales" }],
    "dataSources": [{ "dataSourceUri": "/data/sales.json" }],
    "dataGroupingSettings": {},
    "gridState": {}
}
</script>
```

A few things to note:
- `visualisation` and `dataSource` can be single objects rather than arrays.
- All of the settings elements on the page are merged, in the order they appear.
- `<ren-*>` elements are turned into settings elements when the page is scanned (see Elements), so
  you can mix and match the two.
- Rather than writing settings into the page, it can name an endpoint that gives them, with
  `<ren-report-settings src="/reports/sales/settings" />`.  Ren fetches each of these before it
  reads the page's settings, and puts what the endpoint returns in a settings element where the
  `<ren-report-settings>` was.  An endpoint with no settings for the page answers with not found,
  nothing, or `null`, and the element is just removed.
- With `allow-save`, as in `<ren-report-settings src="/admin/products/settings" allow-save />`, the
  settings can be saved back to the same endpoint, which is handy for a page that has no settings
  store, like an admin page with a grid on it.  Right-clicking the page, or an empty part of a
  visualisation rather than anything in it, offers "Save settings", which POSTs the settings to
  `src` as JSON, exactly as a settings file holds them, so the endpoint can just write the
  request's body over the file it gives.  A page without a report header has no Edit toggle, so the
  same menu turns edit mode on there, and in edit mode a floating popup can be added to the page,
  with its "Add to report" button or its Window menu.
- `js-ren-report-settings-file` marks the settings loaded from a saved file, as opposed to the ones the
  page was written with.  An embedded report's settings file is skipped, because the containing
  report's file already has its visualisations, and applying both would put two of each on the
  page.

__Page background__

`pageBackground` gives the page a colour, an image, or an image over a colour.  "Page background..."
on the page's menu sets it.

```json
"pageBackground": { "colour": "#f4f7fa", "imageUrl": "/images/hills.jpg", "scaling": "contain" }
```

- `scaling` is `cover` (the default, filling the page), `contain` (fitting within it), `stretch` or
  `original`.
- `position` is a CSS position such as `left top`, and is `center` by default.
- `isRepeated` tiles the image, and `scrollsWithPage` lets it scroll rather than stay still.
- An embedded report's background is only used when it's a page of its own.

__Anchored popups__

A popup can be anchored to a corner of another visualisation, so that it stays beside it as that
one moves, grows or shrinks, as a filter module might sit just below its grid (its other settings
left out here):

```json
{
    "visualisationTypeName": "FilterModule",
    "isPopup": true,
    "positionedRelativeTo": "ProductGrid",
    "positionedRelativeToCorner": "BottomLeft",
    "popupLeft": 5,
    "popupTop": 20
}
```

- `positionedRelativeTo` is the other visualisation's key: its `<ren-*>` element's ID, if it has
  one.  Giving the anchor an ID is best, as the key of one without is made from its type and a
  count of those like it made before it, which can change.
- `positionedRelativeToCorner` is `TopLeft`, `TopRight`, `BottomLeft` or `BottomRight`.
- `popupLeft` and `popupTop` are then the window's offset from that corner, rather than its
  position on the page.
- The popup is hidden until its anchor has rendered and stopped changing size, so it isn't seen to
  jump.  A popped-in popup makes room for itself in the page, which grows to take it in.

In edit mode, dragging a popup shows a circle at each corner of the other visualisations.  Dropping
it once the mouse has passed over one anchors it to that corner, at the offset it's dropped at;
moving back onto that circle, having left it, lets go of it again.  An anchored popup's Window menu
offers "Stop anchoring", which leaves it where it is on the page.  If its anchor is removed, it's
left where it is in the same way.

__Settings stores__

Saved settings are kept in a settings store.  There are four kinds of saved settings: `preset` (the
report's own named presets), `user`, `default` (the report's default for everyone) and
`sqlBasedPreset`.

Which store is used depends on `settingsStore` in `ren.config`:
- `"http"` (the default) uses the settings endpoints (see Endpoints).
- `"localStorage"` keeps the settings in the browser, which is handy for a page without a server.
- Anything else is the name of a store registered with `Ren.Extensions.registerSettingsStore`.

### Containers

A visualisation can hold others.  I added this for menus of links and task boards, where the
page is really just a list of things the user wants to add to, take away from and shuffle about,
and having it in the report settings means all of that gets saved like any other change.

It works by ID rather than by nesting the JSON:
- The container has a `visualisationId`.  This is what its children point at, and unlike
  `visualisationGuid` it stays the same between loads.  (If you leave it out, the container gets
  one made up for it, but then you've nothing to point the children at, so you'll want to give
  one.)
- Each child has a `containerVisualisationId` naming its container, and a `containerOrder`, lowest
  first.  A child with a container doesn't need a `targetSelector`, only the container does.
- A container with more than one place for its children (a task lane has one for each of the
  board's columns) calls each place a slot, and a child picks one with `containerSlot`.  A child
  that names no slot, or one the container hasn't got, goes in the first.  The orders are counted
  within a slot.

A child can be a container too, so they nest as deep as you like.  The order the visualisations
appear in the settings doesn't matter, because a child that turns up before its container is held
back until the container has rendered.  The flip side is that a child whose container never turns
up (a typo in the ID, say) is never shown, and nothing tells you, so that's the first thing to
check when a tile goes missing.

This is a Sales menu, a tile group with a link tile in it:

```html
<div class="js-sales-menu"></div>

<script type="application/json" class="js-ren-report-settings">
{
    "visualisations": [
        {
            "visualisationTypeName": "TileGroup",
            "visualisationId": "sales-menu",
            "targetSelector": ".js-sales-menu",
            "heading": "Sales",
            "subheading": "reports"
        },
        {
            "visualisationTypeName": "LinkTile",
            "containerVisualisationId": "sales-menu",
            "containerOrder": 1,
            "title": "Sales by Category",
            "url": "/SalesByCategory?Category=Paper",
            "imageUrl": "category-icon.png",
            "imageFilter": "hue-rotate(275deg)"
        }
    ]
}
</script>
```

__Editing the children__

A container type can say which types of children it takes, in its `containerOptions`, and if it
does the user can add, remove and reorder them from the context menu.  They can also drag a child
somewhere else by holding the mouse button down on it, and the others slide out of its way.  None
of this is offered in a downloaded report, since it couldn't be saved anywhere.

__The container types__

- `TileGroup` lays out its tiles in rows that wrap, under a `heading` and an optional
  `subheading` (shown after the heading, in a lighter style).  `tileWidth` (16rem by default) and
  `tileGap` are CSS lengths.  Link tiles are the only thing its context menu will add.  Tiles in
  its `"archived"` slot are shown below the others, collapsed under an "Archived" row that's
  clicked to expand them, which is hidden while there are none.
- `LinkTile` isn't a container, but it's what goes in a tile group: an image with a `title`
  underneath, the whole tile being a link to `url`.  `imageFilter` is a CSS filter for the image,
  which is how I get several colours out of one icon.  The `url` and `imageUrl` go through
  `Ren.HostUrls`, so if the page defines `reportUrl()` and `imageUrl()` (see Page globals) the
  host gets to map them, and otherwise they're used as they are.  `"openInNewTab": true` opens
  the link in a new tab.  The title, link, image and filter can all be edited from the tile's
  context menu, "Open in new tab" there sets or clears `openInNewTab`, and ticking "Archive tile"
  moves the tile into its group's archived slot (`"containerSlot": "archived"`), unticking it
  back.
- `TaskBoard` has a row of `columns` across the top, each `{ "id", "heading", "subheading" }`,
  and its children are task lanes, one under the other.  `columnWidth` (18rem by default) and
  `laneHeadingWidth` (11rem) are CSS lengths.  Dragging a column's right edge gives it a `width`
  of its own, and double-clicking the edge takes it away again.  Columns are added and removed
  from the headings' context menu, and moved by holding the mouse button down on a heading for
  half a second and dragging it, as lanes and tiles are.
- `TaskLane` has a `heading` and a cell for each of its board's columns, and its children are task
  tiles.  The slots are the column IDs, so a tile's `containerSlot` says which column it's in.
  Tiles can be dragged between cells and into other lanes.  The lane's colour, on its heading and
  along the top of its cells, is the `--ren-task-lane-colour` CSS variable, which you can set
  through the lane's `moduleCssClass`.  The [-] after the lane's heading collapses the lane,
  setting `"collapsed": true` and hiding its cells, and the [+] it then shows expands it again.
  "Set lane summary text..." in the heading's menu sets `summaryHtml`, HTML shown across the
  columns while the lane is collapsed.

A task board looks like this (with a tile's text cut short):

```json
{
    "visualisations": [
        {
            "visualisationTypeName": "TaskBoard",
            "visualisationId": "board",
            "targetSelector": ".js-task-board",
            "columns": [
                { "id": "start", "heading": "Start" },
                { "id": "next", "heading": "Next", "subheading": "once these are done" }
            ]
        },
        {
            "visualisationTypeName": "TaskLane",
            "visualisationId": "lane-docs",
            "containerVisualisationId": "board",
            "containerOrder": 1,
            "heading": "Docs",
            "moduleCssClass": "lane-colour-1"
        },
        {
            "visualisationTypeName": "TaskTile",
            "containerVisualisationId": "lane-docs",
            "containerSlot": "next",
            "containerOrder": 1,
            "taskId": "M",
            "taskTitle": "Docs and changelog",
            "taskStatus": "NotStarted",
            "contentHtml": "Document containers in the quick start."
        }
    ]
}
```

### Data formats

Ren works out a data source's format by checking, in order:
1. The element's `data-format` attribute
2. The response's content type
3. The structure of the content itself

Whatever the format, the data is converted into a tabular data set collection (described below),
which is what the rest of Ren works with.

The formats are:
- `renpack`: binary, with the content type `application/x-ren-tabular-v1`, starting with the bytes
  `RENP`.  It's read on a worker, so big data sets don't hold up the page.  See
  [renpack.html](../examples/renpack.html).
- `script-element-html`: HTML holding `ren-tabular-data-set-collection-json` script elements (see
  Embedded data).
- `columns-and-rows`: `{ "columns": [...], "rows": [[...], ...] }`.  See
  [columns-and-rows.html](../examples/columns-and-rows.html).
- `array-of-objects`: `[{ "Product": "Pens", "Revenue": 12.5 }, ...]`.  See
  [array-of-objects.html](../examples/array-of-objects.html).
- `tsv`: tab-separated, with the headings on the first line.  It's recognised by the content type
  `text/tab-separated-values`, otherwise you'll need `data-format="tsv"`.  See
  [tsv.html](../examples/tsv.html).
- `tabular-data-set-collection`: Ren's own JSON.  Any JSON that isn't one of the other formats is
  read as this.  See
  [tabular-data-set-collection.html](../examples/tabular-data-set-collection.html).

Formats registered with `Ren.Extensions.registerDataSourceFormat` are sniffed after the built-in
ones, but before `tsv`.

Unfortunately, TSV values currently all come through as strings, numbers included.  If that's a
problem, it's best to use one of the JSON formats for now.

__Column hints__

In `columns-and-rows`, each column can be just a name, or an object of hints:

```json
{ "name": "Revenue", "heading": "Revenue (£)", "type": "number", "format": "Currency" }
```

`type` is `number`, `date`, `datetime` or `string`, and `format` is `General`, `Number`, `Integer`,
`Currency`, `Percentage`, `Id`, `Date` or `DateTime` (in any case).  Without hints, Ren works the
types out from the values.

Text sorts by its character codes, so capitals come before small letters.  `"sort": "alphabetical"`
makes grids sort a text column as a person would: case and accents are ignored, and `Track 9` comes
before `Track 10`.

__Tabular data set collection__

```json
{
    "DataSourceUri": "/data/sales.json",
    "TabularDataSets": [{
        "Title": "Sales",
        "TabularDatas": [{
            "Title": "Sales",
            "IsColumnCompressed": [false, true, false],
            "ColumnModels": [
                { "Heading": "__Count", "ColumnId": "__Count", "Visible": false, "AggregationType": 0, "ColumnFormat": 1 },
                { "Heading": "Product", "ColumnId": "Product", "Visible": true, "AggregationType": 10, "ColumnFormat": 0 },
                { "Heading": "Revenue", "ColumnId": "Revenue", "Visible": true, "AggregationType": 0, "ColumnFormat": 3 }
            ],
            "RowModels": [{ "CV": [1, 0, 12.5] }, { "CV": [1, 1, 7] }]
        }]
    }],
    "CompressionDictionary": ["Pens", "Paper"]
}
```

Each data set is a tab, and each of its `TabularDatas` is a grid on that tab.

The first column is always a hidden `__Count`, which is 1 in every row; this is what counts the rows
when they're grouped.

A compressed column's values are indexes into the `CompressionDictionary`, rather than the values
themselves.  (`RowModels` can use `RowValues` instead of `CV`.)

`AggregationType` and `ColumnFormat` are numbers from `Ren.AggregationTypeEnum` and
`Ren.SpreadsheetColumnFormatEnum`: here 0 is Sum and 10 no total, and 0 is General, 1 Number and 3
Currency.

There's a full example in `examples/data/sales.collection.json`.

__Embedded data__

Data can be written into the page, rather than fetched:

```html
<script type="application/json"
        class="ren-tabular-data-set-collection-json"
        data-source-uri="/data/sales.json">
    { "DataSourceUri": "/data/sales.json", "TabularDataSets": [...] }
</script>
```

A data source with the same URI uses this, and doesn't make a request.  This is how a downloaded
report carries its data with it.

### Changing the rows of a data source

A page can change the rows of a data source it has made itself, and every visualisation showing them
is brought up to date.  A grid redraws only the cells that have changed, and keeps its scroll
position, selection, sorting, filters and expanded groups.

The data source needs a `rowKey`: the name of the column that says which row is which.  Each row
needs a value of its own there, and the column can be hidden.

```js
const uri = "/inline/tracks";

Ren.DataSources_ProduceDataSource.produceDataSourceFromTabularDataSetCollection(
    Ren.DataSourcesAdapter_ArrayOfObjects.adaptResponse(
        {
            rowKey: "Id",
            columns: [{ name: "Id", type: "string" }, { name: "Plays", type: "number" }],
            rows: [{ Id: "a", Plays: 3 }, { Id: "b", Plays: 5 }]
        },
        uri,
        "Tracks"
    ),
    uri
);

// Later on:
Ren.DataSources.setRows(uri, [{ Id: "b", Plays: 6 }, { Id: "c", Plays: 0 }]);
```

`setRows(uri, rows)` takes the complete new list, and works out which rows have changed, which are
new and which have gone.  The rest are for when the page knows that already:
- `updateRows(uri, [{ key, values: { column: value } }])` changes only the columns given.
- `addRows(uri, rows)` adds rows after the others.
- `removeRows(uri, keys)` removes rows.

Each returns how many rows it changed, added or removed, and takes a last `{ dataTabIndex }`
argument, 1 by default.  A row's key can't be changed.  An empty or repeated key is an error, and
nothing is changed; a key or column that isn't there is logged and skipped.

The data changes straight away, and it's drawn once in the next frame however many calls are made.
Drawing waits while a mouse button is held down or a context menu is open.  A row moves as soon as
the value it's sorted by changes.

A filter by row index (`includeRowIndexes`) follows its rows.  To give it other rows along with new
data, set it after calling `setRows`.

To show just the rows a page chooses, filter by their keys instead, with an `includeRowKeys` row
filter.  An empty list shows no rows, and keys that aren't there are ignored:

```js
const { sortFilterGroup } = visualisation.instance.dataGrids[0].dataGroupingSettings;

sortFilterGroup.setRowFilterPredicates([{ type: "includeRowKeys", rowKeys: ["b", "c"] }]);
```

This replaces any other row filters.  Pass an empty array to show every row.

The `dataSourceChanged` message's `change` is `{ kind, dataTabIndex, rowIndexes, columnIndexes,
rowIndexMap }`.  `kind` is `"values"`, or `"rows"` if rows were added, removed or reordered, when
`rowIndexMap` gives each old row's new index, or -1 if it's gone.

To find out which rows a grid is showing, use these on a `visualisation.instance.dataGrids` entry:
- `getRowKey(element)` gets the key of the row that an element, such as an event's target, is in.
  It's null for headings, group rows and totals.
- `getShownRowKeys()` gets the keys of the data rows shown, in order, whether or not they're scrolled
  into view.

Both go by what's drawn, so they're still right while drawing is waiting.

A grid may not have redrawn itself by the time a page gets `dataSourceChanged`.  Use
`dataGridDataChanged(dataGridGuid, change)` for anything that depends on what the grid shows.  It's
sent in the same frame, before anything's painted.

To show a visualisation something else entirely, such as another data source, recreate it.  With
`keepUntilRendered`, what it showed before stays there until the new content has been drawn:

```js
visualisation.recreate(newDataSourceUri, { keepUntilRendered: true });
```

### Data requests

Every data source request:
- Sends `Accept: application/x-ren-tabular-v1, application/json, */*;q=0.1`
- Sends `Cache-Control: no-cache`, unless the page has a `.js-ren-is-cache-enabled` element with the
  value `True`
- Applies the `dataSourceRequests` settings from `ren.config` (`credentials` and `headers`)
- Calls each hook registered with `Ren.Extensions.registerDataSourceRequestHook(hook)`, as
  `hook(uri, options)`, so the host can change the fetch options

The `Accept` header is like that for a few reasons.  Asking for JSON means a server sends back its
error details as JSON, rather than as an HTML error page.  The binary formats Ren can read are listed
first, to tell the server it can reply with one of them.  And anything else is accepted last, so
that an endpoint serving some other format replies, rather than refusing with a 406.

If a request fails, the error is shown in place of the visualisation.  The error response can be
JSON, like this:

```json
{ "Error": "Timeout expired", "Details": "...", "SqlThatFailed": "...", "IsUserFacing": false }
```

Any other response body is shown as it is.  Note that an empty body counts as an error.  A 404 from
a named data source doesn't, though, because some named data sources are virtual.

### ren.config

The page's configuration: endpoints, formatting, links, menus, theme, working days and feature
flags.  The
properties are described in `ren.config.schema.json`, which the build copies into `dist/`.
If your config file's `"$schema"` points at it, VS and VS Code will complete and check it.

```html
<script type="application/json" class="js-ren-config">
{ "endpoints": { "namedDataSources": "/data/" }, "theme": { "accent": "#0288d1" } }
</script>
```

The configuration is built up from:
1. Ren's defaults
2. Any `Ren.configure({...})` calls, which have to come after `ren.js` is loaded, and can only
   pass data
3. The `js-ren-config` element, which wins

It's read the first time it's needed, then frozen, so changing it after that has no effect.

Feature flags turn features off: setting a flag to `false` disables its feature.

### Formatting

`formatting` in `ren.config` sets how currency, numbers and dates are shown, in the grids, the
charts, format functions and Excel exports.  The defaults are British:
- `currencyPrefix` (`"£"`) and `currencySuffix` (`""`), so an empty prefix and a `"€"` suffix,
  with the separators below swapped, gives `1.234,50€`;
- `decimalSeparator` (`"."`), `thousandsSeparator` (`","`) and `minusSign` (`"-"`);
- `dateFormat` (`"dd/MM/yyyy"`) and `dateTimeFormat` (`"dd/MM/yyyy HH:mm:ss"`).

The date formats' letters are `yyyy`, `yy`, `MMMM`, `MMM`, `MM`, `M`, `dd`, `d`, `HH`, `H`, `mm`
and `ss`, and text in single quotes is written as it is.  Month names are still English.  Excel
exports get the same formats, so a DateTime column now keeps its time there.

Chart axes don't follow these yet: their dates have formats of their own, from
`Ren.ChartDateTime`.

### Theming

Ren draws in light colours, but the ones it works out in script (rather than leaving to the
stylesheet) come from `--ren-*` CSS custom properties when the page sets them on the body.  So to
give Ren a dark theme, I'd set those under a body class of my own, restyle whatever else I want in
my own stylesheet, and notify `Ren.Messages.Events.themeChanged` whenever the class goes on or off,
so the grids and word clouds redraw.  The properties, with their light defaults, are:
- `--ren-data-grid-background` (`#FFFFFF`) and `--ren-data-grid-group-background` (`#F4F4F4`),
  from which the group rows' shades and text colours are worked out;
- `--ren-data-grid-edge-border` (`1px #CCCCCC`), `--ren-data-grid-heading-row-background`
  (`#EEEEEE`), `--ren-data-grid-heading-row-border-colour` (`#CCCCCC`) and
  `--ren-data-grid-null-cell-background` (`#FEFFE3`);
- `--ren-data-grid-totals-row-border` (`1px #BBBBBB`) and
  `--ren-data-grid-totals-row-background` (`#EEEEEE`);
- `--ren-cell-selection-border-colour`, `--ren-cell-selection-heading-background` and
  `--ren-cell-selection-heading-colour` (`#217346`, `#D2D2D2` and `#217346`);
- the grids' other properties, under Theming grids below;
- `--ren-toggle-switch-on-background`, `--ren-toggle-switch-off-background` and
  `--ren-toggle-switch-knob-background` (`#4d85ff`, `#C6C6C6` and `white`);
- `--ren-word-cloud-invert-colours`, which inverts the word clouds' colours when it's `1` (a
  word cloud's own invert setting then turns them back).

Script reads them with `Ren.Theme.getValue(name, defaultValue)`, or puts
`Ren.Theme.cssValue(name, defaultValue)` into a style rule, leaving the `--ren-` off the name.

#### Theming grids

The `--ren-data-grid-*` properties can be set for some grids rather than the whole page.  Set them on
the body, on an element around the grids, or in a grid's own `style` option, in its markup or its
report settings.  (A class or ID on the `<ren-grid>` itself won't do, as Ren replaces that element.)
As well as those above, they are:

| Property | Default | |
|---|---|---|
| `--ren-data-grid-font-family` | `Arial, Helvetica, sans-serif` | |
| `--ren-data-grid-font-size` | `0.75rem` | Larger text may need a `row-height` too |
| `--ren-data-grid-cell-padding` | `0.25rem` | At the cells' left and right |
| `--ren-data-grid-text-colour` | The page's | |
| `--ren-data-grid-row-border` | `1px #E8E8E8` | The lines between rows |
| `--ren-data-grid-column-border` | `1px #E8E8E8` | The lines between columns |
| `--ren-data-grid-top-border` | The row border | The line above the heading row |
| `--ren-data-grid-heading-row-colour` | The text colour | |
| `--ren-data-grid-heading-row-font-weight` | `bold` | |
| `--ren-data-grid-sorted-heading-colour` | `#1D3FA8` | The sorted column's simple heading |
| `--ren-data-grid-number-align` | `right` | Or `left` |
| `--ren-data-grid-null-cell-text` | `'NULL'` | In quotes, so `""` shows nothing |
| `--ren-data-grid-row-hover-background` | `#FFEFFE` | |
| `--ren-data-grid-row-hover-colour` | `black` | |
| `--ren-data-grid-strip-background` | `#EEEEEE` | The strips of row and column headings |
| `--ren-data-grid-strip-colour` | The page's | |
| `--ren-data-grid-strip-border-colour` | `#CCCCCC` | |

Lengths need a unit, even for zero, and colours are best given in hex, as Ren works out others from
them.  Columns are fitted to their contents in the grid's own font, so load a web font before the
grid is drawn.

For example, this gives plain rows with only a line beneath each:

```css
.plain-grids
{
    --ren-data-grid-font-family: "Segoe UI", sans-serif;
    --ren-data-grid-font-size: 14px;
    --ren-data-grid-cell-padding: 8px;
    --ren-data-grid-row-border: 1px #E2E4EE;
    --ren-data-grid-top-border: 0px;
    --ren-data-grid-column-border: 0px;
    --ren-data-grid-edge-border: 0px;
    --ren-data-grid-heading-row-background: #FFFFFF;
    --ren-data-grid-heading-row-border-colour: #E2E4EE;
    --ren-data-grid-null-cell-background: #FFFFFF;
    --ren-data-grid-null-cell-text: "";
    --ren-data-grid-number-align: left;
}
```

```html
<div class="plain-grids">
    <ren-grid src="/tracks" row-height="36" totals-row="None" stat-bar="false" quick-links="false"
              undo-links="false" variations="false" show-column-header-down-arrows="false"></ren-grid>
</div>
```

If the grid has `dataGroupingSettings` in its report settings, they say where its totals row goes
instead: `"totalsRow": { "position": "None" }`.

### Endpoints

`endpoints` in `ren.config` gives the URL of each server action Ren uses.  A URL starting with `/`
has `endpoints.baseUrl` put in front of it.

A missing endpoint hides the feature that needs it, so a page that only shows data doesn't need any
endpoints at all.

__Data__

`namedDataSources` is a GET, with the data source's name and parameters on the end.  It can return
data in any of the formats.

__Settings__

There are four `load` and four `save` endpoints, one for each kind of saved settings:
`loadUserReportSettings`, `loadDefaultReportSettings`, `loadWebReportSettings` and
`loadSqlBasedReportPresetSettings`, and the same for `save`.
- The `load` endpoints are a GET with `?reportName=&settingsName=`, returning the report settings
  JSON.  A 404, or an empty body, means there are no settings.
- The `save` endpoints are a POST of `{ serializedReportSettings }`.
- `deleteUserReportSettings` is a POST of `{ reportName, settingsName }`.
- `listReportSettingsFiles` is a GET with `?reportName=&onEditorPage=`, returning a JSON list of
  the settings files.

__Images__

"Page background..." on the page's menu offers a colour, and images too if `backgroundImages` is
given.  "Edit image..." on a link tile's menu likewise offers images if `tileImages` is given, and
otherwise just a box for the image's address.
- `backgroundImages` and `tileImages` are each a GET returning a JSON list of `{ name, url }`.
- `uploadBackgroundImage` and `uploadTileImage` are each a POST of a form with the image as `file`,
  returning its `{ name, url }`.
  Without it, only the images already on the server are offered.
- The `url` is kept in the report settings.  A background's starting with `/` is
  relative to the page's server, and a tile's goes through the page's `imageUrl()`, if it has one.

__Everything else__

The rest are for optional features, and are described in the schema: `generateReport`,
`updateConnectionHeartbeat`, `disposeConnection`, `renLogInsert`, `eventInsert`, `makeRequest`,
`makeRequestAndExtract`, `fetchImage`, `listSharedFunctions`, `sharedFunctions`,
`convertToSettingsOnlyReport`, `uploadFiles`, `savePastedData`, `autoDetectUploadedFileDelimiter`,
`visualisationDimensions` and `upsertVisualisationDimensions`.

### The message bus

Ren's various parts talk to each other through `Ren.Messages`, and the host page can join in.  There
are two kinds of message: events say something has happened, and requests ask for something to be
done.

```js
Ren.Messages.Events.filterChanged.handle((tabularDataGuid, settingsGroup, reportGuid) => {
    console.log("Filtered", tabularDataGuid);
});

Ren.Messages.Requests.renderUnrenderedVisualisations.notify();
```

`handle(callback)` adds a listener, and `handleOnce(callback)` adds one that is removed once it has
been called.  To remove listeners later, you can add them inside
`Ren.Messages.withOwner(owner, register)`, which tags them with an owner, then remove them all with
`removeListenersByOwner(owner)`.  (`removeListener` removes just the one.)

`notify(...)` queues a message, so that repeats of it are merged, and `notifyImmediately(...)`
sends it straight away.

__Events__

These are the events a page is most likely to want:
- `pageLoaded()` and `allReportsLoaded()`
- `dataSourceChanged(dataSourceUri, change)`, when a data source's rows have been changed (see
  Changing the rows of a data source)
- `dataGridDataChanged(dataGridGuid, change)`, when a grid has redrawn itself for one of those changes
- `dataSourceRemoved(dataSourceUri)`
- `visualisationRendered()` and `visualisationDataChanged(visualisationGuid, dataSourceUri)`
- `filterChanged(tabularDataGuid, dataGroupingSettingsGroup, containingReportGuid)`
- `filterGroupChanged(tabularDataGuid, filterGroup, filterSet, containingReportGuid)`
- `groupingsChanged(tabularDataGuid, dataGroupingSettingsGroup, containingReportGuid)`
- `selectedValuesChanged(visualisationGuid, getStatBarValues)`
- `reportSettingsLoaded()` and `reportSettingsSaved(success, url, errorDetails)`
- `reportUrlChanged(reportContextGuid, reportUrl)`
- `reportDownloaded()` and `reportDownloadFailed()`
- `themeChanged()`, which a host notifies after changing the `--ren-*` theme properties
- `generalEvent(eventName, data)`

__Requests__

- `renderUnrenderedVisualisations()`
- `saveDefaultReportSettings()`
- `scanPageForDataSources(callback)`, which scans for `<ren-*>` elements added since the page loaded
- `createAdHocVisualisation()`
- `redrawColumn(columnHeading)`, which draws a column's cells again (see Controls in cells)

`Ren.Messages.Events` and `Ren.Messages.Requests` have the full lists.

### Extensions

`Ren.Extensions` is how a host adds its own stuff to Ren.  It doesn't matter if a registration is
made before the part of Ren it extends has loaded; it's kept until it has.

- `registerDataSourceFormat(format)` adds a data format, with a `name`, `contentTypes`, `sniff` and
  `parse` (or, for a binary format, `isBinary`, `sniffBuffer` and `parseBuffer`).
- `registerDataSourceRequestHook(hook)` changes every data request's fetch options (see Data
  requests).
- `registerNamedDataSourceOptions(name, options)` changes how one named data source is fetched:
  `noCache` always fetches it afresh, and `quiet`, for one the page polls in the background, keeps
  its requests out of the log and its failures out of sight.
- `registerSettingsStore(name, store)` adds a settings store, with `load`, `save`, `delete`, `list`,
  `canSave` and `canList`.
- `registerPageHooks(hooks)` gives Ren the host page's behaviour, such as `isEditorPage`,
  `readInputs`, `settingsLoaded` and `getFallbackSettings`.  `openSqlInEditor(sql)` opens SQL in
  the host's SQL editor, for the "Show data" links in a report's text; without it they're left
  as plain text.
- `registerVisualisationType(type, tagOptions)` adds a visualisation, and its `<ren-*>` element.
  A type whose visualisations need no data source can be offered on the page's "Create" menu by
  giving it `standaloneCreation: { text, getOptions }`, `text` being the menu item's and
  `getOptions`, which can be left out, giving the options a new one starts with.
- `registerVisualisationDefaults(typeName, defaults)` sets the options every visualisation of a
  type starts with, which its element's attributes override.  `<ren-date-selector>` and
  `<ren-date-range-summary>` show the report's own dates, from `<ren-default-dates>` and the
  report's query string, but a host that works them out on its server can give them a data source
  with, say, `registerVisualisationDefaults("DateSelector", { dataSourceName: "Dates" })`.  The
  selector's has a row for the date range and one for the range compared against, each with a
  `StartDate` and an `EndDate`, and the summary's has one row with `StartDate`, `EndDate`,
  `CompareStartDate` and `CompareEndDate`.  End dates are exclusive.
- `registerCellMenuItems(columnProperties, buildItems)` adds context menu items to the cells of
  matching columns.
- `registerCellRenderer(name, render)` adds a cell renderer, which puts an element of your own in
  a data grid's cells (see Controls in cells).
- `registerRowRenderer(name, render)` adds a row renderer, which gives a
  `<ren-format-function-content-module>` an element of your own for each row (see Lists of your
  own elements).
- `registerSearchLink(id, text, getUrl)` adds a search link to the cell menus.
- `registerFormatFunction(name, source)` and `registerHtmlTemplate(name, source)` add a format
  function or an HTML template, by name.
- `registerBaseUrl(name, getBaseUrl)` adds a link base URL that has to be worked out in code, rather
  than set in `ren.config`.
- `registerLogEntryMapper(mapLogEntry)` turns Ren's log entries into whatever your log endpoint
  wants.  Logging's off unless `loggingEnabled` is true in `ren.config`, and if it's on without a
  mapper Ren says so in the console and logs nothing.  I did it this way because everyone's log
  table looks different: Ren hands over `createdOn` (a `Date`), `logLevel`, `eventType`,
  `logGroup`, `topic`, `itemGuid`, `pageGuid`, `userGuid`, `sessionGuid`, `pageUrl`, `pageSeq`,
  `pageEventTypeSeq` and `data` (an object, or null), and the mapper returns the body that's
  POSTed to `renLogInsert`.

### Controls in cells

A format function returns text or HTML.  For a checkbox or button that does something, use a cell
renderer, which returns an element, so it can have its own event listeners:

```js
Ren.Extensions.registerCellRenderer("done-checkbox", ({ value, rowVals }) => {

    const checkbox = Ren.HtmlUtils.create("input")
        ._attr("type", "checkbox")
        ._set("checked", value === "Yes");

    checkbox.addEventListener("change", () => saveDone(rowVals.TaskId, checkbox.checked));

    return checkbox;
});
```

A column's `cellRenderer` setting names the renderer to use, in the report settings'
`dataGroupingSettings`, under `dataRows.columns` for the data rows, or a grouping's `columns` for
its group rows:

```json
"dataRows": { "columns": { "Done": { "cellRenderer": "done-checkbox" } } }
```

- `render` is given an object with the cell's `value` (null for a NULL), `formattedValue`,
  `rowVals` (the row's values by column heading), `rowIndex`, `columnIndex` and `isGroupRow`.
- Returning null shows the formatted value, as without a renderer.
- Cells are drawn again as the grid is scrolled, sorted or reformatted, and the renderer is called
  for a new element each time, so keep what the user has changed somewhere other than the element.
  The same goes for every rendered cell in a row whose values have been changed.
- Copying, exporting, sorting and fitting a column's width all use the column's value, not the
  element.

The grid can't tell when something else a renderer reads has changed, such as which track is playing.
To draw a column's cells again, in every grid on the page that has it, send its heading:

```js
Ren.Messages.Requests.redrawColumn.notify("BPM");
```

The column's format, calc and cell style functions are run again too.

The grid ignores mouse presses on buttons, links, labels and form controls in its cells, whether
they come from a cell renderer or a format function, so pressing one doesn't select the cell.
Pressing elsewhere in the cell still does.

Rows are 22 pixels high, which is a tight fit for a button.  `row-height="34"` on a `<ren-grid>` makes
all its rows taller, with their contents centred.  It can be from 22 to 200.  `heading-row-height` and
`totals-row-height` override it for the heading row and the totals row, and can be set without it.
All three can also be changed with "Row heights..." on the grid's Layout menu, where the heading and
totals rows are the same height as the others unless their section is enabled.

### Row and column headings

`show-row-and-column-headings` on a `<ren-grid>` shows strips of row numbers and column headings around
it, like a spreadsheet's.  It can also be changed with "Show row and column headings" on the grid's
Layout menu.  It's saved in the report settings as the grid's `showRowAndColumnHeadings`, under
`visualisationProperties`, which takes precedence over the attribute.  Older settings have it in
`gridState` instead, which is used until they're next saved.

### Gridlines and row colours

These can be set on a `<ren-grid>`, or from the grid's Layout menu, which saves them in the report
settings:
- `show-vertical-gridlines="false"` hides the lines between columns, and `show-horizontal-gridlines="false"`
  those between rows, each with the grid's outer edges in that direction.  `show-gridlines="false"` does
  both.  `gridline-colour` changes the lines' colour.
- `show-heading-gridline="true"` has a line under the column headings, and across the top of any expand
  buttons beside them, even with the others hidden, and `"false"` has none.  Simple column headings have
  one unless it's `"false"`.
- `alternate-row-backgrounds="#FFFFFF, #F4F4F4"` gives the rows two backgrounds in turn, either of
  which can be `none`.  Only the rows of the second-to-outermost grouping alternate (or the data
  rows, in a grid with no groupings), not those inside them.  In the report settings it's
  `"alternateRowBackgrounds": { "first": "#FFFFFF", "second": "#F4F4F4" }`.
- `clicked-row-background` highlights the last row to be clicked, until more than one cell is
  selected.  It shows instead of the hovered row's highlight.
- `hovered-row-background` changes the colour of the hovered row's highlight, and
  `highlight-hovered-row="false"` turns it off.

Anything else that colours a cell, such as the selection or a style function, shows over the row
backgrounds, and the hovered row's highlight shows over the alternate ones.

### Simple search box and filters

```html
<ren-grid src="/tracks" simple-search-columns="Title, Artist, Album" simple-filter-columns="Genre" />
```

- `simple-search-columns` puts a search box above the grid, which filters it to the rows with the text
  typed anywhere in any of those columns, whatever its case.  `simple-search-placeholder` sets the
  box's placeholder, which otherwise names the columns.
- `simple-filter-columns` puts a button for each column to the right, which opens a list of the
  column's values in alphabetical order.  Those ticked are the ones shown, or all of them when none
  are.  Right-clicking a value ticks it alone.  A button shows its column's heading in grey while it isn't filtering, and otherwise the values
  chosen.

The filters are at the right of the grid, after any search box.  `simple-filter-alignment="left"` puts
them at the left, before it, as does "Simple filter alignment" on the Layout menu and the buttons' own.

To change the text on a filter's button, give an array as JSON, in which `label` is used in place of
the column's heading, and `placeholder` is shown while it isn't filtering:

```html
<ren-grid src="/users" simple-filter-columns='[
    "Role",
    { "column": "IsActive", "label": "Active", "placeholder": "Filter by active" }
]' />
```

They can be changed with "Simple filter text..." on the button's right-click menu too.  "Hide simple
filter" there takes the filter away, and "Hide simple search box" on the search box's menu does the
same for that.  "Placeholder text..." there sets its placeholder.

They can also be changed with "Simple search box..." and "Simple filters...", under "Show features" on
the grid's Layout menu, which are saved in the report settings as `simpleSearchColumns` and `simpleFilterColumns`, arrays of
columns, `simpleSearchPlaceholder` and `simpleFilterAlignment`.  They filter the grid as its other filters do, so charts
sharing its settings group are filtered too.  What is typed in the search box isn't saved.

### Fonts

`heading-font-style` and `cell-font-style` on a `<ren-grid>` set the fonts of its column headings and
its cells, as CSS:

```html
<ren-grid src="/tracks" heading-font-style="font-weight: normal; font-size: 14px"
          cell-font-style="font-family: Georgia, serif" />
```

Only the `font` properties and `color` are used.  They can also be changed with "Column heading font..." and "Cell
font..." on the grid's Layout menu, whose windows show each option on the grid as it's hovered, and are
saved in the report settings as `headingFontStyle` and `cellFontStyle`.  Rows are made tall enough for
the font's size unless their height is set.  The Light and Semi-bold weights are only offered for fonts
that have them, such as Segoe UI, as others show them as normal and bold.

They take precedence over the theme's fonts.  Fonts given to particular rows and cells take precedence
over them: the family of data rows inside more than one level of groups, the totals row's bold, and
those set by style functions or for a single column's heading.  So do the text colours of the rows
inside groups, which suit their backgrounds, and of the heading that simple column headings are sorted by.

### The grid settings window

The cog beside a grid's Columns link opens a window with the settings on its Layout menu.  Reset puts
them back as they were when the window was opened.  The cog is hidden with the other quick links by
`quick-links="false"`.

### Selecting cells

Clicking a cell selects it.  With `select-clicked-cell="false"` on a `<ren-grid>`, or "Select clicked
cell" turned off on the grid's Layout menu, it only clears the selection.  Dragging still selects
cells, as do Ctrl- and Shift-clicking, and right-clicking a cell, which its menu needs.

### Simple column headings

`simple-column-headings="true"` on a `<ren-grid>` makes its column headings plain text over a line,
without down arrow buttons.  Clicking one sorts by its column: ascending, then descending when clicked
again.  The heading of the column the grid is sorted by is bold and blue, with a ▴ or ▾ after it.
Right-clicking a heading shows the menu its down arrow button would have.

Holding the mouse button down on a heading for half a second selects its column, and dragging from
it selects each column dragged over.  Ctrl- and Shift-clicking headings select columns too.

The `--ren-data-grid-heading-row-*` properties (see Theming grids) still apply, but default to a
`normal` font weight, `#5B6378` text, the grid's own background and a `#E3E6EE` line.

The setting can also be changed with "Simple column headings" on the grid's Layout menu, and takes
precedence over `show-column-header-down-arrows`.

### Aligning cells and headings

"Cell alignment..." on a cell's menu aligns a column's cells to the left, centre or right, and adds
padding on the side they're aligned to.  It applies to the clicked cell's level: the data rows, or
the groups of one grouping.  "Heading settings..." on a column heading's menu does the same for the
heading, and can also make it bold or not and set its text and background colours.  "Column cell
alignment..." there, and on its down arrow button's menu, aligns the cells of every level at once: the
data rows and each grouping.  With several columns selected, they all apply to them all.

They're saved in the report settings, where they can also be set by hand:
- `cellAlignment` (`"left"`, `"centre"` or `"right"`) and `cellPadding` (pixels, up to 100), on a
  column in the `columns` of `dataRows`, or of a grouping, in `dataGroupingSettings`.
- `headingAlignment`, `headingPadding`, `headingBold` (`true` or `false`), `headingColour` and
  `headingBackground` (both hex), on a column in the `columns` of `gridState`.

Padding is in addition to what the cells and headings already have, isn't used when centred, and
doesn't change the column's width.

### Lists of your own elements

`<ren-format-function-content-module>` shows each row of its data with a format function, whose HTML
goes into the page as it is, scripts included.  So a format function has to escape any value that
came from a user or a file, with `Ren.HtmlUtils.escapeHtml(value)` between tags and
`Ren.HtmlUtils.escapeAttribute(value)` inside an attribute.

A row renderer avoids that.  It returns an element, so text can be added as text, and it can have its
own event listeners:

```js
Ren.Extensions.registerRowRenderer("track", ({ rowVals }) => {

    const button = Ren.HtmlUtils.create("button")
        ._textContent(rowVals.Title); // Shown as it is, whatever it contains.

    button.addEventListener("click", () => play(rowVals.TrackId));

    return button;
});
```

```html
<ren-format-function-content-module src="/tracks" row-renderer="track" />
```

`render` is given an object with the `rowVals` (the row's values by column heading) and `rowIndex`, and
can return null to leave a row out.  Only text added with `_textContent` (or `textContent`)
is safe: a value given to `_html`, `_append` or `innerHTML` can be read as HTML, so needs escaping
just as in a format function.

### Page globals

A host layout can define these functions on `window`.  Without them, URLs are used as they are.
- `reportUrl(url, inheritParameters)` builds a report's URL.  If it's there, Ren takes the page as
  being served by a host layout, which provides the report contexts.
- `imageUrl(path)` builds an image's URL.
- `websiteUrl(url)` builds a URL on the host's website.
- `hasDevelopmentUrls()` says whether the URLs point at a development server.
