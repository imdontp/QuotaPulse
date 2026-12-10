# Providers desktop card review

The Providers grid aligns cards with published quota readings to the same
bottom edge within each desktop row. The one-window cards in shorter rows
remain compact. Cards with unavailable quota retain their compact treatment.
The OpenCode Go comparison column uses the violet color from the concept.
The displayed values, reset times and reader provenance come from the
existing data and selection logic.

## Visual evidence

The 1672 × 941 English dark captures use the same eight-owner fixture,
Chromium version, clock, reduced motion setting, device scale and
Review370 daemon. The fixture adds four synthetic reader identities and
measured quota records to make the two card rows comparable. It preserves
both metered and unavailable states. The concept’s example subscription
plans, provider response times and token denominators are outside the
source facts used here.

In the first row, the one-window card's bottom moved from y=339 to y=512,
aligning with the three quota cards beside it. The single-window cards in
the second row stayed at 187px. The two unavailable cards stayed at 156px.

| Rectangle (left, top, right, bottom) | Review370 to concept | Candidate to concept |
| --- | ---: | ---: |
| Full frame (0, 0, 1672, 941) | 16.998255 | 16.972446 |
| Fourth card cell (1306, 147, 1665, 514) | 16.577993 | 16.588179 |
| Comparison section (240, 722, 949, 934) | 26.165267 | 25.893197 |

This measures mean absolute RGB channel error on the 0–255 scale over all
pixels in each half-open rectangle. The fourth card aligned visually, with
a small increase in color error against the supplied contents of that cell.
The overall Providers concept acceptance remains open.

- [Reference, verified baseline and candidate](../tmp/providers371-comparison.png)
- [Eight-owner fixture](../tmp/capture-providers-dense.mts)
- [Review370 screenshot provenance](../tmp/fidelity235/review370-providers-dense/verification.json)
- [Candidate screenshot provenance](../tmp/fidelity235/providers371-dense/verification.json)

## Validation

The production build passed with the existing Vite chunk-size warning. The
browser suite passed English and Thai in both themes. It verified the
eight-owner row alignment, comparison proportions, compact row and
unavailable states, selection with the keyboard and responsive layout at
390, 900 and 1280px. [Browser evidence](providers-card-row-verification.json)
