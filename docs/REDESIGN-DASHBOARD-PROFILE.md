# Dashboard profile and stream lifetime

Run `node --import tsx scripts/check-dashboard-profile.mts` after building daemon and web on Windows. Set `QUOTAPULSE_REVIEW_ROOT` to measure the extracted daemon and renderer from a Windows review ZIP. The script creates an isolated on-disk fixture of 162,000 usage records across 1,800 sessions, 36 projects and four harness sources. It measures the eight dashboard routes and Settings, then navigates through them again in the same document.

The benchmark waits for each route's populated UI, records browser renderer counters and HTTP request timing, and verifies one active stream and server listener cleanup at close. It captures SVG element counts, including UI icons, as a DOM size observation. Native visibility and Activity rendering have separate [Review365 evidence](redesign-v1.85.365/native.json).

Review365 opened 26 EventSource instances across the 18 route visits. At sampled points only one was active. Route teardown removed the final refresh subscriber before the next lazy route mounted, so the controller disconnected and started again. Dashboard mode now owns the controller at the root, which retains the existing stream during that gap. The controller pauses polling and scheduled health probes while there are zero route subscribers and stops when the last dashboard owner and subscriber leave.

The new renderer held one EventSource across the same 18 visits, and the daemon's listener counts returned from one to zero after the page closed. All 392 web tests passed, including checks for pause, reattach, connection recovery and timer restart. [Route and query measurements](dashboard-profile.json)

All-time Cost was the slowest observed route in the baseline run. Its `/api/cost-analysis` response took approximately 2.8–6.5 s across first visit and revisit on this host. Screenshot replay was active during part of the measurements. Use the timings to locate expensive requests and design isolated follow-up measurements. The runs establish the stream-count change. Stable latency comparisons and repeatable native full-profile measurements remain open.

## Cost breakdown query

The model breakdown grouped by model, provider and the vendor derived from those same fields. Grouping by the exact model/provider pair lets SQLite compute the vendor once per result group. The full Cost result was exactly equal to Review365 across eight cases on the same read-only fixture, including both price bases, multiple intervals, source/provider filters, a null model, and legacy bucket cardinality. In the all-time daily case, the model-breakdown statement took 1,678 ms in Review365 and 310 ms in the updated daemon. The timing describes that SQL statement on this host. The 19 focused Cost and usage-event tests passed. [Full-result comparison and SQL timings](cost-model-query-profile.json)

## Cost interval changes

The Cost view keeps its last accepted chart, summary, and rankings visible during interval changes for the same date selection, source, and price basis. Its status identifies the displayed interval while loading and after a request failure. A successful request swaps the whole snapshot together. Changes to the date selection, source, or basis load their own snapshots.

The compiled browser suite passed all 20 date, interval, keyboard, and daylight-saving cases. In the held-request cases, the previous chart and summary stayed visible with focus on the interval selector. The English dark desktop case forced a failed weekly request, retained the hourly chart, and recovered after Retry. An all-time run on the read-only 162,000-record fixture kept the chart visible and the totals identical when moving from the capped daily to weekly interval. [Large-fixture result](cost-interval-transition.json)

## All-time Cost plot

The dashboard requests an observed plot range for All time. The daemon derives its start from the earliest matching record in the same transaction as the totals, including unpriced records and real epoch timestamps. The chart and daily average use the observed range, and the UI labels its start. Totals, rankings, and History drill-downs use the complete chosen scope. Explicit custom dates and older API requests retain their requested plot bounds.

The 162,000-record browser fixture produced one-day and seven-day intervals for Daily and Weekly. The held interval change retained the chart and keyboard focus, and the final totals matched exactly. The 32 bounded Cost browser cases included both price bases, both languages and themes, all-time and maximum custom dates, and the keyboard inspection endpoints. The canonical monthly Cost screenshot at 1672×941 matched the Review365 capture byte for byte using the same fixture. [Observed-range evidence](cost-observed-range.json)
## Alerts badge quota request

The sidebar reads `/api/overview?view=quota`. This view returns the current
time, existing quota readings and forecasts, and hidden subscription keys.
It skips usage totals, harness diagnostics and profile paths. The badge
still applies the same risk rules as Alerts. Older daemons, including
Review367, ignore the query parameter and return a compatible full response.

Across 18 Dashboard and Settings visits with 162,000 generated usage records,
full Overview reads fell from 40 to 14. The other 26 reads used the quota view,
and both runs held one EventSource with listener cleanup at close.

In a separate request benchmark, eight observations for each mode alternated
on the same read-only fixture. The current full Overview median was 557.7 ms
and 12,983 bytes. The quota view median was 1.7 ms and 72 bytes for the
fixture's empty quota array. Full response values matched Review367 exactly.
The quota response matched the projection of the full response. These
measurements cover the request on this host. Production and native timing
remain open. [Browser and paired-request measurements](quota-badge-profile.json)

With an actual recorded 83% quota in an isolated browser fixture, changing the
hidden subscription list removed and restored the badge through SSE. Both
the current daemon and the Review367 daemon passed. The API test covers
the response with populated quota, omissions and unauthenticated requests.

All eight English dark concept-size captures from the compiled candidate
repeated byte for byte. Five matched the latest corresponding captures
exactly, including the revised Live plot. Cross-build differences in the
other three captures were confined to the labels Severity, Daily and
All record kinds. The full captures are in
`tmp/fidelity235/quota-badge-candidate` in the redesign worktree.
