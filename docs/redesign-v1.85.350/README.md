# Live usage record layout

The wide Live feed aligns the recorded timestamp, record type, session, harness, provider, model, and exact token total with the concept's column rhythm. The token total sits next to the model. The unused space at the end of each row follows the concept. Session links still open History in the current time window. The feed uses recorded call and aggregate facts under OVR-009 and OVR-010.

At 1672 × 941 the unmasked mean absolute RGB delta decreased from 22.8178 to 22.4518 in the feed and from 16.5063 to 16.4747 overall on a 0–255 scale. The production web build and Live browser regression passed. All four Thai/English and dark/light capture pairs passed under the existing tolerance, with two byte-identical. The browser test also checked exact values against the API, page changes, keyboard traversal, and refresh behavior. [Live capture](live.png) · [Measurements and browser results](verification.json)

## All eight concept comparisons

Both compiled builds were captured twice using the same isolated fixture at the original concept viewports. Within each build all eight pairs were byte-identical. The supplied PNGs and the blueprint ZIP references matched by SHA-256.

| Screen | Before | After | Remaining visible difference |
| --- | ---: | ---: | --- |
| Overview | 14.4612 | 14.4612 | Metric contents and chart density reflect observed usage and quota percentages. |
| Live | 16.5063 | 16.4747 | Observed activity is sparse in the fixture. The matrix and feed use recorded facts. |
| Projects | 15.2644 | 15.2644 | Card counts depend on detected projects. Card bars show usage shares. |
| Models | 13.9566 | 13.9566 | The current fixture renders fewer model rows. Coverage and effort replace benchmark scores. |
| History | 15.2297 | 15.2292 | The fixture timeline differs from the concept. The detail rail uses recorded metadata. |
| Alerts | 15.4179 | 15.4179 | Recorded quota history and read-only recommendations differ from the concept forecast and action list. |
| Providers | 16.0654 | 16.0654 | Supported subscriptions and quota readings determine the card count and comparison bars. |
| Cost | 16.0221 | 16.0221 | The month-to-date history in the fixture has insufficient coverage for a projection. |

Five routes matched byte for byte across builds. Models differed by one red-channel level on one pixel. History differed in 418 pixels within the record-kind filter label. A standalone replay of History matched the new build's canonical image byte for byte. These are observed cross-build differences. Their cause has yet to be verified. The only changed compiled stylesheet is the Live-specific asset.

The fixture and the approved overrides affect these metrics. Visual acceptance against the concept remains open. Windows Review346 predates this change.
