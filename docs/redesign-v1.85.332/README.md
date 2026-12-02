# Windows Review332

Windows Review332 packages source commit `3ad0a8d7424bbc10aa5a11140c888d62a9186df8` with tag `redesign-native-review-v1.85.332`. It adds [enabled reader health summaries](../redesign-v1.85.330/README.md) and [snapshot-time quota selection](../redesign-v1.85.331/README.md).

Extract `tmp/releases/QuotaPulse-v1.85.331-review332.zip` on Windows x64 with Node 22.13.1 on PATH. From the extracted folder, run `./scripts/start-review.ps1` and open Dashboard from the tray. Stop with `./scripts/stop-review.ps1`. To collect actual local harness usage, restart with `./scripts/start-review.ps1 -EnableReaders`. The bundle uses an isolated review-data profile and keeps readers off by default. The unsigned PowerShell installer instructions are in `README-REVIEW.txt`.

SHA-256 `4c9dae8a3154dfd56d0be43e93dd4e967c01397de6e16608850ebcce161f6b07`. [Archive verification](archive.json)

The [comparison gallery](comparison.html) shows all eight English dark dashboard screens captured from the extracted archive at reference size with isolated synthetic data. The [measurement record](verification.json) includes full-frame differences against the concept. Visual acceptance and validation against real accounts remain open.

## Verification

- All 3,166 entries were SHA-256 checked against staging. The extracted daemon, web, tray, preload and packaged compatibility assets match the archive. [Asset hashes](assets.json)
- The 744 source tests passed. Six reader opt-in checks passed from the ZIP extraction using an isolated fake home and synthetic Codex log. The native Activity visibility and lifecycle checks passed with the compiled Electron main and dashboard preload. [Source checks](../redesign-v1.85.331/README.md) · [Reader checks](readers.json) · [Native checks](native.json)
- All eight reference-size captures repeated byte-identically. The gallery check verified the image hashes and tested keyboard control of every overlay. The Providers full-frame difference against the concept moved from 16.158 to 16.256 out of 255 after adding the reader counts. [Capture measurements](verification.json)
- Install Review329, upgrade to Review332, rollback to Review329, and recovery to Review332 passed using the actual review ZIPs and one isolated synthetic schema 7 profile. Data snapshots matched at all four stages and native language, theme, currency and exchange rate persisted. [Rollback summary](rollback.json) · [Rollback evidence](rollback-evidence.tar.gz)
- Verified staging and rollback runtime cleanup reclaimed about 1.36 GB. [Staging receipt](staging-cleanup.json) · [Rollback cleanup](rollback-cleanup.json)
- The integrated `npm run test:stable` suite stopped in the English dark Live case. The plotted left edge was 283.074 px against the 278 px target with a 2 px tolerance. This check remains open for Review332.
