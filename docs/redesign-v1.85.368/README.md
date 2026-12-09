# Windows Review368

The Windows x64 ZIP is `tmp/releases/QuotaPulse-v1.85.368-review368.zip`
under the primary project directory. It was built from
`90cf7bfecd6707acb686b62a0d0d35304ed4a1af`. The release tag is
`redesign-native-review-v1.85.368`. The SHA-256 is
`09231b7cd9378123276d5311dd734182a36c21411238302a1e90a85a756cc2c2`.
[Archive verification](archive.json)

Extract the ZIP into a dedicated folder with Node 22.13.1 on PATH. In
PowerShell, run `./scripts/start-review.ps1` and open Dashboard through
the QuotaPulse tray icon. Use `./scripts/stop-review.ps1` to stop it.
To collect real local usage, stop the app and restart it with
`./scripts/start-review.ps1 -EnableReaders`. The unsigned package uses
its own `review-data` profile and includes the versioned installer.

- The Live chart adopts the reference's darker blue plot and trace lighting.
  It emphasizes values at the latest recorded minute. The unmasked mean
  RGB difference to the reference in the plot moved from 29.78 to 28.78 on a
  0–255 scale. [Live chart measurements](../REDESIGN-LIVE-COMPOSITION-V1.37.md#recorded-token-plot-compared-with-review367)
- The Alerts badge uses the quota view without fetching historical usage
  totals. A synthetic 18-visit run used 14 full Overview reads instead of
  40. The other 26 reads used the quota view. Review367's daemon also
  supports the new renderer by returning its full Overview response.
  [API and performance evidence](../REDESIGN-DASHBOARD-PROFILE.md#alerts-badge-quota-request)
- All 759 repository tests passed. All 3,168 entries matched both staging
  and extraction. The tested ZIP had no app profile.
- The packaged reader passed six checks in a synthetic home. Codex usage
  updated from 150 to 190 tokens, repeated refresh and restart retained
  one session, and the original path sentinel and raw prompt checks passed.
  [Reader opt-in and privacy evidence](reader-opt-in.json)
- Portable start, stop and restart passed in PowerShell 7.7 and Windows
  PowerShell 5.1. The versioned installer passed Review367 installation,
  Review368 upgrade, rollback and recovery. The four stages preserved the
  seeded usage and preferences. Every stage rejected an unauthenticated quota
  request and returned the expected authenticated response for its version.
  [Portable smoke evidence](portable-smoke.json) · [Install and rollback evidence](rollback.json)
- The extracted Electron runtime opened the dashboard through the popup
  bridge. It read a saved 1371×887 window, accepted 1461×877 from Settings,
  and loaded that size again after reload. [Native window evidence](native-window.json)
- All eight English dark concept-size captures from the ZIP repeated byte
  for byte. Four matched Review367 exactly. Live reflected the intended
  chart update. Overview differed in the Pulse Core globe with a maximum
  channel difference of 9. Two other differences were confined to the
  Severity and All record kinds labels. [Concept capture measurements](concept-captures.json)
- Removed 1,572,603,397 bytes of temporary copies after comparing them with
  the retained ZIPs. The isolated rollback database kept the same checksum.
  [Cleanup receipt](cleanup.json)

The localized replay from this ZIP completed the first pass in both
languages and themes. Its English dark selected History repeat differed in
150 pixels and exceeded the pixel-count gate. The maximum channel
difference was 3. The remaining repeat checks did not run.
[Packaged replay failure](dashboard-replay-failure.json)

Concept acceptance and production performance validation remain open.
