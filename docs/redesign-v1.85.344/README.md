# Dashboard visual verification

Eight screens were captured from source commit `3a9e415` at the original concept viewports, in English dark mode at DPR 1, with a fixed Bangkok clock and an isolated synthetic SQLite fixture. All eight repeat captures matched byte for byte. Each concept file matched the SHA-256 of the corresponding PNG in the blueprint and in the supplied reference directory. [Compare the eight screens](comparison.html) · [Measurements and hashes](verification.json)

## Differences from the original concepts

| Screen | Mean RGB delta | Luma SSIM | Highest-delta region |
| --- | ---: | ---: | --- |
| Overview | 14.461 | 0.643 | Lower content |
| Live | 16.424 | 0.599 | Lower content |
| Projects | 15.264 | 0.648 | Lower content |
| Models | 13.957 | 0.669 | Lower content |
| History | 15.961 | 0.597 | Lower content |
| Alerts | 15.418 | 0.603 | Lower content |
| Providers | 16.065 | 0.621 | Lower content |
| Cost | 16.022 | 0.629 | Lower content |

Both metrics use unmasked images. RGB delta is the mean absolute channel difference on a 0–255 scale. The SSIM calculation uses luma, with an 11 × 11 Gaussian window and sigma 1.5. Scores include the fixture values and approved replacements. The blueprint's SSIM regression threshold applies after an implementation baseline is approved.

The lower content of Live and History showed the largest regional RGB deltas, 21.908 and 20.528. Live shows recorded usage and an observed activity matrix. History shows recorded metadata. These areas need review against the data and privacy overrides as well as the original layout.

## Changes since Windows Review341

Six screens matched the earlier Review341 captures byte for byte. Live changed in the new session sparklines and advisories. Alerts differed in 252 pixels inside the Severity filter label, within a 38 × 11 rectangle. The latest captures accompany the source commit. Review341 is the latest tested Windows ZIP and its separate replay passed 40 fixture pairs across Thai, English, dark and light. [Review341 replay](../redesign-v1.85.341/dashboard-replay.json)

Visual baseline approval, production performance coverage and complete month-to-date history for the Cost projection are still open. The blueprint specifies isolated fixtures for provider and release testing.
