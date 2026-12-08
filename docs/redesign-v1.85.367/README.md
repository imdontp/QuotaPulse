# Windows Review367

Source commit `1f6bd8677aebc8128819a4a3acc73004f6e6fd88` is the source
for `redesign-native-review-v1.85.367`. The Windows x64 ZIP is
`tmp/releases/QuotaPulse-v1.85.367-review367.zip` under the primary project
directory. The SHA-256 is
`8688b201bfd1864ca9845991e5911e231197eb9c4cc32f3e788501f4ee6b4f14`.
[Archive verification](archive.json)

Extract the ZIP into a dedicated folder with Node 22.13.1 on PATH. Open
PowerShell in that folder, run `./scripts/start-review.ps1`, and open Dashboard
from the QuotaPulse tray icon. Use `./scripts/stop-review.ps1` to stop it. For
real local usage, stop the app and restart with
`./scripts/start-review.ps1 -EnableReaders`. The unsigned review uses an
isolated `review-data` profile. The ZIP includes versioned installation instructions.

- History supports numbered pages and 20, 50, or 100 records per page. Its
  chart retains full filtered totals. The footer's mean absolute RGB
  difference from the English dark concept fell from 8.230 to 7.507 on the
  0–255 scale. [History validation](../REDESIGN-HISTORY-INTERVAL.md#record-pagination)
- Providers keeps comparison and reader health visible in empty states. The
  compiled check covered eight EN/TH, theme and viewport combinations plus
  zero catalogue owners and a populated synthetic quota. The extracted
  build passed the four Providers capture pairs across languages and themes without
  masks. Two pairs were byte-identical and the other pairs changed at most
  47 pixels with a maximum RGB channel difference of 7.
  [Providers validation](../REDESIGN-PROVIDERS-REFERENCE-V1.39.md#providers-with-no-local-readers) ·
  [Packaged replay](providers-replay.json)
- All 758 repository tests passed. All 3,168 ZIP entries matched the staged
  and extracted bytes. Start, stop and restart passed in PowerShell 7.7 and
  Windows PowerShell 5.1. The versioned installer exercised Review366
  installation, Review367 upgrade, rollback to Review366 and recovery to
  Review367. All four stages returned the same synthetic usage and preferences.
  [Portable smoke evidence](portable-smoke.json) · [Installation and rollback](rollback.json)
- All eight concept-size English dark captures repeated byte for byte from
  the packaged build. Six matched Review366 exactly. History changed in the
  new table footer and Alerts differed in 252 pixels around the Severity
  label. The Alerts component and CSS were identical in both source revisions.
  [Concept capture measurements](concept-captures.json)
- Removed 1,572,594,012 bytes of temporary runtime and ZIP duplicates
  verified against the retained archives. The isolated rollback database kept
  the same file checksum. [Cleanup receipt](cleanup.json)

The pre-Providers History pagination build also passed the full bilingual
light/dark dashboard replay. 31 of 40 pairs were byte-identical. The others
changed at most 48 pixels with a maximum RGB channel difference of 7.
[History build dashboard replay](history-build-dashboard-replay.json)

Concept acceptance, the full localized replay on the packaged build and
production performance validation remain open.
