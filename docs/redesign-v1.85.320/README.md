# History range lookup performance

History waits for the daemon's normalized reporting period before requesting the record page and summary. The range-only API option returns that same period using the existing resolver and skips aggregate queries. The default response remains the full usage snapshot. Older daemons can return the full response because History reads only its range field.

| Synthetic records | Full usage, candidate HTTP median | Range only, candidate HTTP median | History ready, Review318 | History ready, candidate |
| ---: | ---: | ---: | ---: | ---: |
| 20,000 | 53.34 ms | 1.53 ms | 669.22 ms | 691.69 ms |
| 200,000 | 1221.99 ms | 2.48 ms | 5413.50 ms | 4566.58 ms |

The loop measured five HTTP runs after warm-up and three fresh Chromium contexts per dataset and build. The 200,000-record HTTP response fell from 1,726 to 96 bytes. The candidate ran both HTTP modes against the same instance. Review318 and the candidate browser runs were sequential with uncontrolled host load. The large fixture benefited in this run. The small fixture did not show a faster median. Every history summary reconciled the expected token total and record counts, and the browser displayed exactly 50 rows.

The daemon and web production builds and ten targeted tests passed. The compiled History capture repeated identically. Its differences from Review318 were limited to 418 pixels in the record-kind select text.

To reproduce, run node --import tsx docs/redesign-v1.85.320/history320-benchmark.mts from the worktree. Set QUOTAPULSE_BENCH_BUNDLE to the directory of a verified extracted Review318 for the baseline and to the worktree root with compiled daemon and web for the candidate. The harness creates in-memory synthetic profiles and uses loopback only.

[Review318 samples](baseline.json), [candidate samples](candidate.json) and [capture receipt](capture.json).
