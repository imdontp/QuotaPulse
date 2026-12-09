# History timeline interval

The Usage Timeline now offers Auto, Daily and Weekly. Daily and weekly groups start at the same resolved timeline origin as Auto. The daemon reads the full filtered range and preserves totals, effort, record scope and the existing default for older clients. When the requested grouping would exceed 120 points, the endpoint returns wider intervals and the chart displays the actual width. Paused snapshots freeze the interval control.

## Verification

- Web and daemon production builds passed. The History summary and usage-events suites passed all 16 tests. They cover conservation of totals, anchored bins, widened buckets, and invalid or duplicate interval parameters.
- `node --import tsx scripts/check-history-timeline.mts` passed all eight compiled-browser cases with EN/TH, dark/light and widths of 390 and 1672 px. The checks cover native keyboard selection, focus retention, pause/resume, empty data and matching input/output totals.
- The canonical 1672×941 fixture passed four fresh EN/TH dark/light runs with byte-identical pairs. Holding the weekly response retained focus; weekly and daily conserved the same 59 records, input/output sums and selected record. The production index SHA-256 was `bb903777b317c7a9b33d7f87f3b0352774f97565ae4ee534f81c14b14d5206cb`.
- In the same fixture and English dark viewport, unmasked mean absolute RGB difference to the original History reference was 15.22973 for Review362 and 15.23070 for this build, on a 0–255 scale. The interval restores an interaction visible in the reference.
- The separate [Review362 scripted repeat](redesign-v1.85.362/dashboard-replay.json) with default Chromium rendering still exceeded its threshold for the selected Thai-light capture. The complete dashboard replay remains open.

## Tokens and Calls

The chart controls now offer Tokens and Calls next to the interval selector. Calls use the daemon's existing per-bucket call count, including explicitly recorded counts on aggregate rows. Metric changes read the accepted snapshot and update the plot, axis, legend and tooltip without a new API request. Both selectors stay fixed when History is paused.

- The updated compiled History browser check passed eight cases. It verifies keyboard selection and focus, switchback to both token series, seven recorded calls from a single row, and eight calls after weekly grouping. The fixture also covers empty, single-bucket and narrow layouts.
- The canonical English dark build captured all eight pages twice using Chromium 158.0.8127.107 and fixture data. All eight pairs were byte-identical. The production index SHA-256 was `a2060a2107eaada8647375bf0240d5b0c7ad65bf80a0b69638d5eaad069927a7`. The History PNG SHA-256 was `d309edbda82919b52c8f05a2a513ccd68aab5138fc04b9a62e667372e7ba587b`.
- Against the Review362 canonical images, six pages were pixel-identical. History changed in its header/plot area. Cost differed in 154 pixels within a 25×11 region, with unmasked RGB mean difference to the concept changing from 16.02396 to 16.02447. The cause of the Cost difference is unverified.
- The unmasked whole-image RGB mean difference to the History concept was 15.23133 on a 0–255 scale. The control area at x1145–1359, y145–189 scored 9.95883 after fitting both selectors to the reference geometry, versus 14.65564 in the first two-selector build. Concept acceptance and the complete localized replay remain open.

## Record pagination

The History footer adds numbered navigation and selectable 20, 50, and 100 record pages. The initial size is 50. Page numbers derive from the filtered record count, and choosing a size starts at page one. The chart keeps its full filtered totals as the table pages through results.

Four compiled browser cases covered English and Thai in both themes. A 59-record fixture yielded 19 rows on page three at size 20, returned all 59 rows after selecting 100, and preserved the full-range token total. Keyboard focus stayed with the control and the page fit at 390 px. An empty response received after moving to page three disabled both navigation arrows. All four 1672×941 capture pairs were byte-identical. The web index SHA-256 was `7c24f7b3fb61fbc293438aad02dcb2bcaba3c5a83f7bd9e51e48f5bb28465001`.

The uncropped mean RGB difference to the English dark concept fell from 15.23191 in Review366 to 15.20785 on a 0–255 scale. In the footer rectangle at x245–1363 and y891–935, it fell from 8.22985 to 7.50654. The new English dark PNG SHA-256 was `580ebb85dd783b99853be2922d6b6c497fcfb96f80d6d7c7c791ec8d66cf1abe`.

The extended end-to-end suite passed the 144 locale, theme, viewport, and route checks. It also checked numeric navigation, visible model provider branding, the exact provider filter key and the History drill-down.

The final build passed the focused strict History replay in both languages and themes with the rail open and at rest. Six of eight pairs were byte-identical. Both English dark pairs differed by 25 pixels with a one-level maximum RGB channel difference. The original threshold and full unmasked images were used.
## Record detail actions compared with Review368

The detail rail now presents safe metadata copy and related session
navigation as full-width rows with separate icons and keyboard focus.
Its dark surface uses a blue tint. Copy uses
the existing metadata allowlist, and the related link retains the selected
record's session scope (OVR-018).

The original concept and both English dark captures used 1672×941. Both
application captures used the same synthetic fixture, Chromium 158.0.8127.107
and reduced motion. These are mean absolute RGB channel differences on
a 0–255 scale, using all pixels in each rectangle.

| Region | Rectangle (left, top, right, bottom) | Review368 | Candidate |
|---|---|---:|---:|
| Full page | 0, 0, 1672, 941 | 15.20843 | 15.21239 |
| Detail rail | 1370, 60, 1672, 940 | 15.76475 | 15.78818 |
| Action region | 1386, 695, 1644, 924 | 18.92307 | 17.48117 |

Pixels to the left of the rail matched Review368 exactly. The concept includes
prompt, response and raw source content, which the blueprint excludes from this
rail. The candidate PNG repeated byte for byte. Its SHA-256 is
`88ef89758ac56b76ccb421147b155a926840a99f02428ded0cc649703ef2ebbc`.
The compiled index SHA-256 is
`595402d98efe1660c1225ce6bf41a35039353f5d3e28cfc39fc3da71f8861992`.
The capture and three-way rail comparison are in
`tmp/fidelity235/history-rail-solid` in the redesign worktree.

The compiled clipboard and link checks passed in both languages and themes
at 390px and 1672px across four cases. Enter copied the expected record
and token count, the clipboard excluded private sentinel fields, Tab reached
the related link, and Enter opened the exact fixture session.

An earlier gradient candidate exceeded the dark selected-History repeat
pixel-count gate in multiple runs. Review368's full packaged replay reproduced
the same kind of failure. Comparison found 146 shared changed pixels between
the English dark candidate and Review368 failures, including the same
39 positions within the rail. The failure can occur with either build.
[Review368 packaged replay evidence](redesign-v1.85.368/dashboard-replay-failure.json)

The final solid-color candidate passed the original focused History suite
across both languages and themes. Six of eight pairs were byte-identical.
Each English dark pair changed 25 pixels with a maximum channel difference
of 1. The original threshold and unmasked full images were used.
[Final History replay](history-rail-replay.json)

## Isolating selected-record raster differences

On both Review368 and the later History build, three adjacent captures of
each selected dark History document were pixel-identical. Between fresh
browser processes, the sampled viewport, focus, font state, animation state,
scroll, bounding boxes and computed styles also matched. Raw images across
processes still varied by 51–147 pixels in the instrumented cases. Exact
renderer behavior remains unresolved. [Instrumented observations](history-raster-diagnostics.json)

The full replay of the latest History build finished all 40 comparisons.
In both English themes, the original page captures matched byte for byte.
The selected captures exceeded the pixel-count limit at 146 pixels in dark
and 84 pixels in light, with maximum channel differences of 2 and 3.
The first selected capture matched the original page in each failing pair.
The repeat diverged after keyboard selection and focus normalization.
Selecting another record and returning to the same record before capturing
still exceeded the threshold in English dark (88 pixels) and Thai dark
(81 pixels). Both differences had a maximum channel difference of 2.
The alternate sequence was confined to the diagnostic run.

The replay now saves `raster-failures.json` with every out-of-tolerance pair
after completing the matrix. It exits with a failure and omits the success
manifest. The full unmasked pixel and channel thresholds stay the same.
An isolated control introduced a known visual difference in two pairs
and confirmed both failures were recorded.
