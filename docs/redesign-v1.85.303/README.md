# Windows Review303

Source a85d4d4b744f10edc97dcf12780df7d15da94122 includes the [Windows dashboard restore fix](../redesign-v1.85.302/README.md). The source tag is redesign-native-review-v1.85.303.

Extract tmp/releases/QuotaPulse-v1.85.302-review303.zip on Windows x64 with Node 22.13.1 on PATH. From that directory run ./scripts/start-review.ps1 and open Dashboard from the tray. Start with ./scripts/start-review.ps1 -EnableReaders to read actual local logs and run ./scripts/stop-review.ps1 to stop the instance. The portable profile lives under review-data.

ZIP SHA-256 is ec476033132adf50c6822f5ad6e91ad6e3f85c26816d691115eb30339e34ec43. The [archive receipt](archive.json) covers all 3164 entries. The tray test suite passed all 198 checks, and the extracted ZIP passed [six reader checks with synthetic logs](readers.json). The [native verification](native.json) covers both tray reopen and direct restore after minimization, with the latest synthetic Activity bucket recovered and no background or replay paints.

All 87 web distribution files match the Review301 ZIP and the extracted Review303 [by SHA-256](web-assets.json). The [eight-page comparison](../redesign-v1.85.301/comparison.html) therefore applies to the same web assets. Visual acceptance, real-account validation and production performance with live data remain open.

The delivered Review301 and Review303 ZIPs passed upgrade, rollback and recovery in one isolated schema 7 profile. See the [four-stage results](../redesign-v1.85.304/result.json), [test evidence](../redesign-v1.85.304/evidence.tar.gz) and [temporary runtime cleanup](../redesign-v1.85.304/cleanup.json).
