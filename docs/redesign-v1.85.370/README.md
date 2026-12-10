# QuotaPulse Windows Review370

Version 1.85.370, tag redesign-native-review-v1.85.370, runtime commit
0477d80fd52eff66648da0b3c45c9e71a308ede4.

- [Windows review ZIP](../../../../releases/QuotaPulse-v1.85.370-review370.zip)
- SHA-256 37e3758467e153c67d29c5ad75407f52a267770594b7d03abd77935e9fe4c5a7
- 206,605,016 bytes, Windows x64, external Node ABI 127

Extract the ZIP into a dedicated folder. Run `./scripts/start-review.ps1` in
PowerShell and use `./scripts/stop-review.ps1` to stop the review instance.
To collect real local usage, stop that instance and run
`./scripts/start-review.ps1 -EnableReaders`. Review data remains in the
dedicated profile. The ZIP is unsigned.

## Changes and evidence

- Projects uses a darker plot surface and the reference blue-to-violet palette
  on the recorded token trend. [Projects comparison](../projects-selected-trend-review.md)
- Alerts shows recorded usage against the existing 50%, 80% and 95% thresholds.
  The desktop legend and date labels align with the plot.
  [Alerts comparison](../alerts-quota-chart-review.md)
- Cost ranks sessions before calculating their display facts. The compiled
  outputs matched Review369 in 16 scope and basis cases, and all four
  localized Cost screenshots matched Review369 byte for byte.
  [Cost verification](../cost-ranked-session-verification.json)
- All 3,168 ZIP entries matched their expected bytes after extraction.
  Review369 supplied 3,073 byte-identical entries. The runtime carries the
  reviewed web build and two changed compiled daemon files. [Archive receipt](archive.json)
- Portable start, stop and restart passed in PowerShell 7 and Windows
  PowerShell 5.1. The isolated install, upgrade, rollback and recovery
  preserved the fixture profile, saved Cost results and authenticated quota
  access. [Portable smoke](portable-smoke.json) · [Installation and rollback](rollback.json)
- The native renderer opened the test dashboard from the popup bridge,
  persisted the window size, operated the Models metric selector by
  keyboard and opened the Alerts table with the two seeded readings.
  [Native window checks](native-window.json)
- Reader opt-in passed six synthetic-home checks, including incremental
  Codex ingestion and exclusion of the prompt sentinel. The test covered
  portable opt-in with account probes disabled. [Reader verification](reader-opt-in.json)
- The eight English dark concept-size captures repeated byte for byte with
  the same fixture. Six captured pages matched Review369 exactly. Projects and
  Alerts showed the measured changes. The capture command explicitly checked
  the extracted web index SHA-256 before starting Chromium.
  [Comparison viewer](../../tmp/fidelity235/review370-verified/comparison.html) ·
  [Per-page capture evidence](concept-captures.json)
- Focused Overview replay passed all four English/Thai and dark/light pairs
  within the unmasked tolerance and verified the shared quota chart.
  [Overview verification](overview-shared-chart.json)

The Review369 full replay with History opened first still passed 37 of 40
pairs. All three differences beyond tolerance occurred in selected History.
Changing route order alone did not clear the repeatability gate.
[Review369 order experiment](history-first-review369.json)

The dark History pixel differences recurred at the same positions in the
two Review369 runs. All 146 English dark pixels from the History-first run
also differed in the standard run. All 147 Thai dark pixels from the standard
run also differed in the History-first run.
[Pixel location evidence](history-pixel-locations.json)

After the install and rollback checks, the two installed runtime copies were
SHA-256-compared with their ZIPs and removed. This reclaimed 907,585,978 bytes.
Both ZIPs and the isolated test database were retained.
[Cleanup receipt](cleanup.json)

The full Review370 replay completed all 40 pairs from the extracted ZIP
in Chromium 159.0.8154.59. Thirty-nine passed and 32 were byte-identical.
The selected English light History capture differed in 84 pixels by up
to three channel levels. The unmasked limit is 78 changed pixels for
that frame. [Full replay results](dashboard-replay.json)

The repeat from the same ZIP with partial raster disabled passed all
40 pairs byte for byte. It used the same Chromium version, fixture,
unmasked tolerances and independent browser launches. This establishes
repeatability under the revised browser test setting.
[Full-raster evidence](dashboard-full-raster.json)

Concept acceptance remains open.
