# Live minute matrix palette

The production dark matrix uses a cool navy fill for unrecorded minutes, matching its legend. Recorded minutes use a vertical gradient driven by the same actual intensity. Observed zero retains its outline and partial bins retain their dotted marker.

At 1672 × 941 with the English dark reduced-motion fixture, the mean absolute RGB difference on the 0–255 scale decreased from 31.6610 to 31.2738 in the right matrix crop (1296, 425) to (1663, 892), and from 16.9171 to 16.8750 across the full viewport. The changed pixels were inside the matrix. Both candidate captures matched. The web build, all four minute-data tests, and the compiled Live minute motion check passed with the synthetic API/SSE fixture.

The strip uses the observed minutes of the selected window. Empty minutes carry no invented values. See the [candidate](live.png), [capture receipt](verification.json) and [motion checks](motion.json).
