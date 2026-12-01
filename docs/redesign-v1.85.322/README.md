# Cost table styling

The desktop dark Cost table now places the model share percentage before an 8 px high track, up to 108 px wide. Amounts use the reference cyan in the model and project tables and red in the session table. Scrollable ranked rows and the existing API-backed labels, values, and links are retained.

[Cost concept](../redesign-v1.85.156/refs/cost.png) · [Before](cost-before.png) · [After](cost-after.png) · [Measurements](measurements.json)

Both captures use the same synthetic profile, English dark theme, 1672 × 941 viewport, scale 1 and reduced motion. The archived reference matches the original blueprint image by SHA-256. Mean absolute RGB channel difference fell from 17.023 to 16.831 for the full unmasked frame, 19.609 to 18.228 for the model table, and 18.657 to 13.004 for the model share column. The measurement averages absolute differences over every pixel and RGB channel inside each rectangle. This measures image distance and includes differences caused by recorded data, labels and coverage states.

The dashboard still differs from the reference in chart shape and values, the unverified projection state, and the wording of cost labels and insights. This checkpoint validates the table changes in the compiled web app. They are pending inclusion in a Windows review ZIP.

The web production build and 27 targeted Cost tests passed. All four browser captures repeated byte-identically across Thai and English in dark and light themes. Browser checks reconciled amounts, tokens and share bars against the synthetic API and verified the last session link was keyboard reachable. See the [capture receipt](captures.json). Use node --import tsx scripts/check-stable-captures.mts with QUOTAPULSE_CAPTURE_SCOPE=cost to reproduce the Cost capture matrix.
