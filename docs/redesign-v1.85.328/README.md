# Projects ranking layout

Desktop dark mode positions the recorded token value above its track and the share beside the track, using the reference column proportions. API value remains right-aligned and the ranked row still selects its project. The view continues to use scoped token totals and independent API value and pricing coverage. The cyan track now uses its intended reference gradient.

[Concept](../redesign-v1.85.156/refs/projects.png) · [Before](../redesign-v1.85.327/projects.png) · [After](projects.png) · [Measurements](measurements.json)

The same synthetic fixture, English dark mode and 1672 × 941 viewport were used for both captures. The screenshot repeated byte-identically. The unmasked mean absolute RGB difference fell from 21.7871 to 19.4311 in the track and share region and from 15.3609 to 15.2895 across the frame. The changes relative to the immediately preceding build are confined to the ranking panel. The full-frame difference remains above Review326's 15.1814 on this fixture, which predates the Projects period comparison.

The comparison still uses the full preceding interval. The earlier controlled benchmark measured the added grouped read on 100,000 prior events at about 48 ms on that fixture. The ranking change is CSS-only. [Previous comparison benchmark](../redesign-v1.85.327/performance.json)

The web production build and all 32 browser combinations passed. The cases cover both languages, both themes, four viewport widths and both currencies, with API-backed totals and partial prices, keyboard selection, filtering, and overflow checks. [Ranking checks](ranking-checks.json)

The updated Projects page is verified in the compiled web app and awaits inclusion in a Windows review ZIP.