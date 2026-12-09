# Windows Review369

The Windows x64 ZIP is `tmp/releases/QuotaPulse-v1.85.369-review369.zip`
under the primary project directory. It was built from
`eb83f90caa36c6765eee6229ab1f5bebd9cfaec6`. The release tag is
`redesign-native-review-v1.85.369`. The SHA-256 is
`a3dba77ddcb709973ed51377f5132bfaa849c017ebf33d202403a6f738b08dcd`.
[Archive verification](archive.json)

Extract the archive into a dedicated folder with Node 22.13.1 on PATH.
In PowerShell, run `./scripts/start-review.ps1` and open Dashboard from
the QuotaPulse tray icon. Use `./scripts/stop-review.ps1` to stop it. To
collect real local usage, stop the app and restart with
`./scripts/start-review.ps1 -EnableReaders`. This unsigned review package
uses its own `review-data` profile and includes a versioned installer.

- Cost uses the reference's blue plot surface and violet priced-token
  markers. The chart maintains the independent money and token scales.
  [Cost chart evidence](../REDESIGN-COST-REFERENCE-V1.40.md#cost-trend-compared-with-review368)
- History presents metadata copy and the link to related session records
  as separate full-width keyboard actions.
  [History selection and privacy evidence](../REDESIGN-HISTORY-INTERVAL.md#record-detail-actions-compared-with-review368)
- Models has a Tokens/Calls selector for the selected model's chart and
  data table. It preserves the model comparison route.
  [Models interaction and chart evidence](../REDESIGN-MODELS-V0.8.md#usage-trend-compared-with-review368)
- All 759 repository tests passed. The ZIP's 3,168 files matched staging
  and extraction. Outside web assets and release metadata, all 3,075
  entries were byte-identical to Review368. The ZIP contains no app profile.
- Portable start, stop and restart passed in PowerShell 7.7 and Windows
  PowerShell 5.1. The versioned install, upgrade, rollback and recovery
  preserved the same isolated usage and preferences. The quota route
  required authentication at every stage.
  [Portable smoke evidence](portable-smoke.json) · [Install and rollback](rollback.json)
- Reader opt-in passed six synthetic-home checks. The compiled Models page
  reflected an incremental Codex log update and excluded the prompt sentinel.
  [Reader evidence](reader-opt-in.json)
- The packaged Electron runtime retained window size across reload and
  switched the selected model's trend from 150 tokens to 2 calls by keyboard
  with focus and route preserved. [Native UI evidence](native-window.json)
- The eight English dark concept-size captures repeated byte for byte
  from the extracted package. Live, Projects, Alerts and Providers were
  identical to the prior review captures. Cost, History and Models show
  the changes above. A small color difference in the Overview globe
  accounts for the remaining cross-build difference.
  [Concept capture measurements](concept-captures.json)
- Verified staging and installation copies reclaimed 1,572,613,187 bytes.
  The original ZIPs and the isolated rollback database were retained.
  [Cleanup receipt](cleanup.json)

The focused History replay passed all eight unmasked pairs from the extracted
ZIP at the established tolerance. Six pairs were byte-identical with the
standard renderer settings. An isolated repeat with an additional compositor
flag also passed and produced four byte-identical pairs. The flag trial showed
no improvement in this comparison. The standard settings remain in use for the
full dashboard replay. [Focused History replay](history-replay.json)

The extracted build completed the large-history dashboard profile with 162,000
synthetic records across 1,800 sessions. The nine tested routes shared one
event stream, and listeners returned to baseline when the page closed. Initial
ready times ranged from 0.68 to 4.98 seconds. Cost was slowest and spent 4.61
seconds in the /api/cost-analysis request on the initial visit. The capture
suite was active on the same host, so these times describe one run under that
load. Native performance remains a separate check.
[Dashboard profile](dashboard-profile.json)

The standard full replay passed 37 of 40 unmasked pairs across English and
Thai, dark and light. Twenty-eight were byte-identical. All three failures
were selected History captures. English dark had 182 changed pixels, English
light had 84, and Thai dark had 147. Maximum channel changes ranged from 2
to 3 levels. The frame-wide count limit was 78 pixels at 1672 × 941. A full
matrix acceptance result remains open despite the passing focused History
runs. [Full replay results](dashboard-replay.json)

Concept acceptance remains open.
