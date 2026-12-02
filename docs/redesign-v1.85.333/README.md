# Live native plot alignment

The Live token chart's left edge now measures 277.339 CSS px at 1672 × 941 in both English themes. Review332 measured 283.074 CSS px, outside the 278 ± 2 px concept target. The right edge, top, bottom and summary divider also pass the same 2 px tolerance.

The desktop plot uses space already reserved for its first gutter before accommodating wider tick labels. The right column retains the same total reservation. The chart still uses reported minute data, preserves exact values in titles and the data table, and supports wider labels when required.

- Production web build and all 385 web tests passed.
- The Live scope of `npm run test:stable` passed four language/theme pairs with no masks. Two pairs were byte-identical and two passed the existing raster tolerance. The test also covers chart data, access by keyboard, and retained/synthetic/empty minute states.
- An isolated high-volume fixture verified that labels including `1500T` fit without intruding into the plot at 390, 768, 1280 and 1672 px in both themes.
- The candidate reference-size capture repeated byte-identically. The unmasked full-frame mean RGB difference against the concept moved from 16.395 to 16.399 on a 0–255 scale. This check establishes the measured geometry, and visual acceptance is still open.

[Concept](../redesign-v1.85.156/refs/live.png) · [Review332](../redesign-v1.85.332/live.png) · [Candidate](live.png) · [Measurements](verification.json)

Review332 shipped before this correction. The full-dashboard browser matrix remains to be rerun against a build that includes it.
