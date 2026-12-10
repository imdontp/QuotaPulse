# Dashboard checks at 1440 px

Blueprint v1.1 requires functional and overflow checks at 390, 900, 1280 and
1440 px. The shared browser regression now includes 1440 px.

A focused production replay at 1440 × 941 covered all eight Dashboard routes
with English and Thai in light and dark themes. It used Chromium 159.0.8154.59,
DPR 1, reduced motion, Asia/Bangkok, a fixed clock of
2025-05-17T13:42:00.000Z, and an isolated fixture database. The web index
SHA-256 was `a2e9235d4ddacc80a10994301e329d4727df906b75db79c694cb65edf04255b7`,
from the build captured for the [Cost checkpoint](cost-project-table-review.md).

| Dashboard | English dark | English light | Thai dark | Thai light |
| --- | --- | --- | --- | --- |
| Overview | Pass | Pass | Pass | Pass |
| Live | Pass | Pass | Pass | Pass |
| Projects | Pass | Pass | Pass | Pass |
| Models | Pass | Pass | Pass | Pass |
| History | Pass | Pass | Pass | Pass |
| Alerts | Pass | Pass | Pass | Pass |
| Providers | Pass | Pass | Pass | Pass |
| Cost | Pass | Pass | Pass | Pass |

Each case loaded its data region, confirmed the active language and theme,
checked document width and nine navigation links, and used the keyboard to
activate the skip link, open the command palette and restore focus on Escape.
The [per-case receipt](../tmp/fidelity235/dashboard-1440/verification.json)
records the measured widths and focus results. The updated production
regression separately passed its Cost and Settings header checks at 1440 px
in all four language/theme combinations. All four Cost capture pairs matched
byte for byte. [Regression receipt](../tmp/cost-shell-1440/verification.json)
