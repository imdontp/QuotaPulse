# Windows Review366

Source commit `be1412ec915094a18fe71e9b92f76a5374ceb97c` is the source for `redesign-native-review-v1.85.366`.

The Windows x64 ZIP is `tmp/releases/QuotaPulse-v1.85.366-review366.zip` under the primary project directory. Its SHA-256 is `24d7f78cb709d9eee50e396552c32cb37bd23c2d598706ef422cb090e519c684`. [Archive verification](archive.json)

Extract the ZIP and use Node 22.13.1 on PATH. From PowerShell in the extracted directory, run `./scripts/start-review.ps1` and open Dashboard from the tray icon. Run `./scripts/stop-review.ps1` to exit. For real local records, stop and restart with `./scripts/start-review.ps1 -EnableReaders`. The review uses its own `review-data` profile. The ZIP includes instructions for the unsigned versioned installer.

- Dashboard navigation shares one EventSource. The isolated full-profile run observed one connection across 18 visits after the change, down from 26 in Review365. The Cost model breakdown evaluates vendor identity once per exact model/provider group. [Profile and SQL measurements](../REDESIGN-DASHBOARD-PROFILE.md)
- Cost keeps the accepted chart visible during same-scope interval changes. All time starts its plot at the first matching record. The original scope drives full totals, rankings, and History links. [Interval transition evidence](../cost-interval-transition.json) · [All-time evidence](../cost-observed-range.json)
- All 758 repository tests passed with a synthetic profile. The archive and extraction matched for all 3,168 entries. Start, stop, and restart passed in PowerShell 7.7 and Windows PowerShell 5.1. [Portable smoke evidence](portable-smoke.json)
- The versioned installer passed Review365 install, Review366 upgrade, Review365 rollback and Review366 recovery using one isolated schema 7 profile. All four stages returned the same saved usage and preference snapshot. The Review366 stages also returned the fixture's first matching timestamp as the Cost plot start. [Installation and rollback evidence](rollback.json)
- All eight English dark concept captures from Review366 repeated byte for byte. Seven matched the Review365 captures exactly. History differed by 418 pixels in the same fixture. The evidence includes uncropped mean RGB differences to each original concept. [Concept capture measurements](concept-captures.json)
- The byte-verified staging and installed test copies reclaimed 1,361,342,058 bytes. The retained rollback profile matched its pre-cleanup snapshot, and both release ZIPs were retained. [Cleanup receipt](cleanup.json)

Full localized dashboard replay, concept parity and stable native full-profile timing remain open. The Review365 full replay completed the first pass in all four language/theme combinations and exceeded its repeated selected History pixel-count gate. [Review365 replay](../redesign-v1.85.365/dashboard-replay.json)
