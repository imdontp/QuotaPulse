# Windows Review301

Source 25b353319f920a5afc2085ae8bb5b9ec2259cb61 includes the [Models selection layout optimization](../redesign-v1.85.298/README.md), [Overview quota reset alignment](../redesign-v1.85.299/README.md) and [overlapping Activity requests](../redesign-v1.85.300/README.md). The source tag is redesign-native-review-v1.85.301.

Extract tmp/releases/QuotaPulse-v1.85.300-review301.zip on Windows x64 with Node 22.13.1 on PATH. Run ./scripts/start-review.ps1 in the extracted directory and open Dashboard from the tray. To read actual local harness logs, run ./scripts/start-review.ps1 -EnableReaders. Stop with ./scripts/stop-review.ps1. The portable profile is stored under review-data in the extracted folder.

ZIP SHA-256 is cfbe57671f9997a35bf800ff5aefe05490aa7b8dc93cd8f1eabd43a92a9315b1. The [archive receipt](archive.json) covers all 3164 entries. The web regression suite passed all 384 tests. See the [reader checks with synthetic logs](readers.json), [native window lifecycle checks](native.json) and [extracted web distribution verification](web-assets.json).

The [comparison gallery](comparison.html) pairs all eight concepts with English dark captures at their reference viewports. It uses an isolated fixture and reduced motion. The [measurements](verification.json) compare the same fixture against Review295. Visual acceptance, production performance with a real profile, real-account validation and Review301 cross-version rollback remain open.


Windows restore after minimize remains open. In both Review295 and Review301 the native window was focused, visible and restored, and the preload marker was cleared. Chromium still reported document.hidden and the Activity canvas could not resume in the test. The hide/show sequence before minimize passed. This ZIP is for review. See the [native results](native.json).
