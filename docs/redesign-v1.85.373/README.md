# QuotaPulse Windows Review373

Version 1.85.373. Tag `redesign-native-review-v1.85.373` resolves to the
runtime commit `14bac0afe0571ce14fec2af0f22a132d60a98649`.

- [Windows review ZIP](../../../../releases/QuotaPulse-v1.85.373-review373.zip)
- SHA-256 `9cbb543e6de53d56ecabf3bac3de74f92f2a4e804d504f4a499d88c630c1a665`
- 206,606,282 bytes, Windows x64, Node ABI 127. The ZIP is unsigned.

Extract the ZIP to a dedicated folder. From PowerShell there, run
`./scripts/start-review.ps1` and open Dashboard from the tray.
Use `./scripts/stop-review.ps1` to stop the instance. To collect
real local usage, stop the instance and restart with
`./scripts/start-review.ps1 -EnableReaders`. The review instance uses a
separate profile and database.

Review373 carries the Cost, Overview and Live visual changes from
[Review372](../redesign-v1.85.372/README.md). The dark Overview dotted
orbit follows the existing rotation and lifecycle controls. The
packaged HTTP/SSE motion replay exercised pause offscreen, resume, reduced
motion, idle, stale and unavailable quota, and route cleanup.
[Motion receipt](runtime-motion.json)

The first packaged motion run failed a Runtime Map check that restored
visibility after a fixed 100 ms. The rerun observed both intersection
states before releasing the held graph and retained the same no-replay
assertion. The rerun passed using the same ZIP.
[First run log](../../tmp/review373-package-motion.log) ·
[Passing run log](../../tmp/review373-observed-motion.log)

## Package checks

- All 3,168 ZIP entries matched their extracted bytes. All 91 web assets
  matched a fresh build of the tagged source. All daemon files matched
  Review372. All 393 web unit tests passed. [Archive](archive.json) ·
  [Rebuild](rebuild.json) · [Web tests](web-tests.json)
- Eight concept-size capture pairs from the ZIP matched byte for byte.
  Overview also matched Review372 at the reduced-motion frame. The
  History filter label can rasterize in either of two observed frames
  across separate browser runs. [Eight-page viewer](../../tmp/fidelity235/review373-verified/comparison.html) ·
  [Per-page evidence](concept-captures.json)
- Native Electron, reader opt-in and portable startup, shutdown and
  restart passed in isolated profiles. Reader testing used a synthetic
  home and excluded account probes. [Native Electron](native-window.json) ·
  [Reader opt-in](reader-opt-in.json) · [Portable checks](portable-smoke.json)
- Install 372, upgrade to 373, roll back to 372 and recover to 373
  preserved the profile snapshot and saved Cost facts. The two verified
  duplicate runtime copies were removed, reclaiming 907,598,606 bytes.
  [Install and rollback](rollback.json) · [Cleanup](cleanup.json)
- The packaged browser runtime served nine routes with 5,000 synthetic
  records. Authentication and fixture path exclusion passed with zero
  external or write requests. The timing measurements cover a single
  browser run. [Runtime report](production-runtime.json)

The localized full Dashboard replay is in progress. The 99–100% concept
acceptance remains open.
