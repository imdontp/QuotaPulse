# Windows Review335

Windows Review335 packages source commit `4ddafe879f7a4a39b1957a86dcd74f091972f4cd` with tag `redesign-native-review-v1.85.335`. It includes the [Live plot alignment](../redesign-v1.85.333/README.md) and the [Providers quota card footer](../redesign-v1.85.334/README.md).

Extract `tmp/releases/QuotaPulse-v1.85.334-review335.zip` on Windows x64 with Node 22.13.1 on PATH. From the extracted folder, run `./scripts/start-review.ps1` and open Dashboard from the tray. Stop with `./scripts/stop-review.ps1`. To collect actual local harness usage, restart with `./scripts/start-review.ps1 -EnableReaders`. The review launcher uses an isolated profile with readers off by default. The unsigned PowerShell installer instructions are in `README-REVIEW.txt`.

SHA-256 `66206cfb1eba073cea7c38832ced1bf019d214e6ea4e90de7bdce563b6098523`. [Archive verification](archive.json)

[Eight-screen concept comparison](comparison.html) · [Capture measurements](verification.json)

## Verification

- All 3,166 ZIP entries passed SHA-256 comparison with staging. All 89 extracted web files matched the exact build used for the gallery and runtime checks. All 3,075 non-web runtime entries matched Review332. [Asset verification](assets.json)
- Daemon, web and tray passed 744 tests. Six reader checks passed from the extracted ZIP using an isolated fake home and synthetic Codex log. The extracted Electron main and preload passed 11 native Activity lifecycle stages. [Reader checks](readers.json) · [Native checks](native.json)
- All eight concept-size English dark fixture captures repeated byte-identically. The gallery browser test verified all image hashes and keyboard operation of the overlays. [Gallery](comparison.html) · [Measurements](verification.json)
- The authenticated browser runtime opened all nine destinations using 5,000 synthetic SQLite records. The unauthenticated History request was rejected. The route views issued zero external requests, write requests, browser errors, or HTTP errors. Local selector-ready and History summary timings describe this test environment. [Runtime measurements](runtime.json)
- Two same-document cycles across all nine destinations used one shared SSE connection. Both daemon listener counts returned to their baseline when the page closed. The check used the daemon and web extracted from this ZIP. [Navigation checks](navigation.json)
- Review332 install, Review335 upgrade, Review332 rollback and Review335 recovery all passed. The durable schema 7 data snapshots matched at every stage. The native dashboard retained language, theme, currency and exchange rate in the shared isolated profile. [Rollback result](rollback.json) · [Evidence](rollback-evidence.tar.gz)
- Verified staging and rollback runtime cleanup reclaimed about 1.36 GB. [Staging cleanup](staging-cleanup.json) · [Rollback cleanup](rollback-cleanup.json)

Visual acceptance against the concept, real-account validation, and production performance across realistic profiles remain open.
