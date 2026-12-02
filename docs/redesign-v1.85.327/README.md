# Projects period comparison

Each project card displays the change in recorded tokens beside its trend. The baseline is the immediately preceding interval of equal duration, using the same API source and harness filters and the exact project identity. The tooltip gives the comparison dates. Missing or zero denominators and all-time ranges display the unavailable state. The existing trends response carries the optional baseline with a single grouped query in the same read transaction. Existing frontend and backend versions can ignore or omit the new field.

The synthetic fixture shows QuotaPulse at +26.6%, Agent Platform at −75%, and other projects with a missing or zero baseline. The test checked each number against API data, changed the harness and period, and verified one trends request per selection. Layout checks passed for Thai and English in both themes at 390, 900, 1280 and 1672px. Both package builds passed, along with 160 daemon and 384 web tests. [Browser checks](comparison-checks.json)

[Concept](../redesign-v1.85.156/refs/projects.png) · [Review326](../redesign-v1.85.313/projects.png) · [Candidate with prior-period fixture records](projects.png)

Both builds used the same fixture and produced repeatable screenshots. The unmasked full-frame mean absolute RGB difference to the reference rose from 15.1814 to 15.3609, while the cards gained the requested comparison. The reference uses different data and different status labels, and the visual gap still needs work. [Measurements](measurements.json)

The SQLite trend-function median increased from 67.04 to 114.63 ms in seven alternating runs on an in-memory fixture with 100,000 events per period and 300 projects. The existing trend points matched exactly. This measures the aggregate function, with no claims about end-to-end load time. [Performance samples](performance.json)

The change is verified in the compiled web app and awaits inclusion in a new Windows review ZIP.