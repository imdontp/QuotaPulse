# Live token-flow plot grid

The dark desktop Live plot now uses a fine dashed grid and a solid line
along the left axis and zero baseline. The fine grid has 37 intervals across
the plot, matching the approximately 21 px reference pitch at 1672 × 941.
It is decorative. Labelled time guides, series points, keyboard inspection
and minute totals continue to use the selected API window.

## Concept capture

The 1672 × 941 capture used English dark mode, DPR 1, Chromium 159.0.8154.59
and the canonical isolated fixture at a fixed Bangkok time. The production
web index SHA-256 is
`d7553987c07aedf371df57a74625ede5343e0229ada9846d48d5d846166347f9`.
Both PNG captures matched at
`b522448905f3c359a9c9133b30f4b6971cedf9d346db9ae16bc691e99aff6b03`.

All 5,275 pixels changed from the preceding checkpoint were inside
the plot crop (x=276–1065, y=620–726). The unmasked mean absolute RGB
channel delta from the concept rose from 28.414922 to 28.469786 on a 0–255
scale in this crop. The fixture has different recorded curves, including a
96.1M peak. A brighter area-fill trial amplified that peak and was discarded.

- [Concept, previous build and candidate](../tmp/fidelity235/live-concept-grid-pitch/chart-comparison.png)
- [Full Live capture](../tmp/fidelity235/live-concept-grid-pitch/live.png)
- [Region measurements and image hashes](../tmp/fidelity235/live-concept-grid-pitch/chart-metrics.json)

## Production browser replay

All four English/Thai light/dark capture pairs matched byte for byte.
Twelve fixture cases exercised the regular plot, zero and unknown component
values, and an empty window. The checks covered the reference spacing,
theme-specific visibility, real labelled time guides, keyboard and pointer
inspection, and live refresh behavior.
[Browser report](../tmp/live-concept-grid-pitch-stable/verification.json)
