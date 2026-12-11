# Providers reader health table

The reader-health panel places its caption beside the heading icon and
frames the desktop reader table. The column labels stay visible when
the reader list scrolls. All six column labels explicitly scope to their
columns. Reader identities, owner names, freshness, observation age and
sample counts continue to come from the Overview endpoint.

## Concept comparison

English dark, 1672 × 941, DPR 1, reduced motion, Chromium 159.0.8154.59.
The captures use the same isolated fixture and clock as Review373.
The production web index SHA-256 is
`4b7637f9aa7ffeb8534b3d4afc30b640ba9272ede05d091792087f89d57fe1b7`.
The candidate PNG repeated byte for byte at
`d4ade78e84a717d430b0d5e22b6f17424801bcb9ba458569f9812896b2ea0748`.

The concept has two rows of provider cards, so its health panel begins
lower than the four-owner fixture. The 695 × 235 panel crops align their
top-left corners at (959, 695) in the concept and (956, 524) in both
builds. No pixels were masked. The mean absolute RGB channel delta on a
0–255 scale fell from 22.360569 to 20.221826 across the aligned panel and
from 15.946307 to 15.887176 across the full viewport. The aligned heading
crop rose from 23.999049 to 24.832221. The title and badges use reader
status wording under OVR-013–014, and the concept shows more rows and
different column labels.

- [Concept, Review373 and candidate panels](../tmp/fidelity235/providers-reader-health/reader-health-comparison.png)
- [Full candidate image](../tmp/fidelity235/providers-reader-health/providers.png)
- [Image digests and crop measurements](../tmp/fidelity235/providers-reader-health/reader-health-image-metrics.json)

## Production browser replay

The Providers suite passed in both languages and themes using the same
production web index. All four capture pairs matched byte for byte.
The test verified six scoped headers, the API reader count, focus and
the position of the sticky header while the table scrolled. Section-mark
checks confirmed the caption and icon stay clear of each other in the
narrow layout. Quota comparison and diagnostics checks also passed.
All 393 web unit tests passed.
[Browser evidence](../tmp/providers-reader-health-stable/verification.json)

The same build produced eight byte-identical canonical capture pairs.
Six routes matched the Review373 images. The History capture matched the
independent control with the alternate native filter raster, and the
Providers pixels changed within the reader health panel.
[Eight-page viewer](../tmp/fidelity235/providers-checkpoint-all8/comparison.html) ·
[Per-page measurements](../tmp/fidelity235/providers-checkpoint-all8/comparison-verification.json)
