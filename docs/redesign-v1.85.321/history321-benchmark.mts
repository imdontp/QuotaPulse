import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';

const installed = process.env.QUOTAPULSE_BENCH_BUNDLE;
assert.ok(installed);
const modulePath = 'packages/daemon/dist/api/history-summary.js';
const beforePath = resolve(installed, modulePath);
const afterPath = resolve(modulePath);
const load = (path: string) => import(pathToFileURL(path).href);
const before = (await load(beforePath)).historySummary;
const after = (await load(afterPath)).historySummary;
const { openDb } = await load(resolve('packages/daemon/dist/db/index.js'));
const sha = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');
const db = openDb(':memory:');
const count = 200_000, day = 86_400_000, to = Date.UTC(2026, 10, 24);
const start = to - 90 * day, step = Math.floor(89 * day / count);
const scopes = [
  { name: 'all', scope: { from: 0, to } },
  { name: 'source', scope: { from: start, to, sourceId: 1 } },
  { name: 'project', scope: { from: start, to, project: 'Project 1' } },
  { name: 'missing project', scope: { from: start, to, projectMissing: true } },
  { name: 'search', scope: { from: start, to, q: 'Session-4' } },
  { name: 'empty', scope: { from: to, to: to+day } },
];
try {
  db.exec("INSERT INTO source(id,harness,profile,root_path,display_name,detected_at) VALUES(1,'codex','synthetic','/synthetic/nonexistent','Benchmark fixture',0)");
  const session = db.prepare('INSERT INTO session(id,source_id,native_session_id,project,last_seen_at) VALUES(?,1,?,?,?)');
  const insert = db.prepare("INSERT INTO usage_event(source_id,session_id,dedup_key,ts,model,provider,input_tokens,output_tokens,total_tokens,call_count,effort) VALUES(1,?,?,?,?,?,700,300,1000,1,?)");
  db.transaction(() => {
    for (let id = 1; id <= 500; id++) session.run(id, 'Session-'+id, id%11 === 0 ? null : 'Project '+id%20, to);
    for (let index = 0; index < count; index++) insert.run(index%31 === 0 ? null : index%500+1, 'fixture-'+index, start+step*index, 'model-'+index%7, index%2?'openai':'anthropic', index%3===0?'high':index%3===1?'medium':null);
  })();
  const samples = [];
  const originalPrepare = db.prepare.bind(db);
  function queryPlans(summary: typeof before, scope: object) {
    const plans: unknown[] = [];
    db.prepare = (sql: string) => {
      const statement = originalPrepare(sql);
      const all = statement.all.bind(statement);
      if (sql.includes('GROUP BY')) statement.all = (params: object) => {
        plans.push({ grouping: sql.includes('GROUP BY at') ? 'timeline' : 'effort', plan: originalPrepare('EXPLAIN QUERY PLAN '+sql).all(params) });
        return all(params);
      };
      return statement;
    };
    try { summary(db, scope, 'observed'); } finally { db.prepare = originalPrepare; }
    return plans;
  }
  for (const {name,scope} of scopes) {
    const expected = before(db,scope,'observed');
    assert.deepEqual(after(db,scope,'observed'),expected,name);
    const plans = { before: queryPlans(before,scope), after: queryPlans(after,scope) };
    const timings = { before: [] as number[], after: [] as number[] };
    const orders = [['before','after'],['after','before']] as const;
    for (let run=0;run<7;run++) for (const label of orders[run%2]) {
      const begin=performance.now();
      const result=(label==='before'?before:after)(db,scope,'observed');
      timings[label].push(performance.now()-begin);
      assert.deepEqual(result,expected,name);
    }
    samples.push({name,records:expected.totals.records,timings,plans});
    console.log(name,expected.totals.records,'reconciled');
  }
  mkdirSync('tmp/history321',{recursive:true});
  writeFileSync('tmp/history321/performance.json',JSON.stringify({rows:count,baselineSha256:sha(beforePath),candidateSha256:sha(afterPath),sameDatabase:true,order:'seven alternating paired runs per scope',samples},null,2)+'\n');
} finally { db.close(); }
