# Source advisories and Diagnostics

Live advisory cards now open the corresponding source row in Diagnostics. The heading link opens general Diagnostics. A usage/quota gap shows the actual usage time at the right of the card, with its full timestamp in the accessible label. Reader errors have a distinct color and show no timestamp when one is unavailable. Future usage timestamps and disabled sources are excluded.

Diagnostics focuses the destination row once for a source link, including the existing source_id alias. A subsequent SSE-driven data refresh preserves the user's focus. Browser checks covered both card types, the exact destination, legacy URLs and general Diagnostics in both languages and themes. [Browser checks](browser.json)

The production web build and all 390 web tests passed. The compiled Live regression passed four unmasked capture pairs, two byte-identical and two within the recorded raster tolerance.

The English dark capture of Live repeated byte-identically at 1672 × 941. Changes were confined to the advisory panel. The unmasked full-frame mean RGB difference from the concept moved from 16.4111 to 16.4238 on a 0–255 scale. The composition uses two-line source cards and right-aligned timestamps. [Live capture](live.png) · [Capture measurements](verification.json)

Windows Review341 predates this update. Its separate integrated Dashboard replay is now verified. [Review341](../redesign-v1.85.341/README.md)
