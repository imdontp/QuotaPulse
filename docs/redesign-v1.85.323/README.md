# Windows Review323

Review323 packages source 1247ddc1a0e657cfb0321906d03db8179f9e5136, tagged redesign-native-review-v1.85.323. It includes [desktop Cost table styling](../redesign-v1.85.322/README.md), [History range lookup](../redesign-v1.85.320/README.md), and [History summary query changes](../redesign-v1.85.321/README.md).

## Run on Windows

Extract tmp/releases/QuotaPulse-v1.85.322-review323.zip on Windows x64 with Node 22.13.1 on PATH. From the extracted folder, run ./scripts/start-review.ps1 and open Dashboard from the system tray. Run ./scripts/stop-review.ps1 to stop this instance. To collect actual local harness usage, stop the review instance and run ./scripts/start-review.ps1 -EnableReaders. The review database and settings live under review-data.

SHA-256 a10cccf5c690691118c27c5e4aa21eb6c3ff91f8124e8e2b4e72566f522f179a. This unsigned review bundle also includes a PowerShell installer. See README-REVIEW.txt inside the ZIP for its versioned installation commands.

## Verification

- All 3,165 ZIP entries match the build by SHA-256. The extracted web, daemon, tray and preload file sets and hashes match the archive. [Archive receipt](archive.json) · [Asset receipt](assets.json)
- The workspace regression suites passed 160 daemon, 384 web and 198 tray tests.
- Six packaged reader checks passed with a synthetic Codex log and an isolated profile. Native Electron hide, minimize and restore passed from the extracted runtime. [Readers](readers.json) · [Native window](native.json)
- All eight dashboard screenshots repeated byte-identically at the reference viewports with English dark mode, reduced motion and synthetic data. Cost's full-frame RGB difference fell from 16.459 to 16.348 against Review318 on the same fixture. [Comparison gallery](comparison.html) · [All eight measurements](verification.json)

- The interactive comparison gallery loaded all 16 verified images and its overlay slider responded to keyboard controls in all eight panels.
- Review318 to Review323 upgrade, rollback and recovery passed using both delivered ZIPs and an isolated schema 7 profile. All four stages retained the same durable data and settings snapshot. [Rollback results](rollback.json) · [Test evidence](rollback-evidence.tar.gz)

- Verified cleanup reclaimed about 1.36 GB from unused staging and isolated rollback runtime copies. [Staging](staging-cleanup.json) · [Rollback cleanup](rollback-cleanup.json)

Production performance with real data, real-account verification and final visual acceptance remain open.
