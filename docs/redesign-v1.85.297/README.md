# Review295 dashboard cold-load measurements

These 24 samples use the web assets extracted from the delivered Review295 ZIP. Their entry-point SHA-256 matches the release capture receipt. The harness serves those assets through the matching repository daemon code with an in-memory synthetic reference fixture. It runs Chrome 157.0.8103.79 headlessly on Windows x64 with Node 22.13.1, dark English UI and reduced motion. Each route starts in a fresh browser context at its reference viewport. Playwright request interception disables the HTTP cache and blocks external requests.

| Route | First contentful paint (ms) | Data element visible (ms) | Renderer task time (ms) | API requests |
| --- | ---: | ---: | ---: | ---: |
| Overview | 1540 | 5075 | 2754 | 22 |
| Live | 1128 | 3971 | 1515 | 9 |
| Projects | 680 | 2229 | 1418 | 7 |
| Models | 1052 | 6008 | 5062 | 7 |
| History | 1292 | 4090 | 1732 | 8 |
| Alerts | 888 | 3766 | 1413 | 11 |
| Providers | 1008 | 2681 | 1044 | 5 |
| Cost | 1088 | 2396 | 1333 | 5 |

Timing values are medians of three samples. Data-element time runs from navigation through Playwright observing the visible route-specific element named in the harness. Renderer task time is the Chromium CDP TaskDuration observed after a 200 ms interval without pending non-stream API requests. Request totals exclude event streams and count browser requests, including repeated requests. The two observed event-stream requests per load require lifecycle tracing to determine whether they overlap or one replaces the other.

Models had the highest median renderer task and data-element times, with individual data-element times of 5733, 14184 and 6008 ms. This sample identifies a profiling priority. Hidden-window work, animation paints, chart commits, long-session navigation and large histories need separate measurements.

To reproduce from the repository worktree, copy measure-review295.mts to tmp/measure-review295.mts. Set QP_FIDELITY_WEB_ROOT to packages/web/dist inside an extracted Review295 ZIP and run node --import tsx tmp/measure-review295.mts. The harness uses the original reference manifest in Downloads and writes performance.json under tmp/fidelity235/before by default. Set QP_FIDELITY_PHASE to select a different output directory.

[Raw samples](performance.json) and [measurement harness](measure-review295.mts).
