# Cost reference repair v1.40

Continue the complete production-data dashboard fidelity goal. Direct inspection
of `refs/cost.png` showed that the provider donut starts beside the Cost header,
summary cards have colored icons/trends, and tokens form a connected line over
the monetary bars. The previous app positioned the donut below the header and
used disconnected token marks.

## Implementation

- Cost header, summary and coverage occupy the left four of six desktop columns;
  the provider distribution starts at the same top edge in the right two.
  Main padding is 12px. Native/API basis and scope controls remain functional.
- Summary cards gain relevant colored icon tiles. The known-total card has a
  sparkline from actual monetary buckets, converted into the selected currency.
  Unpriced scopes do not display a fabricated monetary sparkline. Unsupported
  projections remain Unknown with the existing explanation.
- The provider donut is 170px with a restrained dark glow and a 120px center.
  Provider legend and model-route cells use actual recorded-provider marks.
  Narrow desktop legends stack amounts to preserve readable identities.
- Priced tokens now form a straight SVG line, centered on each monetary bucket.
  Its y coordinate uses the independent token axis from zero to its maximum;
  monetary bars continue using the independent amount axis. Zero buckets remain
  zero. Complete native chart tables and coverage/pricing distinctions remain.
- The shared renderer gains optional area/grid/axis-edge/bucket-center controls.
  Existing callers retain their defaults. The full dashboard capture run is used
  to verify the shared behavior after the change.

The browser gate independently queries the Cost API and checks both axes, amount
bar heights, token timestamps/values, y coordinates and bucket centers. It also
checks native/API/unpriced scopes, complete tables and responsive overflow. The
initial scoped run passed all four functional sets before the summary sparkline
was added; final evidence is recorded from the subsequent complete run.

No daemon API, dependency, account reader, tray or pet behavior changes. The work
remains in `design/redesign-foundation` with the existing QuotaPulse origin.

## Remaining acceptance

Cost still needs closer plot proportions, table share/identity decoration,
additional supported summary trends and insight-card treatment. Typography and
other per-page gaps remain in [reference repair](REDESIGN-REFERENCE-REPAIR.md).
The complete 99–100% visual target, original-reference similarity measurement,
named reviewed baseline, manual screen-reader review and broader release gates
remain open. Repeat captures do not measure similarity to the source concept.

## Validation and review artifact

- Web TypeScript/Vite production build passed. The existing large-chunk warning
  remains; no dependencies were installed or native modules rebuilt.
- `node --import tsx scripts/check-stable-captures.mts` passed the complete eight
  pages in English/Thai and dark/light, including selected History: 36 repeated
  pairs, all byte-identical, without masks. Cost API/native/unpriced checks,
  independent axes, token bucket coordinates, complete data tables, keyboard
  access and responsive overflow checks passed using an in-memory database.
- [Reference viewer](redesign-v1.40/reference-review.html) contains all eight
  original concepts and production captures from this build. All eight source
  SHA256 values were checked against the user's current refs. Captures remain
  review candidates; the viewer does not calculate source similarity.
- The ZIP's production index hash matches the browser-tested build:
  `fbba9e7d098ea6d08972352c7911db3e00dc2a47f7b147a9689a7f85167a4a5b`.
- Review archive: `tmp/review-bundles/QuotaPulse-v1.40-Z447sT.zip`,
  199850813 bytes, 3132 files. Every entry was decompressed and SHA256-compared
  with the bundle source; no app profile is included.
  SHA256: `e279ea784192b13b68825867c2a426306e5518e946db4282b021216ecf7ceedc`.
- Extract to a dedicated review folder and run `./scripts/start-review.ps1`;
  stop with `./scripts/stop-review.ps1`. Requires Windows x64 and existing Node
  ABI 127 (built with Node 22.13.1). Readers are off, so a fresh profile has empty
  usage. This is an unsigned review bundle, not the production release.
- Version tag: `redesign-cost-reference-v1.40.0` on the isolated redesign branch.

Evidence: [browser verification](redesign-v1.40/verification.json),
[bundle build](redesign-v1.40/bundle-build.json),
[archive verification](redesign-v1.40/archive-verification.json).
## Cost trend compared with Review368

The dark trend plot now uses the reference's blue-tinted surface and axis
rails, with violet filled markers on the priced-token series. The recorded
amount bars, independently scaled token coordinates, time buckets and
pricing coverage still come from the existing Cost response (OVR-017 and
OVR-022). Light-theme styling retains its current palette.

The table compares the original concept and both 1672×941 English dark
captures, using the same isolated fixture, Chromium 158.0.8127.107 and
reduced motion. Each value is the mean absolute RGB channel difference on
a 0–255 scale, using all pixels inside the listed rectangle.

| Region | Rectangle (left, top, right, bottom) | Review368 | Candidate |
|---|---|---:|---:|
| Full page | 0, 0, 1672, 941 | 16.02447 | 15.89800 |
| Chart panel | 237, 341, 1037, 649 | 24.40424 | 23.59667 |
| Plot | 299, 411, 956, 600 | 34.22833 | 32.59465 |
| Upper plot | 299, 411, 956, 458 | 11.80991 | 11.71990 |

The chart uses the fixture's 17 daily buckets and selected API-value basis.
The concept uses different monetary and token values, so its shape and
scale differ. The full PNG and three-way chart comparison are in
`tmp/fidelity235/cost-plot-candidate` in the redesign worktree. The PNG
repeated byte for byte. Its SHA-256 is
`c334bfc22e697936cb645fe4e7b3c2fa909699a8670353b27e79a9df9550f42c`.
The compiled index SHA-256 is
`41a1b3ee42f0622aa3303f7a7ca61e1bc859488d7f4069a4824028473bd0602c`.

The compiled Cost browser suite passed both languages and themes, including
12 API-backed axis checks and keyboard bucket inspection. Both light-theme
capture pairs repeated byte for byte. Each dark pair changed 30 pixels with
a maximum RGB channel difference of 3. [Capture manifest](cost-plot-replay.json)
