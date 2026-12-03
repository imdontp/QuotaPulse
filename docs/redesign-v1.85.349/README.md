# History cost column

The redesigned History table now presents the recorded amount followed by a short, localized cost basis. A priced zero retains its currency and basis. An unpriced record shows a dash and an explicit unpriced label. The full basis remains available to screen readers and in the tooltip.

The production web build and all 390 web tests passed. A compiled-daemon browser fixture verified five price cases each in English/USD and Thai/THB, including native, calculated, estimated, priced zero, and unpriced. The page stayed within the viewport at 390 pixels after anchoring the screen-reader label inside the table's scroll container. [Price checks](prices.json)

At 1672 × 941 the English dark fixture repeated byte for byte. The unmasked mean absolute RGB delta against the History concept decreased from 15.7015 to 15.2297 overall and from 23.1367 to 21.3359 in the table area, on a 0–255 scale. The History browser regression passed eight unmasked pairs across both languages and themes, with four pairs byte-identical. The detail flow stayed within the page at 390, 900, and 1280 pixels and restored focus on Escape in all four language/theme combinations. [History capture](history.png) · [Capture measurements](verification.json)

Windows Review346 predates this checkpoint. Visual acceptance remains open.
