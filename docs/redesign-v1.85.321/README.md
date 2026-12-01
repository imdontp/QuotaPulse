# History summary query performance

Timeline and effort queries skip the session lookup when the filter only reads usage events and source metadata. Project, unassigned-project and search filters still read the joined session. The totals query still counts distinct joined sessions. All three queries still run inside the same transaction.

The benchmark compared the compiled Review318 and candidate modules against the same in-memory SQLite database with 200,000 events, 500 sessions, and both missing sessions and missing projects. Every response matched exactly, including totals, buckets, effort and range. Each median comes from seven alternating runs per module after capturing the plans.

| Scope | Matching records | Review318 median | Candidate median |
| --- | ---: | ---: | ---: |
| All time | 200,000 | 995.94 ms | 915.64 ms |
| One source | 200,000 | 1033.07 ms | 899.46 ms |
| One project | 8,903 | 67.86 ms | 63.39 ms |
| Missing project | 23,871 | 585.20 ms | 595.25 ms |
| Search | 42,968 | 1174.58 ms | 1219.55 ms |
| Empty interval | 0 | 0.30 ms | 0.27 ms |

EXPLAIN QUERY PLAN confirms that both grouping queries omit the session lookup for all-time, source and empty-interval requests. The filters that read session metadata retain the lookup and showed no consistent improvement. Results measure the summary function with synthetic data. They do not establish latency for a packaged Windows build, a real account, or the full History screen.

The daemon test suite passed all 160 tests. Build the candidate daemon with npm run build --workspace @quotapulse/daemon. Set QUOTAPULSE_BENCH_BUNDLE to a verified extracted Review318, then run node --import tsx docs/redesign-v1.85.321/history321-benchmark.mts from the worktree. Results are written to tmp/history321/performance.json.

[Raw timings and SQLite query plans](performance.json)
