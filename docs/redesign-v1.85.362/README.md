# Windows Review362

Source commit `e39b46d7d88aea5c875cbd38da0376442b2b1371` builds `v1.85.362-review362`. The release tag is `redesign-native-review-v1.85.362`. This version includes the [faster Live session query](../redesign-v1.85.358/README.md), [Live source advisory cards](../redesign-v1.85.359/README.md), [Cognition model attribution](../redesign-v1.85.360/README.md), and the [Cost chart interval control](../redesign-v1.85.361/README.md).

Extract `tmp/releases/QuotaPulse-v1.85.362-review362.zip` on Windows x64 with Node 22.13.1 on PATH. Run `./scripts/start-review.ps1` in PowerShell from the extracted folder, then open Dashboard from the review tray icon. Run `./scripts/stop-review.ps1` to stop it. To collect local harness records, start again with `./scripts/start-review.ps1 -EnableReaders`. Readers are disabled by default. Review uses its own `review-data` profile. See `README-REVIEW.txt` in the ZIP for the versioned installer and rollback commands.

SHA-256 `ca5bbbdf02b308aefe060dde72a654b724423fe65746954d87e18a83564910a8`. [Archive receipt](archive.json) · [Source and build](release-source.md)

- All 3,168 ZIP entries matched staging and extraction by SHA-256. The compiled daemon, web, tray, and preload matched their source builds. [Asset verification](assets.json)
- All 755 repository tests passed with an isolated synthetic profile, including 166 daemon, 391 web, and 198 tray tests.
- All eight English dark concept captures from the extracted app repeated byte for byte. Live's unmasked mean absolute RGB difference fell from 16.47470 to 16.38411, and Cost moved from 16.01591 to 16.02396 on a 0–255 scale. [Compare all eight screens](comparison.html) · [Image measurements](verification.json)
- The extracted app passed 20 Cost browser cases across both languages, themes, chart intervals, custom date bounds, and daylight-saving transitions. Focus remained on the interval selector through a held request. [Cost controls](cost-controls.json)
- Eighteen same-document route visits kept one shared SSE subscription. Server listeners returned to baseline on browser close. [Navigation](navigation.json)
- Six reader opt-in cases and eleven native Electron Activity lifecycle stages passed from the extracted build. [Reader checks](readers.json) · [Native lifecycle](native.json)
- Review357 installation, Review362 upgrade, Review357 rollback, and Review362 recovery passed on a single isolated schema 7 profile. All four durable snapshots matched. The initial attempt caught a terminating process still listed immediately after stop. The retry polled the original PID and creation timestamp before inspecting each snapshot. The branch contains the follow-up shutdown fix. [Rollback results](rollback.json) · [Rollback evidence](rollback-evidence.tar.gz) · [Shutdown fix](../redesign-v1.85.363/README.md)
- Cleanup reclaimed 1.82 GB from byte-verified runtime copies, including the completed rollback fixtures and the Review357 extraction. Both review archives and their test profiles were preserved. [Review362 cleanup](runtime-cleanup-archive-copies.json) · [Review357 extraction cleanup](../redesign-v1.85.357/runtime-cleanup-extraction.json)

The review is unsigned. The complete localized dashboard replay, concept acceptance, full-profile performance, and reader coverage for the Cost projection remain open.
