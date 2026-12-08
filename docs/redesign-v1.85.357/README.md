# Windows Review357

Source commit `8826fdacdae1c12f7fa2e72519ccfc32a20f659b` builds `v1.85.357-review357`. The dedicated release tag is `redesign-native-review-v1.85.357`. This review includes priced model attribution and recorded pricing coverage in Cost, plus the [compact Providers cards](../redesign-v1.85.355/README.md) and [comparison chart and owner inspector](../redesign-v1.85.356/README.md).

Extract `tmp/releases/QuotaPulse-v1.85.357-review357.zip` on Windows x64 with Node 22.13.1 on PATH. Run `./scripts/start-review.ps1` in PowerShell from the extracted folder and open Dashboard from the review tray icon. Use `./scripts/stop-review.ps1` to stop the instance. To collect local harness usage, start again with `./scripts/start-review.ps1 -EnableReaders`. Readers are disabled by default and use the separate `review-data` directory. The versioned installation and rollback commands are in `README-REVIEW.txt`.

SHA-256 `349f3ba67ee50ba888a1897310a495014dde81230b8fa813b3c99e69dbf2cce0`. [Archive receipt](archive.json) · [Source and build](release-source.md)

## Verification

- All 3,168 ZIP entries matched staging and extraction by SHA-256. The compiled daemon, web, tray, and preload matched their source builds. [Asset verification](assets.json)
- All 754 repository tests passed, including 165 daemon, 391 web and 198 tray tests.
- All eight English dark screenshots rendered from the extracted ZIP repeated byte for byte at the concept viewports. Four screenshots also matched Review352 byte for byte. Models changed by three pixels and History by 418 pixels. The unmasked RGB mean absolute difference against the concept decreased from 16.06536 to 15.95966 for Providers and from 16.02208 to 16.01591 for Cost on a 0–255 scale. [Compare all eight screens](comparison.html) · [Reference hashes and differences](verification.json)
- The packaged English replay passed all 20 pairs across both themes, including Settings and selected History. The full Thai runs stopped at selected History in dark mode after differences in 88 and 119 of 1,573,352 pixels, each above the 0.005% cutoff. Running History first in the full suite still produced an 88-pixel difference. The focused Thai History rerun passed all four pairs in both themes. Its selected dark view differed in four pixels. [Replay results](dashboard-replay.json)
- Six reader opt-in checks with an isolated synthetic Codex log and eleven native Electron Activity lifecycle stages passed. [Reader checks](readers.json) · [Native lifecycle](native.json)
- Review352 installation, Review357 upgrade, Review352 rollback, and Review357 recovery passed against the actual ZIPs. All four stages preserved the usage, pricing, and settings snapshot in one isolated schema 7 profile. [Rollback results](rollback.json) · [Rollback evidence](rollback-evidence.tar.gz)
- Eighteen same-document route visits kept one shared SSE subscription. Server listeners returned to their original count after the browser closed. [Navigation](navigation.json)
- The Live session query was measured on 50,000 synthetic usage records across 500 sessions. The extracted daemon returned the requested page using the session index for vendor attribution. The timings cover a warm in-memory local run. [Live query sample](live-query-performance.json)
- Cleanup reclaimed 1.36 GB from byte-verified staging and rollback runtime copies and preserved both review ZIPs and the test profiles. [Cleanup evidence](runtime-cleanup-archive-copies.json)

The review is unsigned. Concept acceptance and performance across realistic disk-backed profiles remain open. The Cost projection retains its fallback until there is enough reliable coverage for the estimate.
