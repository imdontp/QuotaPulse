# QuotaPulse Windows Review371

Version 1.85.371, tag redesign-native-review-v1.85.371, runtime commit
7f006ddc6bb20fef848faf45340078fdeba9c0d0.

- [Windows review ZIP](../../../../releases/QuotaPulse-v1.85.371-review371.zip)
- SHA-256 c5f34435ccf5225e9f88e861a60439ee1c99df21636083e852b3945f08750de5
- 206,606,106 bytes, Windows x64, external Node ABI 127

Extract the ZIP into a dedicated folder. Run `./scripts/start-review.ps1`
from PowerShell and use `./scripts/stop-review.ps1` to stop it. To collect
real local usage, stop the review instance and launch it with
`./scripts/start-review.ps1 -EnableReaders`. The separate review profile
keeps its own usage database. The ZIP is unsigned.

## Changes

- Providers aligns quota cards to the same bottom edge within each desktop
  row and uses the reference violet for the OpenCode Go comparison column.
  [Providers evidence](../providers-card-row-review.md)
- History uses a darker detail rail and localized 24-hour timestamps.
  [History evidence](../history-detail-palette-review.md)
- Live adds pointer and keyboard inspection of recorded minute buckets.
  The readout distinguishes missing, zero and unknown values and shows the
  precision needed for partial intervals. [Live evidence](../live-token-flow-inspection-review.md)

## Evidence

A fresh build of the tagged source produced all 91 web files byte for
byte. All 3,168 ZIP entries matched their expected bytes after extraction.
Review370 supplied 3,075 byte-identical entries, including the compiled
daemon and tray. [Build verification](rebuild.json) · [Archive receipt](archive.json)

All eight English dark concept-size captures repeated byte for byte from
the extracted package. History and Providers contain the intended visual
changes. Live had 69 idle pixels differ by up to one channel level and
retains the same data-driven curves. The remaining five captures matched
Review370 byte for byte. [Comparison viewer](../../tmp/fidelity235/review371-verified/comparison.html) ·
[Per-page capture evidence](concept-captures.json)

Portable start, stop and restart passed with readers disabled in Windows
PowerShell 5.1 and PowerShell 7.7. The install, upgrade, rollback and
recovery preserved the test profile, including saved preferences and the
Cost ranking. Reader opt-in passed six checks with an isolated synthetic
home, including incremental ingestion and prompt exclusion. Native
Electron exercised the popup bridge, saved window size, Models, Alerts
and the Live interval readout.
[Portable checks](portable-smoke.json) · [Install and rollback](rollback.json) ·
[Reader check](reader-opt-in.json) · [Native UI check](native-window.json)

The two installed runtime copies were verified against both retained ZIPs
and removed, reclaiming 907,592,990 bytes. The isolated test database
retained its original checksum. [Cleanup receipt](cleanup.json)

The extracted package passed the localized full-raster replay in both
languages and themes. All 40 pairs matched byte for byte, including Settings
and the selected History state. The standard Chromium raster run met the
same tolerance in 39 of 40 pairs. Its selected English dark History capture
differed at 122 pixels, with a maximum RGB channel delta of two.
[Full-raster replay](dashboard-full-raster.json) ·
[Standard raster replay](dashboard-standard-raster.json)

Concept acceptance remains open.
