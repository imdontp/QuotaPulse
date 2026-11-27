# Windows Review295

Source 6fcce69056b97d7944c24d13c29ba7468aa75973 adds desktop Cost project marks, share colors and table alignment, plus the Overview Pulse Core lighting update. The source tag is redesign-native-review-v1.85.295.

Extract tmp/releases/QuotaPulse-v1.85.294-review295.zip on Windows x64 with Node 22.13.1 on PATH. Run ./scripts/start-review.ps1 in the extracted directory and open Dashboard from the tray. To read actual local harness logs, run ./scripts/start-review.ps1 -EnableReaders. Stop with ./scripts/stop-review.ps1. The portable profile is stored in review-data under the extracted folder.

ZIP SHA-256 is fc865762b9515ddc63e40f40157331f28aad6c7d13045c26de45f2e0fe648042. The [archive receipt](archive.json) attests to byte verification of all 3164 entries. The web regression suite passed all 384 tests. See the [reader checks with isolated synthetic logs](readers.json) and [native window lifecycle checks](native.json).

The [interactive comparison](comparison.html) pairs the eight concepts with English dark captures at their respective reference viewports with reduced motion and an isolated fixture. The [measurements](verification.json) compare the same fixture against Review290. Visual acceptance, production performance and real-account validation remain open.

The delivered ZIPs passed upgrade from Review290, rollback to Review290 and recovery to Review295 in the same isolated schema 7 profile. See the [four-stage results](../redesign-v1.85.296/result.json), [test evidence](../redesign-v1.85.296/evidence.tar.gz) and [runtime cleanup](../redesign-v1.85.296/cleanup.json).
