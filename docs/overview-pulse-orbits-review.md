# Overview Pulse Core orbits

Dark Dashboard Overview follows the concept's concentric outlines. The outer
ring progresses from blue to violet, the inner outline is more visible, and
the two generic tilted ellipses are removed from this view. The quota arc
still follows the selected owner's recorded percentage. The runway and
labels continue to use the same data and fallback rules.

## Visual evidence

The 1586 × 992 capture used English dark mode, DPR 1, Chromium 159.0.8154.59,
the canonical fixture and Bangkok time with a fixed clock. The production
web index SHA-256 is
`123c0790b98cc7dc70833196be30ada30dda01485bcd9d8dc4b2dd4aa65c1b72`.
Both PNG captures matched at
`3105ad7069ff3768327f42475437ca37ad88348acd0deeef311846d23f2ec085`.

The unmasked mean absolute RGB channel delta from the concept on a 0–255
scale changed from 17.271045 to 17.261783 for the Pulse Core crop
(x=397–987, y=72–465). The full image moved from 14.461227 to 14.459838.
All 52,525 pixels changed from Review371 fell within the upper Pulse Core
area (x=551–918, y=69–391).
The right field's delta rose from 10.396641 to 10.502937. The dotted mesh
and background bloom trials increased the overall crop delta and were
discarded. The fixture still reads 83% for the selected quota window, and
the concept shows a different monthly window. Junction glow, wave details
and the patterned background remain open.

- [Concept, Review371 and candidate](../tmp/fidelity235/overview-reference-orbits/pulse-comparison.png)
- [Full candidate image](../tmp/fidelity235/overview-reference-orbits/overview.png)
- [Region measurements and checksums](../tmp/fidelity235/overview-reference-orbits/pulse-metrics.json)

## Dashboard regression evidence

All eight canonical pages from this web build produced byte-identical
capture pairs. The History capture initially differed from Review371 in
418 pixels around a filter label. An independent recapture of the original
ZIP then matched the new History image byte for byte. On Live, 69 pixels
varied by one channel level. Projects, Models, Alerts and Providers matched
the earlier ZIP. The new Cost badge and share-track dimensions are also in
this build.
[Eight-page viewer](../tmp/fidelity235/checkpoint-orbits-all8/comparison.html) ·
[Capture manifest](../tmp/fidelity235/checkpoint-orbits-all8/comparison-verification.json)

All 393 web unit tests passed. The authenticated production runtime check
loaded all nine routes against 5,000 synthetic records, verified that an
unauthorized request returned 401, and recorded zero external or write
requests. [Runtime report](../tmp/overview-reference-orbits-runtime/verification.json)

The Overview browser suite passed in English and Thai with both themes.
All four capture pairs matched byte for byte. The suite verified the
selected quota values and progress boundaries, static decoration,
52 Runtime Map geometry cases, keyboard actions and responsive checks.
[Overview regression report](../tmp/overview-reference-orbits-stable/verification.json)

## Motion correction after Review372

Review372 had no animated orbit in dark production Overview. The dotted
circle now uses the existing six-second rotation and activity controls.
The real HTTP/SSE motion suite passed and covered reduced motion, idle,
stale and unavailable quota states, offscreen pause and resume, and cleanup
on route change. The reduced-motion Overview capture matched the preceding
build byte for byte. [Motion evidence](../tmp/review373-orbit-motion-Z9lxds/verification.json)
