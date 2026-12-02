# Cost provider labels and model table

Cost shows canonical display names for known providers, keeps the recorded identities in tooltips and History links, and labels missing and empty model/provider values separately. The provider legend keeps a null provider distinct from the literal string "null". The model table uses the reference column positions at desktop widths and shows a concise header for the selected API or native cost basis.

The English dark reference-size fixture capture repeats byte-identically at 1672 × 941. The full unmasked mean RGB difference from the concept moved from 16.34817 to 16.11154 on a 0–255 scale. In the models provider column it moved from 26.68873 to 19.37319. The provider legend region moved from 26.38863 to 26.70359. These measurements include fixture and approved content differences.

The production web build and 385 web tests passed. Browser checks used actual Cost API responses from synthetic SQLite records under both bases. The four theme/language combinations checked known, missing, empty, literal "null", and case-distinct stored identities, exact History filters and layout at 390, 900, 1280 and 1672 px. The Cost capture suite repeated byte-identically in all four combinations. [Repeat checks](stable-captures.json)

[Concept](../redesign-v1.85.156/refs/cost.png) · [Candidate](cost.png) · [Measurements and identity checks](verification.json)

The [full-dashboard replay](dashboard-replay-357393f.json) finished with 40 passing capture pairs, 27 byte-identical and 13 within the existing unmasked raster tolerance. It verifies the earlier build at commit 357393f. The Cost changes came after Review335, which remains the Windows review ZIP. The monthly API projection still requires complete and fresh month-to-date call-grain coverage.
