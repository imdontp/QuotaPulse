# Quota reading timestamp verification

Overview, Providers, and Alerts use only quota values observed and confirmed by the snapshot time. If a source publishes a future-dated reading, the latest eligible reading for that origin remains available. Future-only readings retain their source identity and show unknown freshness without presenting a quota percentage. History, projections, and newly recorded threshold alerts also exclude future-dated samples. Stored alert history is preserved.

- `npm run build --workspace @quotapulse/daemon --workspace @quotapulse/web` passed.
- `npm test` passed 744 tests across daemon, web, and tray.
- [Fixture captures](captures.json) show zero changed pixels against the previous application captures on Overview, Alerts, and Providers at the reference viewport sizes. Repeated captures were byte-identical.
- [Reader health checks](reader-health-checks.json) exercised Thai and English, dark and light, and widths of 390, 900, 1280, and 1672 pixels with synthetic reader records.
- [Query benchmark](performance.json) measured `latestLimits` and result materialization on 100,000 synthetic rows. Median query time over 11 alternating pairs was 28.81 ms before and 29.70 ms after.

These checks use the source build and synthetic fixtures. Windows Review329 predates this change.
