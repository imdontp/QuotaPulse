# Alerts quota chart review

The Alerts chart uses a plot area and right-hand legend similar to the supplied concept. The blue line represents quota use recorded by the selected reader. The dashed guides represent the existing 50%, 80% and 95% risk rules, and the chart, risk list and rule table use the same frontend thresholds. The chart preserves missing readings, reset boundaries and the keyboard-accessible readings table. Narrow views keep all three guides and include their values in the chart’s accessible name.

The reference includes illustrative projected usage and safe-pace traces. The Alerts page presents the reader's supported forecast separately in Usage Forecast & Risk, with its own timestamps and readiness state.

## Visual evidence

The comparison uses unmasked mean absolute RGB channel error on the 0–255 scale at 1672 × 941, English dark, device scale 1 and reduced motion. The baseline and candidate render the same isolated test fixture at the same frozen time, with Review369 as the daemon for both. The two candidate captures matched byte for byte. All 87,627 changed pixels between the baseline and candidate fall in the chart panel bounds.

| Rectangle (left, top, right, bottom) | Review369 to concept | First treatment to concept | Revised treatment to concept |
| --- | ---: | ---: | ---: |
| Full frame (0, 0, 1672, 941) | 15.417884 | 15.635947 | 15.411136 |
| Chart panel (238, 238, 1193, 447) | 14.608774 | 16.327709 | 14.555583 |
| Plot and legend (284, 295, 1187, 406) | 16.041357 | 19.464288 | 16.034330 |

The first treatment used a brighter plot surface and wider plot bounds. The revised treatment aligns the date labels and plot boundaries with the right-side legend and softens the fill, producing a small measured improvement over Review369. Overall Alerts concept acceptance remains open.

- Concept PNG SHA-256 f2d05a17e7613035e2a41302baf6a8792ed519de66af0ab159dd56842062f104
- [Review369 capture](../tmp/fidelity235/review369-archive/alerts.png) SHA-256 64ba737b47f789b4b23290d8faa08e7996c0d1a179457f69fe8cf96e6e4eb98e
- [Candidate capture](../tmp/fidelity235/alerts374/alerts.png) SHA-256 12e03aaaeb07ebad7673268f5cbd481997fd9ded40360974984c7084754b39ae
- [Build and fixture provenance](../tmp/fidelity235/alerts374/verification.json)
- [Chart crop in reference, Review369 and candidate order](../tmp/alerts374-chart-comparison.png)

## Validation

The production web build passed with its existing Vite chunk-size warning. The web unit suite passed 393 tests. The Alerts browser replay verified all four language/theme combinations, including exact thresholds, aligned sample and area coordinates, reset and unknown gaps, desktop legend fit, narrow layouts and keyboard table access. [Focused verification](alerts-quota-chart-verification.json)
