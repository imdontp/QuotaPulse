# Projects selected trend review

The selected project’s dark chart uses a navy plot surface, blue-to-violet series, stronger area shading and distinct time and value guides. The same recorded token buckets feed the plotted points, pointer and keyboard inspection, and accessible table. The page scope still controls the period. Concept budgets, project activity categories and example values require independent backing data.

The English dark comparison uses the same isolated synthetic fixture before and after, a frozen clock, reduced motion, Chromium 158.0.8127.107 and a 1672 × 941 viewport at device scale 1. The original is `refs/projects.png` from the supplied blueprint. The baseline is the canonical Projects capture from the extracted Review369 ZIP. The candidate uses the compiled web build with the same extracted daemon. Two immediate candidate captures matched byte for byte.

| Comparison bounds in pixels (left, top, right, bottom) | Review369 to concept | Candidate to concept |
| --- | ---: | ---: |
| Full frame (0, 0, 1672, 941) | 15.264435 | 15.222862 |
| Trend panel (1136, 440, 1659, 600) | 20.429812 | 19.648144 |
| Plot interior (1195, 482, 1629, 560) | 29.439679 | 26.648608 |

The measure is mean absolute RGB channel error on the 0–255 channel scale. Every pixel inside each half-open rectangle contributes equally. The 32,982 pixels that changed between builds all fall inside the panel rectangle. Differences in recorded series shape, axis labels and the concept’s chart header remain visible. The numbers measure the local change relative to the supplied image and leave overall concept acceptance open.

- Reference PNG SHA-256 `279a3d044139bac6d8bf2f0abc0d4ddbc7dfcf82a67d3378992cca19bff74e75`
- [Review369 capture](../tmp/fidelity235/review369-archive/projects.png) SHA-256 `3de8ce814fce5179fc06450be14cb1819e55e1d4e01305d9dd64e55a7f1928c8`
- [Candidate capture](../tmp/fidelity235/projects370/projects.png) SHA-256 `53cbda363711780f22ad07599d76e4b39435cf95b1af975600bf5701d3e47344`
- [Build and fixture provenance](../tmp/fidelity235/projects370/verification.json)
- [Chart crop in reference, Review369 and candidate order](../tmp/projects370-chart-comparison.png)

The web production build passed with the existing Vite chunk-size warning. The focused browser replay passed all four unmasked screenshot pairs in English and Thai, dark and light, with byte-identical repeats. The suite checked API-matched bucket values and the complete table, pointer and keyboard inspection, resize dismissal and responsive layout. [Focused verification](projects-selected-trend-verification.json)
