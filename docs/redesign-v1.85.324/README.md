# Live metric card trends

The Live metric cards now draw a short line between adjacent accepted refresh observations over the existing five-minute window. The latest observation keeps its point marker. Fresh loads with a single sample show one point. Resuming a paused view, becoming visible, reconnecting, or recovering from a failed read starts a separate segment. A gap longer than twice the existing fallback interval also breaks the line. If a refresh replaces a sample with the same timestamp, it preserves any existing break.

The card widths and chart footprint follow the desktop reference. Recorded recent sessions, reporting sources, stale sources, and reader errors supply the four values. The cards show observations collected while the page is open. The reference percentage comparisons and unobserved history remain unavailable.

[Live concept](../redesign-v1.85.156/refs/live.png) · [Review323 capture](../redesign-v1.85.313/live.png) · [Candidate capture](live.png) · [Candidate after a second accepted refresh](live-sampled.png)

With the same synthetic data, English dark theme, scale 1, reduced motion and the 1672 x 941 reference viewport, the unmasked RGB mean absolute difference fell from 12.1824 to 11.0152 in the metric cards and from 16.4559 to 16.3955 across the frame. Candidate changes against the Review323 capture were confined to the metric cards. The candidate screenshot repeated byte-identically. [Image measurements](measurements.json)

The compiled page passed 13 sample checkpoints, including a new recorded fixture session, pause/resume, same-timestamp replacement, a long gap, dashboard hide/restore, a failed session read and recovery, expiry and a filter change. Both languages and themes passed label/chart containment and overall overflow checks at widths 320, 390, 768, 1024 and 1672 pixels. The web production build and all 384 web tests passed. [Sample checkpoints](sample-checks.json) · [Layout checks](variants.json)

The change is verified in the compiled web app and awaits inclusion in a new Windows review ZIP.