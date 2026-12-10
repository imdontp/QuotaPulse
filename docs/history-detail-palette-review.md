# History record detail review

The selected-record rail uses the darker navy surface of the concept and
groups the observed identity and token facts with tighter spacing. The
record time uses the reader’s locale, a short month name and a 24-hour
clock. It keeps the recorded epoch and the local time zone. The History
table keeps its compact timestamp format. The rail displays the same
allowlisted metadata, pricing details and related-record actions.

The English dark comparison uses the same 1672 × 941 viewport, clock,
synthetic fixture and Review370 daemon for both renders. The baseline
serves the web assets from the extracted ZIP. The candidate serves the
compiled web build. Each capture repeated byte for byte.

| Rectangle (left, top, right, bottom) | Review370 to concept | Candidate to concept |
| --- | ---: | ---: |
| Full frame (0, 0, 1672, 941) | 15.212390 | 14.876449 |
| Selected-record rail (1373, 60, 1663, 927) | 16.428098 | 14.325910 |
| Identity and token area (1392, 111, 1657, 591) | 15.746295 | 13.718056 |

The comparison uses unmasked mean absolute RGB channel error on the 0–255
scale. Of 211,280 changed pixels, 211,278 were within the rail rectangle.
The concept’s prompt, response and raw event sections remain outside the
approved History data contract. Event content in the capture comes from
the fixture. Overall History concept acceptance remains open.

- [Reference, baseline and candidate rail](../tmp/history371-rail-comparison.png)
- [Review370 capture provenance](../tmp/fidelity235/history371-baseline/verification.json)
- [Candidate capture provenance](../tmp/fidelity235/history371-candidate/verification.json)

## Verification

The web production build passed. The standard History run completed all
eight unmasked capture pairs. Seven passed. The Thai light rail differed
at 108 pixels by at most three channel levels, above the 78-pixel count
limit for this frame. The same 108 coordinates and RGB values occurred in
the Review369 History-first replay, with the baseline and repeat values
swapped. The time assertion verified the displayed date and original ISO
timestamp against the API data across all four language/theme combinations.
[Browser evidence](history-detail-palette-verification.json)

In the three Thai light repetitions, the default renderer passed twice and
a single raster thread passed three times. The subsequent full History run
with one raster thread still failed one of eight pairs. The renderer change
did not clear the complete History gate, so the standard renderer settings
and established tolerance are retained.

The compiled compatibility run passed all sixteen language, theme and
viewport combinations across nine routes. History's keyboard focus,
pagination, safe clipboard copy and filtered export checks passed.
The eight English dark captures each repeated byte for byte. Compared
with Review370 recaptured in the same Chromium version, the intended
differences appear in History and Providers. Cost, Live, Projects and
Alerts were byte-identical. The remaining differences were confined to
the Overview globe and one pixel in Models.

Two additional History runs disabled partial raster and retained the
existing unmasked tolerance and independent browser launches. Each run
returned eight byte-identical pairs. The full Review370 experiment is
running against the same ZIP that recorded the earlier failure. These
runs document a reproducible focused result while the dashboard-wide
repeatability check remains open.
