# Session history from the Live usage feed

Live usage records now show the session key in a dedicated column. Activating a key opens History with the same half-open time range and the active provider, model and search filters. Records without a session show Unknown. The UI uses the session key already returned by the usage-events API.

The web build and all 390 web tests passed. Keyboard browser checks in both languages and themes confirmed that the link excludes a second source with the same native session name, out-of-range events and events filtered by provider or model. History returned exactly two fixture rows and three calls for the selected session. [Browser checks](browser.json)

The compiled Live regression passed four unmasked browser capture pairs. Two pairs matched byte for byte and two passed the recorded raster tolerance.

The English dark capture repeated byte-identically at 1672 × 941. The 13,852 changed pixels were confined to the feed. The session column aligns with the original concept's session placement. The unmasked whole-image RGB delta from the concept increased from 16.4238 to 16.5063 on a 0–255 scale, and the lower-content delta increased from 21.9081 to 22.1136. [Live capture](live.png) · [Capture measurements](verification.json)

Windows Review341 predates this update. Visual acceptance remains open.
