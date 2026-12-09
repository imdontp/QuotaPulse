import type { DB } from '../db/index.js';
import { vendorSqlCase } from '../util/vendor.js';
import { COST_COVERAGE_SQL, USAGE_GRAIN_SQL, usageWhere, type UsageScope } from './usage-scope.js';

export type CostBasis = 'api' | 'native';
export type CostBucket = 'auto' | 'hour' | 'day' | 'week';

type SessionCostRow = {
  sessionKey: number; nativeSessionId: string; project: string | null; harness: string; sourceName: string; lastObservedAt: number;
  amount: number; pricedCalls: number; pricedTokens: number; allCalls: number; allTokens: number; sessions: number;
  firstModel: string | null; lastModel: string | null; missingModel: number;
  firstProvider: string | null; lastProvider: string | null; missingProvider: number;
};

/** Read one monetary basis across the entire scope, including server-ranked sessions. */
export function costAnalysis(db: DB, scope: UsageScope, basis: CostBasis, bucket: CostBucket = 'auto', maxBuckets?: number, timeline: 'scope' | 'observed' = 'scope') {
  if (maxBuckets !== undefined && (!Number.isSafeInteger(maxBuckets) || maxBuckets < 1 || maxBuckets > 1000)) throw new Error('Expected max_buckets between 1 and 1000');
  const where = usageWhere(scope);
  const from = `FROM usage_event u JOIN source s ON s.id=u.source_id
    LEFT JOIN session sess ON sess.id=u.session_id WHERE ${where.sql}`;
  const qualifies = COST_COVERAGE_SQL[basis];
  const amount = `CASE WHEN ${qualifies} THEN u.cost_usd ELSE 0 END`;
  const calls = `CASE WHEN ${qualifies} THEN u.call_count ELSE 0 END`;
  const tokens = `CASE WHEN ${qualifies} THEN u.total_tokens ELSE 0 END`;
  const facts = `COALESCE(SUM(${amount}),0) AS amount,
    COALESCE(SUM(${calls}),0) AS pricedCalls,
    COALESCE(SUM(${tokens}),0) AS pricedTokens,
    COALESCE(SUM(u.call_count),0) AS allCalls,
    COALESCE(SUM(u.total_tokens),0) AS allTokens,
    COUNT(DISTINCT sess.id) AS sessions`;
  const vendor = vendorSqlCase('u.model', 'u.provider');
  return db.transaction(() => {
    const { firstObservedAt, ...totals } = db.prepare(`SELECT ${facts}, MIN(u.ts) AS firstObservedAt,
      COALESCE(SUM(CASE WHEN ${COST_COVERAGE_SQL.unpriced} THEN u.call_count ELSE 0 END),0) AS unknownCalls,
      COALESCE(SUM(CASE WHEN u.cost_source='estimated' AND u.cost_usd IS NOT NULL THEN u.call_count ELSE 0 END),0) AS estimatedCalls,
      COALESCE(SUM(CASE WHEN ${USAGE_GRAIN_SQL} <> 'call' THEN u.call_count ELSE 0 END),0) AS nonCallCalls,
      COALESCE(SUM(CASE WHEN ${COST_COVERAGE_SQL.cache_savings} THEN u.cost_cache_saving_usd ELSE 0 END),0) AS knownCacheSavingUsd,
      COALESCE(SUM(CASE WHEN ${COST_COVERAGE_SQL.cache_savings} THEN u.call_count ELSE 0 END),0) AS knownCacheSavingCalls
      ${from}`).get(where.params) as Record<string, unknown> & { firstObservedAt: number | null };
    const timelineRange = { from: timeline === 'observed' && scope.from === 0 ? firstObservedAt ?? scope.to : scope.from, to: scope.to };
    const span = timelineRange.to - timelineRange.from;
    const requestedBucketMs = bucket === 'auto'
      ? Math.max(60_000, Math.ceil(span / 30 / 60_000) * 60_000)
      : { hour: 3_600_000, day: 86_400_000, week: 7 * 86_400_000 }[bucket];
    // Aggregate complete adjacent intervals when callers opt into a bucket cap.
    const bucketMs = maxBuckets === undefined ? requestedBucketMs
      : requestedBucketMs * Math.max(1, Math.ceil(span / requestedBucketMs / maxBuckets));
    const points = db.prepare(`SELECT CAST((u.ts - @timelineFrom) / @bucketMs AS INTEGER) AS bin,
      ${facts} ${from} GROUP BY bin ORDER BY bin ASC`)
      .all({ ...where.params, timelineFrom: timelineRange.from, bucketMs }) as Array<{ bin: number; amount: number; pricedCalls: number; pricedTokens: number; allCalls: number; allTokens: number; sessions: number }>;
    const providers = db.prepare(`SELECT u.provider, ${facts} ${from}
      GROUP BY u.provider ORDER BY amount DESC, u.provider ASC`).all(where.params);
    // Vendor is derived from the exact model/provider pair. Compute it once per group.
    const models = db.prepare(`SELECT u.model, u.provider, ${vendor} AS vendor, ${facts} ${from}
      GROUP BY u.model, u.provider ORDER BY amount DESC, u.model ASC, u.provider ASC`).all(where.params);
    const projects = db.prepare(`SELECT sess.project AS project, ${facts} ${from}
      GROUP BY sess.project ORDER BY amount DESC, project ASC`).all(where.params);
    const sessionModel = `CASE WHEN ${qualifies} THEN NULLIF(u.model, '') END`;
    const sessionProvider = `CASE WHEN ${qualifies} THEN NULLIF(u.provider, '') END`;
    // Rank on the selected monetary basis, then calculate display facts for only the displayed sessions.
    const sessionRows = db.prepare(`WITH ranked AS MATERIALIZED (
      SELECT sess.id AS sessionKey, SUM(${amount}) AS amount, SUM(${calls}) AS pricedCalls,
        MAX(u.ts) AS lastObservedAt
      ${from} AND sess.id IS NOT NULL
      GROUP BY sess.id HAVING pricedCalls > 0
      ORDER BY amount DESC, lastObservedAt DESC, sess.id DESC LIMIT 10
    )
    SELECT ranked.sessionKey, sess.native_session_id AS nativeSessionId,
      sess.project, s.harness, s.display_name AS sourceName,
      ranked.lastObservedAt, ranked.amount, ranked.pricedCalls,
      MIN(${sessionModel}) AS firstModel, MAX(${sessionModel}) AS lastModel,
      MAX(CASE WHEN ${qualifies} AND NULLIF(u.model, '') IS NULL THEN 1 ELSE 0 END) AS missingModel,
      MIN(${sessionProvider}) AS firstProvider, MAX(${sessionProvider}) AS lastProvider,
      MAX(CASE WHEN ${qualifies} AND NULLIF(u.provider, '') IS NULL THEN 1 ELSE 0 END) AS missingProvider,
      COALESCE(SUM(${tokens}),0) AS pricedTokens, COALESCE(SUM(u.call_count),0) AS allCalls,
      COALESCE(SUM(u.total_tokens),0) AS allTokens, 1 AS sessions
    FROM ranked
    CROSS JOIN usage_event u ON u.session_id = ranked.sessionKey
    JOIN session sess ON sess.id = ranked.sessionKey
    JOIN source s ON s.id = u.source_id
    WHERE ${where.sql}
    GROUP BY ranked.sessionKey
    ORDER BY ranked.amount DESC, ranked.lastObservedAt DESC, ranked.sessionKey DESC`).all(where.params) as SessionCostRow[];
    const sessions = sessionRows.map(({ firstModel, lastModel, missingModel, firstProvider, lastProvider, missingProvider, ...row }) => ({
      ...row,
      pricedModel: firstModel !== lastModel ? { kind: 'mixed' as const }
        : firstModel && !missingModel ? { kind: 'single' as const, model: firstModel, provider: !missingProvider && firstProvider === lastProvider ? firstProvider : null }
        : { kind: 'unknown' as const },
    }));
    return {
      totals, providers, models, projects, sessions, bucket, bucketMs,
      ...(timeline === 'observed' ? { timelineRange } : {}),
      ...(maxBuckets === undefined ? {} : { resolution: { requestedBucketMs, maxBuckets } }),
      points: points.map(point => ({ start: timelineRange.from + point.bin * bucketMs,
        amount: point.amount, pricedCalls: point.pricedCalls, pricedTokens: point.pricedTokens,
        allCalls: point.allCalls, allTokens: point.allTokens })),
    };
  })();
}
