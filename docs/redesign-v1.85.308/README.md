# Windows Review308

Source 485fe93bd2584fb42fa56f464873bcac084473a2 updates the Live [minute matrix](../redesign-v1.85.305/README.md), [token chart legend](../redesign-v1.85.306/README.md) and [source advisory cards](../redesign-v1.85.307/README.md). It includes the Windows restore fix verified in Review303. The source tag is redesign-native-review-v1.85.308.

Extract tmp/releases/QuotaPulse-v1.85.307-review308.zip on Windows x64 with Node 22.13.1 on PATH. From that folder run ./scripts/start-review.ps1 and open the Dashboard from the system tray. To read actual local harness logs, start with ./scripts/start-review.ps1 -EnableReaders. Use ./scripts/stop-review.ps1 to stop the instance. The portable profile lives under review-data.

ZIP SHA-256 is ef133eec55a6ab568ba3d13e961ef54011794db79782e60a4ee9058051fb7a44. The [archive receipt](archive.json) covers all 3164 entries. The web test suite passed all 384 checks. See the [reader checks with synthetic logs](readers.json), [native window lifecycle check](native.json) and [extracted web file verification](web-assets.json).

The [comparison gallery](comparison.html) pairs eight English dark reduced-motion fixture captures with their concepts at the reference viewports. The prior images and metrics come from the byte-identical Review301/Review303 web distribution. See the [measurements](verification.json). Visual acceptance, production performance with real data and real-account validation remain open.

The delivered Review303 and Review308 ZIPs passed upgrade, rollback and recovery in one isolated schema 7 profile. See the [four-stage results](../redesign-v1.85.309/result.json), [test evidence](../redesign-v1.85.309/evidence.tar.gz) and [temporary runtime cleanup](../redesign-v1.85.309/cleanup.json).
