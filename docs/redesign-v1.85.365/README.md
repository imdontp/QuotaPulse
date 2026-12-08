# Windows Review365

Source commit `8f4520171a86b7b22ce43ce5f343b24bd627bb14` is tagged `redesign-native-review-v1.85.365` on the QuotaPulse origin.

The Windows x64 ZIP is `tmp/releases/QuotaPulse-v1.85.365-review365.zip` under the primary project directory. Its SHA-256 is `4c51b545f5aad6ba1b997cb407c393f40a22396d7c50d1cb1667fdfc6fa64192`. [Archive inventory](archive.json)

Extract the ZIP and use Node 22.13.1 on PATH. From PowerShell in the extracted directory, run `./scripts/start-review.ps1` and open Dashboard from the review tray icon. Run `./scripts/stop-review.ps1` to exit. The portable review uses its own `review-data` profile. After stopping, run `./scripts/start-review.ps1 -EnableReaders` to collect local harness records through the regular reader path. The first collection may take several minutes. The ZIP includes instructions for the unsigned versioned installer.

- In History, choose Tokens or Calls and switch between Auto, Daily and Weekly. Calls reflect recorded call counts and token series reflect recorded usage. [History behavior](../REDESIGN-HISTORY-INTERVAL.md)
- The eight localized History browser cases passed using daemon and renderer files extracted from Review364. All compiled files were byte-identical in Review365. The release manifest, readme and stop script account for the three differences between the archives. [History browser results](history-browser.json) · [Archive inventory](archive.json)
- The repository suite passed 755 tests on an isolated synthetic profile. An earlier default run allowed two existing vendor checks to open the default database read-only. The isolated run supplied fixture data for those checks.
- The Review364 candidate reproduced a stop error on PowerShell 7.7, which parsed the recorded identity timestamp into a date object. Review365 keeps the timestamp as an exact string on PowerShell versions supporting that JSON option. The simulated PID-reuse check and five portable smoke cases passed on both PowerShell 7.7 and Windows PowerShell 5.1. [Portable smoke results](portable-smoke.json)
- The extracted Review365 Electron passed all 11 native Activity lifecycle stages and the owned process exited with code 0. [Native Activity evidence](native.json)
- The focused History replay passed all eight resting and selected pairs across EN/TH and dark/light. Three pairs were byte-identical. The largest difference was 78 of 1,573,352 pixels, under the existing 0.005% cutoff. [History replay](history-replay.json)
- The full replay completed the first pass in all four language/theme combinations. Its repeat stopped at the selected English dark History image with 98 changed pixels and a maximum channel difference of 2. The checked detail geometry matched. [Dashboard replay](dashboard-replay.json)
- Cleanup reclaimed 907,556,878 bytes from two staging trees after verifying every file against a retained ZIP and checking for live processes and profile data. [Cleanup results](cleanup.json)

Review365 is a trial build. Full localized dashboard replay, full-profile performance and source-concept acceptance remain open. The prior archive has separate installation and rollback evidence. [Review362 rollback](../redesign-v1.85.362/rollback.json)
