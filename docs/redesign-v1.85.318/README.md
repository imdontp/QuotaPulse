# Windows Review318

Source 61ed2d9e50e56e4e93c7773b73c5ab6fff5017a7 updates the History [filter toolbar](../redesign-v1.85.315/README.md), [record detail summary](../redesign-v1.85.316/README.md) and [record table](../redesign-v1.85.317/README.md). The source tag is redesign-native-review-v1.85.318.

Extract tmp/releases/QuotaPulse-v1.85.317-review318.zip on Windows x64 with Node 22.13.1 on PATH. Run ./scripts/start-review.ps1 from the extracted folder and open Dashboard from the system tray. To read actual local harness logs, start with ./scripts/start-review.ps1 -EnableReaders. Use ./scripts/stop-review.ps1 to stop the instance. The portable profile lives under review-data.

ZIP SHA-256 is d49f712db654567bea1b88138d7bf044d4b03fb22ca58ef4115597a245ba7193. The [archive receipt](archive.json) covers all 3165 entries. The web regression suite passed all 384 tests. See the [reader checks with synthetic logs](readers.json), [native window lifecycle check](native.json) and [extracted web file verification](web-assets.json).

The [comparison gallery](comparison.html) uses English dark fixture captures at each reference viewport with reduced motion. See the [measurements](verification.json) against Review313. Visual acceptance, production performance with real data and real-account validation remain open.

The delivered Review313 and Review318 ZIPs passed upgrade, rollback and recovery in one isolated schema 7 profile. See the [four-stage results](../redesign-v1.85.319/result.json), [test evidence](../redesign-v1.85.319/evidence.tar.gz) and [temporary runtime cleanup](../redesign-v1.85.319/cleanup.json).

History improved from 16.213 to 15.960 in whole-frame mean absolute RGB difference on the 0–255 scale. Each of the eight captures reproduced identically.
