# Windows Review341

Review341 packages source commit `d6a317f4b96dd398c6a498d1e512452817050c3f`. The dedicated tag is `redesign-native-review-v1.85.341`. It includes [exact missing/empty Cost identities in History](../redesign-v1.85.339/README.md) and [the reason an API-value projection is unavailable](../redesign-v1.85.340/README.md).

Extract `tmp/releases/QuotaPulse-v1.85.341-review341.zip` on Windows x64 with Node 22.13.1 on PATH. Run `./scripts/start-review.ps1` in the extracted folder and open Dashboard from the tray. Stop with `./scripts/stop-review.ps1`. To collect actual local harness usage, stop and restart with `./scripts/start-review.ps1 -EnableReaders`. Readers are off by default. The unsigned PowerShell installer and rollback commands are in `README-REVIEW.txt`.

SHA-256 `8c9c7176d46d768a400324b0f0c3e8b93b9a08398d088f4696dcd3acc50cac9c`. [Archive verification](archive.json) · [Source and build](release-source.md)

[Eight-screen concept comparison](comparison.html) · [Capture measurements](verification.json)

## Verification

- All 3,167 archive entries match staging and the QA extraction by SHA-256. The compiled web, daemon, tray and preload files match the build outputs. 2,979 runtime entries match Review338. [Asset verification](assets.json)
- All eight reference-size English dark fixture captures repeated byte-identically. Compared with Review338, six screen captures are identical. Cost changed in the projection explanation and Models changed by one pixel. The mean absolute RGB channel difference for Cost against the source concept went from 16.049 to 16.022 on a 0–255 scale, including approved content and fixture-data differences. [Screens and hashes](verification.json)
- From the actual ZIP runtime, 16 price coverage cases and 12 exact identity cases passed keyboard navigation, totals and CSV checks in both languages and themes. Eighteen same-document visits verified that the single SSE subscription and server-side listeners cleaned up. [Price coverage](cost-history.json) · [Identity](history-identities.json) · [Navigation](navigation.json)
- The actual Review338 install, Review341 upgrade, Review338 rollback and Review341 recovery passed with the same isolated schema 7 profile. Stored usage, settings and native window state were retained. The extracted Review341 also passed six reader opt-in cases using a fake home and eleven native Activity lifecycle stages. [Rollback result](rollback.json) · [Rollback evidence](rollback-evidence.tar.gz) · [Reader checks](readers.json) · [Native lifecycle](native.json)
- The integrated Dashboard run used the compiled web build that matches the ZIP. All 40 Thai/English and dark/light pairs passed the unmasked raster tolerance, with 31 byte-identical pairs. [Dashboard replay](dashboard-replay.json)
- All 751 repository tests passed for the source commit before packaging. [Source test report](../redesign-v1.85.340/README.md)
- Cleanup reclaimed 1.82 GB of verified staging, extraction and rollback runtime copies. The review ZIPs, synthetic test profiles and release evidence were preserved. [Staging cleanup](staging-cleanup.json) · [Runtime cleanup](runtime-cleanup.json)

Visual acceptance against the original concepts, real-account validation and production performance across realistic profiles remain open. Monthly API-value projection also requires proof of complete and fresh month-to-date call-grain coverage.
