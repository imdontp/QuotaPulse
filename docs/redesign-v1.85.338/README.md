# Windows Review338

Windows Review338 packages source commit `92bc183ca8cb81c37834f3f93c532a1add2bca2f` with tag `redesign-native-review-v1.85.338`. It includes [Cost provider identity and model table alignment](../redesign-v1.85.336/README.md) and [Cost-to-History links with exact price coverage](../redesign-v1.85.337/README.md).

Extract `tmp/releases/QuotaPulse-v1.85.337-review338.zip` on Windows x64 with Node 22.13.1 on PATH. Run `./scripts/start-review.ps1` from the extracted folder and open Dashboard from the tray. Stop with `./scripts/stop-review.ps1`. To collect actual local harness usage, restart with `./scripts/start-review.ps1 -EnableReaders`. The review uses an isolated profile with readers off by default. The unsigned PowerShell installer instructions are in `README-REVIEW.txt`.

SHA-256 `26a0952a110f23154cb44b986f6afb9b26c8d04d78c9491069ef1f658a9e1ebb`. [Archive verification](archive.json)

[Eight-screen concept comparison](comparison.html) · [Capture measurements](verification.json)

## Verification

- All 3,167 entries passed SHA-256 comparison with staging. The 90 extracted web files and 96 daemon files match their compiled source outputs. The other 2,979 runtime entries match Review335. [Asset verification](assets.json)
- All 745 repository tests passed. The integrated suite using the same build passed 40 capture pairs in Thai and English, dark and light. Thirty-one pairs were byte-identical, and nine passed the recorded unmasked raster tolerance. [Dashboard replay](dashboard-replay.json)
- All eight concept-size English dark fixture captures repeated byte-identically. The gallery check verified hashes and keyboard use of every overlay. The full-frame Cost mean RGB difference against the concept fell from 16.348 to 16.049 on a 0–255 scale. [Capture measurements](verification.json)
- The extracted ZIP passed sixteen keyboard Cost-to-History cases with matching rows, weighted totals and CSV. The tests cover both price bases, missing prices, known cache savings, and changing the filter with a pending response. [Cost and History checks](cost-history.json)
- Six reader opt-in cases, eleven native Activity lifecycle stages and eighteen same-document route visits passed. The route check kept one SSE connection per document and verified both server listener counts return to their baseline after closing. These checks use synthetic data and an isolated profile. [Readers](readers.json) · [Native](native.json) · [Navigation](navigation.json)
- Review335 install, Review338 upgrade, Review335 rollback and Review338 recovery all passed with both actual archives. The isolated schema 7 profile retained its data and settings, including native language, theme, currency and exchange rate. [Rollback result](rollback.json) · [Evidence](rollback-evidence.tar.gz)
- Verified staging and rollback runtime cleanup reclaimed about 1.36 GB. [Staging cleanup](staging-cleanup.json) · [Rollback cleanup](rollback-cleanup.json)

Visual acceptance against the concept, real-account validation, and production performance across realistic profiles remain open. The monthly API projection still needs verified complete and fresh month-to-date call-grain coverage.
