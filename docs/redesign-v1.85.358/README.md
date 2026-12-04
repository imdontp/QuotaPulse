# Live session query performance

Live selects and orders the page of session keys before computing token totals and distinct provider and model counts. It filters each query with the same usage scope and reads counts, page membership, aggregates, and call-minute details within one SQLite transaction.

On an isolated 50,000-record fixture with 500 sessions, all 49 complete daemon responses matched Review357. The comparison covered filtered and unfiltered scopes, both modes, page offsets, an empty result, and the full 500-row page. The canonical Live screenshot matched Review357 byte for byte at 1672 × 941. All 165 daemon tests passed with an isolated synthetic profile. [Measurements and hashes](verification.json)

| Mode | Median before | Median after | p95 before | p95 after |
| --- | ---: | ---: | ---: | ---: |
| All observed | 307 ms | 117 ms | 537 ms | 162 ms |
| Recent | 278 ms | 115 ms | 304 ms | 139 ms |

These measurements cover warm in-memory queries. An initial run without an isolated profile encountered an unclassified provider route in the optional local catalogue audit. That catalogue case remains open. Windows Review357 predates the query change.
