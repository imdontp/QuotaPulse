import type { DB } from '../db/index.js';
import { vendorSqlCase } from '../util/vendor.js';
import { usageWhere, USAGE_GRAIN_SQL, type UsageScope } from './usage-scope.js';

export type LiveSessionMode = 'recent' | 'all';
const RECENT_MS = 5 * 60_000;
const CALL_TREND_MS = 30 * 60_000;
interface CallMinute { at: number; calls: number }

/** Session metadata and counts over recorded usage; last_seen_at is the source timestamp. */
export function liveSessions(db: DB, scope: UsageScope, now: number, mode: LiveSessionMode, pagination: { limit: number; offset: number }) {
  const where = usageWhere(scope);
  const scopedRows = `FROM usage_event u JOIN source s ON s.id=u.source_id
    JOIN session sess ON sess.id=u.session_id WHERE ${where.sql}`;
  const sessionFields = `SELECT sess.id AS sessionKey, sess.native_session_id AS nativeSessionId,
    sess.project, sess.cwd, sess.git_branch AS gitBranch, sess.last_seen_at AS lastSeenAt,
    s.harness, s.display_name AS sourceName,
    COUNT(*) AS records, COALESCE(SUM(u.call_count),0) AS calls,
    COALESCE(SUM(u.total_tokens),0) AS tokens,
    COALESCE(SUM(u.input_tokens + u.cached_input_tokens + u.cache_write_tokens),0) AS inputTokens,
    COALESCE(SUM(u.output_tokens),0) AS outputTokens,
    COUNT(DISTINCT u.provider) AS providerCount,
    COUNT(*)-COUNT(u.provider) AS unknownProviderRecords,
    CASE WHEN COUNT(DISTINCT u.provider)=1 THEN MAX(u.provider) END AS provider,
    COUNT(DISTINCT u.model) AS modelCount,
    COUNT(*)-COUNT(u.model) AS unknownModelRecords,
    CASE WHEN COUNT(DISTINCT u.model)=1 THEN MAX(u.model) END AS model,
    MAX(u.ts) AS lastObservedAt`;
  const recent = 'lastSeenAt BETWEEN @recentFrom AND @now';
  const params = { ...where.params, recentFrom: now - RECENT_MS, now };
  return db.transaction(() => {
    const counts = db.prepare(`SELECT COUNT(*) AS allCount,
      COALESCE(SUM(CASE WHEN ${recent} THEN 1 ELSE 0 END),0) AS recentCount FROM (
        SELECT sess.last_seen_at AS lastSeenAt ${scopedRows} GROUP BY sess.id
      )`)
      .get(params) as { allCount: number; recentCount: number };
    // Choose the page using only session membership and ordering. Calculate token
    // and distinct-provider aggregates for the returned keys inside the same snapshot.
    const page = db.prepare(`SELECT sess.id AS sessionKey, MAX(u.ts) AS lastObservedAt ${scopedRows}
      ${mode === 'recent' ? 'AND sess.last_seen_at BETWEEN @recentFrom AND @now' : ''}
      GROUP BY sess.id ORDER BY lastObservedAt DESC, sessionKey DESC LIMIT @limit OFFSET @offset`)
      .all({ ...(mode === 'recent' ? params : where.params), ...pagination }) as Array<{ sessionKey: number }>;
    const total = mode === 'recent' ? counts.recentCount : counts.allCount;
    if (!page.length) return { mode, rows: [], ...counts, total, ...pagination };
    const sessionParams: Record<string, number> = {};
    const placeholders = page.map(({ sessionKey }, index) => {
      const name = `session${index}`;
      sessionParams[name] = sessionKey;
      return `@${name}`;
    }).join(',');
    const rows = db.prepare(`${sessionFields} ${scopedRows} AND u.session_id IN (${placeholders})
      GROUP BY sess.id ORDER BY lastObservedAt DESC, sessionKey DESC`)
      .all({ ...where.params, ...sessionParams }) as Array<{ sessionKey: number; model: string | null; modelCount: number }>;
    // Resolve only the returned page, using the same scoped model/provider pairs
    // as the session aggregates. Conflicting or unknown classifications stay unknown.
    const vendorSets = new Map<number, Set<string>>();
    const callMinutes = new Map<number, CallMinute[]>();
    const pairs = db.prepare(`SELECT u.session_id AS sessionKey, ${vendorSqlCase('u.model', 'u.provider')} AS vendor
      ${scopedRows} AND u.session_id IN (${placeholders}) AND u.model IS NOT NULL AND TRIM(u.model) <> ''
      GROUP BY u.session_id, u.model, u.provider`).all({ ...where.params, ...sessionParams }) as Array<{ sessionKey: number; vendor: string }>;
    const to = Math.min(scope.to, now + 1);
    const from = Math.max(scope.from, to - CALL_TREND_MS - 1);
    const minutes = db.prepare(`SELECT u.session_id AS sessionKey, CAST(u.ts / 60000 AS INTEGER) * 60000 AS at,
      SUM(u.call_count) AS calls
      ${scopedRows} AND u.session_id IN (${placeholders}) AND (${USAGE_GRAIN_SQL})='call'
      GROUP BY u.session_id, at ORDER BY at ASC`).all({ ...where.params, from, to, ...sessionParams }) as Array<CallMinute & { sessionKey: number }>;
    for (const { sessionKey, at, calls } of minutes) {
      const series = callMinutes.get(sessionKey) ?? [];
      series.push({ at, calls });
      callMinutes.set(sessionKey, series);
    }
    for (const pair of pairs) {
      const vendors = vendorSets.get(pair.sessionKey) ?? new Set<string>();
      vendors.add(pair.vendor); vendorSets.set(pair.sessionKey, vendors);
    }
    const decorated = rows.map(row => {
      const vendors = vendorSets.get(row.sessionKey);
      return { ...row, callMinutes: callMinutes.get(row.sessionKey) ?? [], modelVendor: row.model && row.modelCount === 1 && vendors?.size === 1 ? [...vendors][0] : 'unknown' };
    });
    return { mode, rows: decorated, ...counts, total, ...pagination };
  })();
}
