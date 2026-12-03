# Providers comparison and owner details

The quota comparison and reader health panels now follow the account cards directly. The owner inspector sits below them, so opening it leaves the chart at the same document position. Activating an account card, chart label or excluded owner focuses the inspector summary. Escape closes it and returns focus to the button that opened it. Wide layouts fit long chart labels on one line and retain the full name for assistive technology and pointer hover.

In the eight-owner fixture at 1672 × 941, the chart moved from y=838–1001 to y=792–913. The denser layout uses a 76-pixel plotting area with the grid still spaced in 25 percentage point intervals. All six values, including the published zero, stayed the same. The reader table continues below the first viewport. [Eight-owner fixture](providers-dense.png)

Both final English dark screenshots repeated byte for byte. The unmasked mean absolute RGB delta against the concept moved from 16.07363 to 15.95966 for the standard fixture and from 17.40571 to 17.47535 for the eight-owner fixture on a 0–255 scale. The dense layout fits the chart in frame and still differs from the concept in account count, recorded readings and layout. [Standard fixture](providers.png) · [Build hashes, measurements and geometry](verification.json)

TypeScript, the production build, all 391 web tests and the legacy UI suite passed. The Providers regression passed four capture pairs across Thai and English in both themes, with two byte-identical pairs and the others within the unmasked raster tolerance. It also verified keyboard opening and Escape focus restoration, chart position after inspection, zero and unavailable readings, and 390, 900 and 1280-pixel layouts.

All 11 Providers stages in the compiled browser motion suite passed at normal playback, including reduced motion and skipping offscreen detail. The suite later failed on a 180 ms frame-sampling assertion for Runtime, which remains unverified in this run.

Windows Review352 predates this update. Visual acceptance remains open.
