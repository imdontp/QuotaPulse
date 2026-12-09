# Redesign implementation checkpoint — 0.8.0

Branch: `design/redesign-foundation`. Tag: `redesign-models-v0.8.0`.
This checkpoint adds the blueprint's production Models view after
[Providers 0.7](REDESIGN-PROVIDERS-V0.7.md).

Review captures: [English dark desktop](redesign-v0.8/models-en-dark-1440.png),
[Thai light mobile](redesign-v0.8/models-th-light-390.png), and
[browser verification](redesign-v0.8/verification.json). Captures use an
in-memory SQLite fixture, not the user's usage database.

## Exact model read and view

- The existing opt-in `GET /api/models?detailed=1` supplies scoped totals,
  exact `model + recorded provider` groups and vendor maker labels. The new
  authenticated `GET /api/model-detail` supplies a selected pair's sparse
  elapsed-time trend, categorical effort counts and largest observed context
  window from one SQLite read transaction. It uses the shared `[from,to)`
  predicate, prepared parameters and exact null/empty identity flags. The
  legacy `/api/models` response remains unchanged.
- `#models` uses the shared shell. Period, recorded-provider and maker filters
  query the same scope as the summary and table. The comparison search finds
  rows within that result; ranking uses tokens, calls or calculated API value.
  Selecting a row updates the detail rail. Its History link carries the exact
  period and model/provider where both identities are present.
- Sessions are counted distinctly at the displayed total and pair levels;
  row counts are never added to infer the total. Cache share uses recorded
  input components. Priced-call coverage replaces the concept's quality score,
  and calls replace speed. Calculated API value and reported native cost stay
  separate; missing prices are disclosed. The token donut uses recorded
  components, and the trend is based only on the selected pair.
- No catalog-sourced context capacity exists in this read, so that field is
  unavailable. The largest context window seen in a usage event is labelled
  separately with its origin and observation time. Effort is a categorical
  distribution, not a fabricated performance score. No benchmark, model
  description, schema migration or dependency was added.

## Validation

Daemon tests **86/86**, web tests **116/116**, both production builds,
`npm run test:history`, `npm run test:visual` (21 preview captures) and
`npm run test:ui` passed. API tests cover exact model/provider pairs, null and
empty identities, scope, authentication and the unchanged legacy response.
The browser fixture checks table/detail/trend, provider filter, scoped History
and English desktop/Thai mobile layouts. The web build retains its existing
main-bundle size warning.

## Remaining work

Cost, Alerts and Settings redesign slices remain, along with canonical Live
route migration, full concept geometry/SSIM review, hardening and RC gates.
`visualApproval` remains `pending`.
## Usage Trend compared with Review368

The selected model's Usage Trend panel has a Tokens/Calls selector in the
position used by the concept. It changes the existing plot, bucket
inspection and recorded-data table together. Ranking and model/provider
selection retain their existing route. The initial plot metric follows the
comparison route until the user chooses a chart metric. The selector uses
the accepted snapshot's counts and token values (OVR-015 and OVR-022).

The dark plot uses a blue surface, brighter blue trace and a stronger
fill under the same recorded points. The comparison uses the full original
and compiled screenshots at 1672×941. The application images share the
synthetic fixture, English dark theme, Chromium 158.0.8127.107 and reduced
motion. Values below are unmasked mean absolute RGB differences on a
0–255 scale.

| Region | Rectangle (left, top, right, bottom) | Review368 | Candidate |
|---|---|---:|---:|
| Full page | 0, 0, 1672, 941 | 13.95081 | 13.95016 |
| Trend panel | 1289, 529, 1672, 722 | 17.40386 | 17.38994 |
| Plot | 1330, 579, 1648, 678 | 23.69294 | 22.56125 |
| Trend heading | 1294, 535, 1648, 570 | 13.48171 | 14.65104 |

The heading has a larger pixel difference with the selector present.
The fixture's bucket times and shape come from recorded model data.
The candidate PNG repeated byte for byte and has SHA-256
`79c72297f58726a144435492341b57ac6f1ea728225647e157c9a0638a4eea04`.
The compiled index SHA-256 is
`4226b60d7bf268393a2295c04649d1f85e414e503d3c40005db5bd15b18fc211`.
The full capture and chart comparison are in
`tmp/fidelity235/models-trend-candidate` in the redesign worktree.

The compiled browser suite passed 12 model trend/data-table and keyboard
inspection cases across English and Thai and both themes. The new selector
showed the daemon's per-bucket call counts in the chart and table, kept
keyboard focus, and preserved the comparison route. Three of the four
repeat pairs were byte-identical. Thai dark differed in 27 pixels with a
maximum channel difference of 3. All 62 focused model tests passed.
[Models replay evidence](models-trend-replay.json)
