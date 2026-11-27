# Overview quota reset alignment

The desktop dark quota rail aligns reset labels and values at the start of their reserved column. The base grid and quota data paths remain intact.

In the 1586 × 992 English dark reduced-motion fixture, mean absolute RGB difference on the 0–255 scale fell from 18.2318 to 18.0350 in the quota panel crop (1218, 66) to (1575, 476), and from 14.6702 to 14.6519 across the full viewport. Two candidate captures were byte-identical. The production web build and the Thai dark quota reset check at 1586 pixels passed.

A combined top-alignment trial measured 16.9418 in the crop and 15.0610 across the full viewport. Applying the same trial to the extracted Review295 assets reproduced those values, so the production change retains only the reset alignment.
