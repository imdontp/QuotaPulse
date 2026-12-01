# Windows Review313

Source 0e91eb4b1baac37419a016bf8377d8a7e453f94b updates the shared [search plate](../redesign-v1.85.310/README.md), [navigation alignment and Live connection dot](../redesign-v1.85.311/README.md) and [Quick Stats spacing](../redesign-v1.85.312/README.md). The source tag is redesign-native-review-v1.85.313.

Extract tmp/releases/QuotaPulse-v1.85.312-review313.zip on Windows x64 with Node 22.13.1 on PATH. Run ./scripts/start-review.ps1 from the extracted folder and open the Dashboard from the system tray. To read actual local harness logs, start with ./scripts/start-review.ps1 -EnableReaders. Use ./scripts/stop-review.ps1 to stop the instance. The portable profile lives under review-data.

ZIP SHA-256 is 20cf5454c80aa81d38eb1a81af682d212c4e25e84032ab04302c53ad7234ea46. The [archive receipt](archive.json) covers all 3164 entries. See the [reader checks with synthetic logs](readers.json), [native window lifecycle check](native.json) and [extracted web file verification](web-assets.json).

The [comparison gallery](comparison.html) uses eight English dark reduced-motion fixture captures at their reference viewports. The baseline is Review308. See the [measurements](verification.json). Visual acceptance, production performance with real data and real-account validation remain open.

The delivered Review308 and Review313 ZIPs passed upgrade, rollback and recovery in one isolated schema 7 profile. See the [four-stage results](../redesign-v1.85.314/result.json), [test evidence](../redesign-v1.85.314/evidence.tar.gz) and [temporary runtime cleanup](../redesign-v1.85.314/cleanup.json).

The web regression suite passed all 384 tests. All eight full-viewport RGB mean differences decreased against the same references and fixture, with the largest decrease on Cost from 16.705 to 16.459 on the 0–255 scale. Each capture reproduced identically.
