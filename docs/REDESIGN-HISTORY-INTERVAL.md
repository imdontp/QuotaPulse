# History timeline interval

The Usage Timeline now offers Auto, Daily and Weekly. Daily and weekly groups start at the same resolved timeline origin as Auto. The daemon reads the full filtered range and preserves totals, effort, record scope and the existing default for older clients. When the requested grouping would exceed 120 points, the endpoint returns wider intervals and the chart displays the actual width. Paused snapshots freeze the interval control.

## Verification

- Web and daemon production builds passed. The History summary and usage-events suites passed all 16 tests. They cover conservation of totals, anchored bins, widened buckets, and invalid or duplicate interval parameters.
- `node --import tsx scripts/check-history-timeline.mts` passed all eight compiled-browser cases with EN/TH, dark/light and widths of 390 and 1672 px. The checks cover native keyboard selection, focus retention, pause/resume, empty data and matching input/output totals.
- The canonical 1672×941 fixture passed four fresh EN/TH dark/light runs with byte-identical pairs. Holding the weekly response retained focus; weekly and daily conserved the same 59 records, input/output sums and selected record. The production index SHA-256 was `bb903777b317c7a9b33d7f87f3b0352774f97565ae4ee534f81c14b14d5206cb`.
- In the same fixture and English dark viewport, unmasked mean absolute RGB difference to the original History reference was 15.22973 for Review362 and 15.23070 for this build, on a 0–255 scale. The interval restores an interaction visible in the reference.
- The separate [Review362 scripted repeat](redesign-v1.85.362/dashboard-replay.json) with default Chromium rendering still exceeded its threshold for the selected Thai-light capture. The complete dashboard replay and the History metric selector shown in the reference remain open.
