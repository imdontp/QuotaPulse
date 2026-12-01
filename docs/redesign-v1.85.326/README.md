# Windows Review326

Review326 packages source d86c81b2544347338a9e7cfd3736bec0548eb608, tagged redesign-native-review-v1.85.326. It adds [Live card trends from accepted reader refreshes](../redesign-v1.85.324/README.md) and [Overview quota confirmation ages with rail alignment](../redesign-v1.85.325/README.md).

## Run on Windows

Extract tmp/releases/QuotaPulse-v1.85.325-review326.zip on Windows x64 with Node 22.13.1 on PATH. From the extracted folder, run ./scripts/start-review.ps1 and open Dashboard from the system tray. Run ./scripts/stop-review.ps1 to stop the instance. To collect actual local harness usage, stop the review instance and start it with ./scripts/start-review.ps1 -EnableReaders. The review profile lives under review-data.

SHA-256 51893da186785ac3237fd7b55bc4b1ae7a02a1a35963058785c04a9aaeb234ee. This unsigned review bundle includes the versioned PowerShell installer documented in README-REVIEW.txt.

## Verification

- All 3,165 entries passed archive SHA-256 comparison. The extracted web, daemon, tray and preload matched their ZIP entries. The 3,075 runtime files outside the web distribution and release metadata also matched Review323 by SHA-256. [Archive receipt](archive.json) · [Asset receipt](assets.json)
- The final web source passed 384 tests. Six packaged reader checks with a synthetic Codex log passed, including default reader isolation and incremental opt-in collection. Native Electron hide, minimize and restore passed from the extracted bundle. [Reader checks](readers.json) · [Native window checks](native.json)
- From the extracted dashboard assets and synthetic API, 13 Live chart cases and four localized Overview configurations passed. The quota checks also cover keyboard selection and four viewport widths. [Live checks](live-checks.json) · [Quota checks](quota-checks.json)
- All eight English dark captures repeated byte-identically at the reference viewports, with reduced motion and synthetic data. Compared with Review323, the full-frame mean absolute RGB difference fell from 14.650 to 14.461 on Overview and from 16.456 to 16.395 on Live. Alerts had a 252-pixel raster difference confined to its Severity select label. The comparison gallery loaded all 16 reference and capture images and supported keyboard overlay controls in all eight panels. [Comparison gallery](comparison.html) · [All eight measurements](verification.json)
- The unused staging tree matched the ZIP in full and was cleared after confirming there were no active staging processes. [Staging receipt](staging-cleanup.json)
- Review323 to Review326 installation, upgrade, rollback and recovery passed using both delivered ZIPs and an isolated schema 7 profile. All four stages preserved the same data and settings snapshot. Verified staging and rollback cleanup reclaimed 1.36 GB. [Rollback results](rollback.json) · [Evidence](rollback-evidence.tar.gz) · [Rollback cleanup](rollback-cleanup.json)

Production performance with real data, real-account validation and final visual acceptance remain open.
