# Live session call sparklines

The Live table now shows recorded calls per minute beside the existing call count. A single query batches the displayed page and follows its filters. The chart spans the same recent time window as Live. It leaves minutes without records blank and excludes session aggregates and unknown-grain records. A recorded zero still appears. The existing count stays available when there is no minute series or the daemon predates this feature.

Daemon and web builds passed. All 752 repository tests passed (164 daemon, 390 web, 198 tray). The new regression covers same-minute totals, the 30-minute cutoff, future records, selected model, recorded zero, missing series and paging.

The four Thai and English dark/light browser modes matched exact call counts and minute points, including filtered results, aggregate rows and an older daemon response. They also verified one session request on initial load. The Live regression suite passed four unmasked repeat pairs, two byte-identical and two within recorded tolerance. [Browser checks](browser.json)

The English dark reference-size capture repeated byte-identically. The 250 changed pixels lie within the sparklines. The full-frame mean RGB channel difference against the concept moved from 16.3995 to 16.4111 on a 0–255 scale, including differences between recorded fixture data and the concept. [Live capture](live.png) · [Verification](verification.json)

A local, in-memory SQLite benchmark over 100,000 synthetic records, including 10,000 in the selected window, measured 23.72 ms before and 25.88 ms after for the median ten-session query. This measurement covers the database query in one fixture.

Windows Review341 predates this change. Overall concept acceptance remains open.
