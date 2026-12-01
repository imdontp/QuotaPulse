# Desktop dashboard search alignment

The English dark header uses a 360 px search button at widths of 1536 px and above. The narrower plate brings the leading edge closer to the concept alongside the existing workspace, date, theme and language controls. A rounded-square theme-button trial increased the top-bar delta on all eight routes and was discarded.

The comparison uses the top 66 pixels of each English dark reference-viewport capture and Review308 as the baseline. The mean absolute RGB difference decreased on every route. Live moved from 11.91229 to 11.73664 and Overview from 10.63976 to 10.62257 on the 0–255 scale. All eight built captures repeated identically. Each pair in the visual sheet shows the reference above the built result, in the page order recorded in the measurements.

[Header image pairs](headers.png) and [measurements](comparison.json).

The production build and [shared-shell check](shared-shell.json) passed. The check covered 128 route inspections in 32 theme, locale and viewport combinations, including keyboard search and language/theme persistence.
