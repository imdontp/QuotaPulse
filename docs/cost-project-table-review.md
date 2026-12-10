# Cost project table

The dark desktop table uses 24 px project badges and 10 px share tracks, up from
22 px and 7 px in Review371. The badge grows into the existing gap so names
retain their available width. The wider reference track made the approved
coverage labels and some project names wrap in the 1672 × 941 fixture.

## Concept capture

The capture used English, dark mode, DPR 1, reduced motion, Chromium
159.0.8154.59 and the same isolated database and fixed clock as the native
Review371 comparison, including sixteen supplemental historical Cost fixture
records. The captured web index SHA-256 was
`a2e9235d4ddacc80a10994301e329d4727df906b75db79c694cb65edf04255b7`.
Both candidate PNGs matched byte for byte at
`b956a0a53f69f2c86529f62d76370595d2691ef9fc2def2776ad16afa52184dd`.

The table crop spans x=244–714 and y=659–933. All 2,403 pixels changed from
Review371 fall inside this crop. With no mask, the mean absolute RGB channel
delta from the concept decreased from 14.360471 to 14.321560 in the crop and
from 15.897998 to 15.894794 across the full image, on a 0–255 channel scale.
The concept and fixture differ in project names, values and chart contents.
These measurements describe the captured images and provide no parity score.

- [Concept, Review371, and candidate crop](../tmp/fidelity235/cost-project-table-refined/project-table-comparison.png)
- [Full candidate image](../tmp/fidelity235/cost-project-table-refined/cost.png)
- [Pixel measurements and image checksums](../tmp/fidelity235/cost-project-table-refined/project-image-metrics.json)

## Production browser replay

The Cost replay exercised all four English/Thai theme combinations against
the same web index. The production build and all 393 web unit tests passed.
All four capture pairs matched byte for byte. Twelve
scope and pricing-basis cases verified axis data and the recorded-value
display. The checks also exercised keyboard charts and responsive overflow.
[Replay report](../tmp/cost-project-table-refined-stable/verification.json)
