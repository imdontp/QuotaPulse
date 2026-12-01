# Overview quota confirmation and rail alignment

Each Overview quota window now displays how long ago the selected reader confirmed the reading. The row tooltip and accessible description include the confirmation date and local time, using the same source reading as the percentage. Unknown or future confirmation times display a dash. The reading age uses the reader's last confirmation, which can differ from the original observation timestamp. Percentage, reset, stale/risk status and owner/window selection still use the existing quota rules. There is no inferred token limit.

At the desktop reference size, confirmation ages align beside the percentages. The thicker track and the vertical positions of the bars follow the concept, while the selected state and risk labels remain visible.

[Reference](../redesign-v1.85.156/refs/overview.png) · [Review323 capture](../redesign-v1.85.313/overview.png) · [Candidate](overview.png)

The unmasked mean absolute RGB difference at 1586 × 992 fell from 18.1787 to 16.1240 in the quota rail and from 14.6499 to 14.4612 across the frame. The same English dark synthetic fixture was used for both measurements. The final capture repeated byte-identically, and all changes from the Review323 capture were inside the quota rail. [Measurements](measurements.json) · [Quota geometry](quota-rows.json)

The web build and all 384 web tests passed. Final browser checks reconciled five quota rows with reader API timestamps, percentages and track fills in both languages and themes at 390, 900, 1280 and 1586 pixels. Each case passed keyboard selection, accessible description, and overflow checks. The grouped quota regression additionally uses fixture records where the confirmation and observation timestamps differ. [Final browser checks](confirmation-checks.json)

This change is verified in the compiled web app and awaits inclusion in a new Windows review ZIP.