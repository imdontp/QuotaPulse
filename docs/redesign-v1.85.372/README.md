# QuotaPulse Windows Review372

Version 1.85.372. Tag `redesign-native-review-v1.85.372` points to runtime
commit `19063dc5b55a25ef105af21b5a21b8a699a0da76`.

- [Windows review ZIP](../../../../releases/QuotaPulse-v1.85.372-review372.zip)
- SHA-256 `ca59a5668d76c900cb642f3e4b7660f6b64be78c7b3f43f733d1193966b36683`
- 206,606,265 bytes, Windows x64, external Node ABI 127. The ZIP is unsigned.

Extract the ZIP to a dedicated folder and open PowerShell there. Run
`./scripts/start-review.ps1` and use the review tray icon to open Dashboard.
Use `./scripts/stop-review.ps1` to stop the instance. To collect real local
usage, stop the instance and restart with
`./scripts/start-review.ps1 -EnableReaders`. The review profile keeps a
separate usage database.

## Changes

- Cost project badges and share-track height follow the reference. [Cost evidence](../cost-project-table-review.md)
- Overview Pulse Core uses concentric blue-to-violet outlines in dark mode. [Overview evidence](../overview-pulse-orbits-review.md)
- Live uses the reference plot grid and baseline in dark desktop mode. [Live evidence](../live-plot-grid-review.md)

## Checks on the distributed ZIP

All 3,168 archive entries matched their extracted bytes. A fresh build of
the tagged source matched all 91 tested web files and all compiled daemon
files matched Review371. Repository tests passed 169 daemon, 393 web and
198 tray cases. [Archive](archive.json) · [Rebuild](rebuild.json) ·
[Repository tests](repository-tests.json)

Eight concept-size capture pairs from the extracted ZIP matched byte
for byte. The captured History filter differs from the original Review371
capture and matches the independent Review371 control.
[Eight-page viewer](../../tmp/fidelity235/review372-verified/comparison.html) ·
[Per-page measurements](concept-captures.json)

PowerShell 5.1 and 7.7 passed portable startup, shutdown and restart.
An isolated synthetic home exercised reader opt-in, incremental ingestion,
cursor retention and prompt exclusion. Native Electron exercised the
popup bridge, saved window size, Models, Alerts and the Live readout.
[Portable checks](portable-smoke.json) · [Reader opt-in](reader-opt-in.json) ·
[Native Electron](native-window.json)

The installed sequence 371 → 372 → 371 → 372 kept the test profile
snapshot, saved usage and Cost ranking. The duplicate installed runtime
directories were verified against the retained archives and removed,
reclaiming 907,597,541 bytes while preserving the test database.
[Install and rollback](rollback.json) · [Cleanup](cleanup.json)

The production browser served all nine routes from the packaged runtime
with 5,000 synthetic records. The authenticated summary and path exclusion
checks passed, and page viewing issued no external or write requests.
The recorded timings cover a single local browser run.
[Runtime and timing report](production-runtime.json)

The localized full Dashboard replay moved to Review373. The 99–100%
concept acceptance remains open.

## Overview motion regression

An independent dark-mode control found zero elements bound to the Pulse
Core orbit animation in this ZIP. The concentric outlines are visible,
and the activity-driven orbit animation is missing. This release remains
available as a review checkpoint. The [Review373 package](../redesign-v1.85.373/README.md)
includes the orbit fix.
