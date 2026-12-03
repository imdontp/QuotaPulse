# Windows Review346

Review346 packages source commit `930adf11cc366be36de57c83d93814d27a3af9a0`. The dedicated tag is `redesign-native-review-v1.85.346`. It includes [recorded call sparklines](../redesign-v1.85.342/README.md), [source advisories that open Diagnostics](../redesign-v1.85.343/README.md) and [session links from the Live feed to History](../redesign-v1.85.345/README.md).

Extract `tmp/releases/QuotaPulse-v1.85.346-review346.zip` on Windows x64 with Node 22.13.1 on PATH. Run `./scripts/start-review.ps1` from the extracted folder and open Dashboard from the tray. Stop with `./scripts/stop-review.ps1`. To collect local harness usage, stop and restart with `./scripts/start-review.ps1 -EnableReaders`. Readers are off by default. The unsigned PowerShell installer and rollback commands are documented in `README-REVIEW.txt`.

SHA-256 `c21e3eb9d674bf099d49377dd3a01798be9b3eaa7405456bb5f475fab18a8fbf`. [Archive verification](archive.json) · [Source and build](release-source.md)

[Eight-screen concept comparison](comparison.html) · [Capture measurements](verification.json)

## Verification

- All 3,168 archive entries match staging and the QA extraction by SHA-256. All compiled web, daemon, tray and preload files match the local build outputs. 2,979 runtime entries match Review341. [Asset verification](assets.json)
- All 752 repository tests passed (164 daemon, 390 web, 198 tray).
- All eight reference-size English dark fixture captures repeated byte-identically. Seven screens also match the earlier Review341 captures byte for byte. Live includes the three changes listed above. Its unmasked whole-image RGB mean absolute delta against the original concept moved from 16.399 to 16.506 on a 0–255 scale. [Screens and hashes](verification.json)
- From the extracted ZIP, twelve browser configurations verified Live session history links, Diagnostics focus through SSE refresh, and observed sparklines in Thai and English, in dark and light. Eighteen same-document visits used one shared SSE connection and server listeners returned to baseline after closing. [Session links](live-feed.json) · [Source advisories](live-advisory.json) · [Sparklines](live-sparkline.json) · [Navigation](navigation.json)
- The actual Review341 install, Review346 upgrade, Review341 rollback and Review346 recovery passed with the same isolated schema 7 profile. Native settings and stored usage were preserved. The extracted ZIP passed six reader opt-in cases and eleven native Activity lifecycle stages. [Rollback result](rollback.json) · [Rollback evidence](rollback-evidence.tar.gz) · [Reader checks](readers.json) · [Native lifecycle](native.json)
- Cleanup reclaimed 3.47 GB in verified staging, extraction and rollback runtime files and eight identical older staging ZIP copies. The delivered archives and synthetic profiles were preserved. [Staging cleanup](staging-cleanup.json) · [Runtime cleanup](runtime-cleanup.json) · [Duplicate archive cleanup](duplicate-archive-cleanup.json)

The full replay stopped at the Thai light History raster gate. The original pair changed 79 pixels at a maximum channel delta of 2. The threshold allows 78 changed pixels at that viewport. The changed pixels are on the lower edges of filter controls. [Replay failure](replay-failure.json) The targeted Thai light replay then passed all ten pairs byte for byte on the same compiled build and tolerance. Across the original three language/theme groups and that retry, all 40 pairs passed, with 31 byte-identical. [Dashboard replay](dashboard-replay.json)

Visual baseline approval, production performance across realistic profiles and coverage for the monthly API-value projection remain open. The blueprint specifies isolated fixtures for provider and release testing.
