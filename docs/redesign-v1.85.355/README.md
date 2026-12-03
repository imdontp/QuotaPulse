# Providers comparison and single-window cards

The comparison count opens a keyboard-accessible list of excluded quota owners and the reason for each exclusion. Its owner buttons open the existing local inspector. Provider cards and comparisons use the same availability checks for missing percentages, expired windows, and invalid or future timestamps. A published zero remains a valid reading. No provider or quota entry was added to production.

Single-window cards use less vertical space and preserve the source, reading and Manage action. In the isolated eight-owner fixture, the four one-window cards went from 360 pixels to 187 pixels tall at 1672 × 941. The comparison starts at y=838, up from y=1011, so it begins in the initial viewport. Its lower content still extends below the viewport. The six observed bar values and the zero reading stayed the same. [Eight-owner fixture](providers-dense.png) · [Geometry, hashes and visual measurements](verification.json)

The unmasked whole-image RGB mean absolute delta against the concept moved from 16.0654 to 16.0736 for the standard fixture and from 15.3184 to 17.4057 for the dense fixture, on a 0–255 scale. The dense result brings the recorded comparison and health panels into the frame while the layouts and chart facts still differ from the concept. Both final English dark fixtures repeated byte for byte. [Standard fixture](providers.png)

TypeScript, the production web build, 391 web tests, and the legacy browser compatibility suite passed. All four Providers regression capture pairs in Thai and English and dark and light passed within the existing unmasked raster tolerance. The regression verified keyboard access to excluded owners, missing, expired and future values, a real zero, narrow layouts, and dense account layouts.

Windows Review352 predates this update. Visual acceptance remains open.
