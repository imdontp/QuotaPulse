# Windows Review329

Review329 packages source 5350b9528c3e4565a3690eab52d00e08d4832287, tagged redesign-native-review-v1.85.329. It adds [prior-period token comparison to Projects cards](../redesign-v1.85.327/README.md) and [the reference-aligned Projects ranking layout](../redesign-v1.85.328/README.md).

## Run on Windows

Extract tmp/releases/QuotaPulse-v1.85.328-review329.zip on Windows x64 with Node 22.13.1 on PATH. From the extracted folder, run ./scripts/start-review.ps1 and open Dashboard from the system tray. Run ./scripts/stop-review.ps1 to stop this instance. To collect actual local harness usage, stop this instance and relaunch with ./scripts/start-review.ps1 -EnableReaders. This uses the isolated review-data profile.

SHA-256 18a0d5bb2217ebc7199150e8e7f038e3b711387992d35c0cdb72727a04e8b4a7. This unsigned review bundle includes the versioned PowerShell installer documented in README-REVIEW.txt.

## Verification

- All 3,166 archive entries passed SHA-256 comparison. The extracted web, daemon, tray and preload file sets and hashes match the ZIP. The archive also matches the previously tested Projects query and web index by hash. [Archive](archive.json) · [Assets](assets.json)
- All 742 source regression tests passed across daemon, web and tray. Six reader opt-in cases and the native Electron window lifecycle passed from the extracted archive with isolated data and a synthetic Codex log. [Reader checks](readers.json) · [Native checks](native.json)
- The Projects comparison and ranking checks used the extracted daemon and web together. Four comparison configurations verified signed deltas, no baseline, retained filters and one grouped request per selection. The ranking passed 32 combinations across language, theme, currency and viewport, including keyboard selection and partial pricing. [Comparison checks](project-checks.json) · [Ranking checks](ranking-checks.json)
- All eight reference-size English dark fixture captures repeated byte-identically within Review329. The comparison gallery verified all sixteen images and keyboard overlays. The unmasked full-frame Projects difference rises from 15.181 to 15.264 against Review326 on the canonical fixture. The added comparison is usable and the ranking region improved from the preceding build. [Comparison gallery](comparison.html) · [Measurements](verification.json)
- The unused staging tree matched every ZIP entry and was removed after checking active processes. [Staging cleanup](staging-cleanup.json)
- Review326 installation, upgrade to Review329, rollback, and recovery passed with the two delivered ZIPs and one isolated schema 7 profile. All four data/settings snapshots matched. Verified staging and rollback cleanup reclaimed 1.36 GB. [Rollback results](rollback.json) · [Evidence](rollback-evidence.tar.gz) · [Rollback cleanup](rollback-cleanup.json)

Visual acceptance, real-account validation and production performance with real data remain open.
