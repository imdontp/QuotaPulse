# Viewport-aligned History detail rail

The docked History detail rail now shares its top and bottom edges with the loading rail. Opening a disclosure keeps the frame fixed and scrolls content inside it. The narrow layout remains in normal document flow.

The production build and 390 web tests passed. The History browser regression passed eight unmasked capture pairs in Thai and English, dark and light. Five pairs were byte-identical. At 1280 × 720 two browser runs opened both disclosures, scrolled inside the docked rail to reach Copy, and restored focus to the selected row on Escape. [Short desktop checks](short-desktop.json)

At 1672 × 941 the English dark fixture repeated byte for byte. The 900 pixels changed from the previous checkpoint lie on the extended rail frame. The measured unmasked mean RGB delta against the concept decreased from 15.7047 to 15.7015 overall and 18.1115 to 18.0658 in the lower detail region on a 0–255 scale. [History capture](history.png) · [Capture measurements](verification.json)

Windows Review346 predates these History updates. Visual acceptance remains open.
