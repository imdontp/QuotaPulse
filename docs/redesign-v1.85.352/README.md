# Windows Review352

Source commit `81d0771030aa931e9a99e5d0aeb091aa60097b04` builds `v1.85.352-review352`. The dedicated tag is `redesign-native-review-v1.85.352`. This review includes the [History cost column](../redesign-v1.85.349/README.md), [Live feed layout](../redesign-v1.85.350/README.md) and [sortable Models comparison](../redesign-v1.85.351/README.md).

Extract `tmp/releases/QuotaPulse-v1.85.352-review352.zip` on Windows x64 with Node 22.13.1 on PATH. From the extracted folder, run `./scripts/start-review.ps1` and open Dashboard from the tray. Run `./scripts/stop-review.ps1` to stop. To collect local harness usage, start again with `./scripts/start-review.ps1 -EnableReaders`. Readers are off by default and use a separate `review-data` directory. The PowerShell installer and rollback commands are included in `README-REVIEW.txt`.

SHA-256 `59678af8847c96997f66a31411ae93599cb5fa72c46b09bc10fd5aec1e07f37a`. [Archive verification](archive.json) · [Source and build](release-source.md)

## Verification

- All 3,168 archive entries matched staging and extraction by SHA-256. The compiled web, daemon, tray and preload matched the local build. 2,979 runtime files matched Review346. [Asset verification](assets.json)
- All 752 repository tests passed, including 164 daemon, 390 web and 198 tray tests.
- All eight English dark fixture captures from the extracted ZIP repeated byte for byte at the original viewports. Four screens also matched Review346 byte for byte. The latest History captures moved from 15.9605 to 15.2297 in unmasked whole-image mean absolute RGB delta on a 0–255 scale. Alerts differs in 252 pixels inside the Severity filter label across versions. [Eight-screen comparison](comparison.html) · [Measurements](verification.json)
- Replay from the packaged daemon and web passed all forty unmasked pairs across Thai and English in dark and light themes, including Settings and selected History. Twenty-four pairs were byte-identical. [Dashboard replay](dashboard-replay.json)
- The extracted build showed the correct currency and cost basis for ten History cells, including reported, calculated, estimated, priced zero, and unpriced values in USD and THB. [History checks](history-prices.json)
- Eighteen same-document route visits kept at most one active SSE connection. The server returned to its original listener count after the browser closed. [Navigation](navigation.json)
- Review346 installation, Review352 upgrade, Review346 rollback and Review352 recovery passed against the actual archives. The isolated schema 7 profile preserved the usage, pricing and settings snapshots across all four stages. [Rollback result](rollback.json) · [Rollback evidence](rollback-evidence.tar.gz)
- Six portable reader opt-in checks passed using an isolated synthetic Codex log. The extracted Electron build passed eleven native Activity lifecycle stages. [Reader checks](readers.json) · [Native lifecycle](native.json)
- Cleanup reclaimed 1.82 GB from byte-verified copies of the staging, extraction and rollback runtimes. The review archives and synthetic profiles were preserved. [Staging and rollback cleanup](runtime-cleanup-archive-copies.json) · [Extraction cleanup](runtime-cleanup-extraction.json)

Visual acceptance, production performance across realistic profiles and month-to-date coverage for the Cost projection remain open. The review bundle is unsigned. Reader scenarios use isolated fixture sources.
