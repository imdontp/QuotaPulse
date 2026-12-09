/** Local production dashboard measurements over a generated, on-disk history. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium, type Request } from 'playwright';

const root = fileURLToPath(new URL('..', import.meta.url));
const runtime = resolve(process.env.QUOTAPULSE_REVIEW_ROOT ?? root);
const load = (name: string) => import(pathToFileURL(resolve(runtime, 'packages/daemon/dist', name)).href);
const { openDb } = await load('db/index.js');
const { buildServer } = await load('api/server.js');
const { Scheduler } = await load('ingest/scheduler.js');
const output = resolve(root, 'tmp/dashboard-profile');
mkdirSync(output, { recursive: true });
const evidence = mkdtempSync(resolve(output, 'run-'));
const dbPath = resolve(evidence, 'fixture.db');
const now = Date.now();
const db = openDb(dbPath);
const fixture = { sources: 4, projects: 36, sessions: 1800, recordsPerSession: 90, days: 180 };
const recordCount = fixture.sessions * fixture.recordsPerSession;
const source = db.prepare('INSERT INTO source(id,harness,profile,root_path,display_name,detected_at) VALUES(?,?,?,?,?,?)');
const session = db.prepare('INSERT INTO session(id,source_id,native_session_id,project,last_seen_at) VALUES(?,?,?,?,?)');
const event = db.prepare(`INSERT INTO usage_event(source_id,session_id,dedup_key,ts,model,provider,input_tokens,output_tokens,total_tokens,call_count,cost_usd,cost_source)
  VALUES(?,?,?,?,?,?,?,30,?,?,?,'computed')`);
const harnesses = ['codex', 'claude-code', 'hermes', 'opencode'];
const models = ['gpt-5', 'claude-3-7-sonnet', 'deepseek-chat', 'gpt-4o'];
const providers = ['openai', 'anthropic', 'openrouter', 'openai'];
db.transaction(() => {
  for (const [index, harness] of harnesses.entries()) source.run(index + 1, harness, 'synthetic', '/fixture', harness, now);
  for (let id = 1; id <= fixture.sessions; id++) {
    const owner = id % fixture.sources;
    const recent = id <= 12;
    const latest = now - (recent ? id * 30_000 : 600_000 + (id * 7_919_041) % (fixture.days * 86_400_000));
    session.run(id, owner + 1, `session-${id}`, `Project ${id % fixture.projects + 1}`, latest);
    for (let index = 0; index < fixture.recordsPerSession; index++) {
      const input = 60 + index, calls = 1 + index % 5;
      event.run(owner + 1, id, `${id}-${index}`, latest - index * 60_000, models[owner], providers[owner], input, input + 30, calls, calls / 1000);
    }
  }
})();
db.pragma('wal_checkpoint(TRUNCATE)');
const scheduler = new Scheduler(db, [], { pollMs: 1_000_000, detectMs: 1_000_000 });
const webRoot = resolve(runtime, 'packages/web/dist');
const token = 'dashboard-profile-fixture';
const daemon = buildServer(db, scheduler, { token, port: 0, webRoot });
const serverSamples: Array<{ path: string; range: string | null; view: string | null; status: number; ms: number }> = [];
daemon.addHook('onResponse', async (request, reply) => {
  const url = new URL(request.url, 'http://127.0.0.1');
  const path = url.pathname;
  if (path.startsWith('/api/') && path !== '/api/events/stream') {
    const range = url.searchParams.get('range') ?? (url.searchParams.get('from') === '0' ? 'from epoch' : null);
    serverSamples.push({ path, range, view: url.searchParams.get('view'), status: reply.statusCode, ms: reply.elapsedTime });
  }
});
const listeners = () => ({ data: scheduler.listenerCount('data'), settings: scheduler.listenerCount('settings') });
const routes = [
  ['overview', '.qp-metrics strong'], ['live', '.qp-live-chart'], ['projects', '.qp-project-cards[tabindex]'],
  ['models', '.qp-model-summary [data-history]'], ['history', '[data-testid=history-total-tokens]'],
  ['alerts', '.qp-alert-summary [data-summary]'], ['providers', '.qp-provider-grid [data-provider-motion-owner]'],
  ['cost', '.qp-cost-summary:not(.qp-cost-initial-summary-grid)'], ['settings', 'main input'],
] as const;
const observations: unknown[] = [];
const errors: string[] = [];
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
try {
  const origin = await daemon.listen({ host: '127.0.0.1', port: 0 });
  const baseline = listeners();
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const context = await browser.newContext({ viewport: { width: 1672, height: 941 }, timezoneId: 'Asia/Bangkok' });
  await context.addInitScript(auth => {
    (window as unknown as { __QUOTAPULSE_TOKEN__: string }).__QUOTAPULSE_TOKEN__ = auth;
    localStorage.setItem('quotapulse-prefs', JSON.stringify({ lang: 'en', currency: 'USD', rate: 1, hiddenSubscriptions: [] }));
    localStorage.setItem('quotapulse-theme', 'dark');
    const state = { active: 0, peak: 0, created: 0 };
    Object.defineProperty(window, 'dashboardProfileStreams', { value: state });
    window.EventSource = class extends EventSource {
      private held = true;
      constructor(url: string | URL, options?: EventSourceInit) {
        super(url, options);
        state.created++;
        state.active++;
        state.peak = Math.max(state.active, state.peak);
      }
      override close() {
        if (this.held) {
          this.held = false;
          state.active--;
        }
        super.close();
      }
    };
  }, token);
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  const cdp = await context.newCDPSession(page);
  await cdp.send('Performance.enable');
  const counters = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(({ name, value }) => [name, value]));
  const pending = new Set<Request>();
  let streams = 0;
  const streamFailures: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    const { pathname } = new URL(request.url());
    if (pathname === '/api/events/stream') streams++;
    else if (pathname.startsWith('/api/')) pending.add(request);
  });
  page.on('requestfinished', request => pending.delete(request));
  page.on('requestfailed', request => {
    pending.delete(request);
    if (new URL(request.url()).pathname === '/api/events/stream') streamFailures.push(request.failure()?.errorText ?? 'unknown');
  });
  await page.route('**/*', route => {
    const request = route.request(), url = new URL(request.url());
    const read = ['GET', 'HEAD'].includes(request.method()) || request.method() === 'POST' && url.pathname === '/api/model-row-trends';
    if (url.origin === origin && read) return route.continue();
    errors.push(`Unexpected request ${request.method()} ${url.origin}${url.pathname}`);
    return route.abort();
  });

  for (const pass of ['initial', 'revisit']) {
    for (const [route, selector] of routes) {
      const scope = ['projects', 'models', 'history', 'cost'].includes(route) ? '?range=all' : '';
      const hash = `#${route}${scope}`;
      const first = pass === 'initial' && route === 'overview';
      const before = await counters();
      const firstApi = serverSamples.length;
      if (!first) await page.evaluate(() => performance.clearResourceTimings());
      const started = performance.now();
      if (first) await page.goto(origin + '/' + hash, { waitUntil: 'domcontentloaded' });
      else await page.evaluate(hash => { location.hash = hash; }, hash);
      const panel = page.getByTestId(`production-${route}`);
      await panel.locator(selector).first().waitFor();
      const readyMs = performance.now() - started;
      const deadline = performance.now() + 20_000;
      let idle = 0;
      while (idle < 4) {
        assert.ok(performance.now() < deadline, `${route} requests did not settle`);
        await delay(50);
        idle = pending.size === 0 ? idle + 1 : 0;
      }
      assert.deepEqual(listeners(), { data: baseline.data + 1, settings: baseline.settings + 1 });
      const browserStreams = await page.evaluate(() => (window as unknown as { dashboardProfileStreams: { active: number; peak: number; created: number } }).dashboardProfileStreams);
      assert.equal(browserStreams.active, 1, route);
      assert.equal(browserStreams.peak, 1, route);
      const after = await counters();
      const paint = await page.evaluate(() => ({
        entries: performance.getEntriesByType('paint').map(entry => ({ name: entry.name, startTime: entry.startTime })),
        assets: performance.getEntriesByType('resource').map(entry => {
          const resource = entry as PerformanceResourceTiming;
          return { path: new URL(resource.name).pathname, bytes: resource.decodedBodySize };
        }),
        tableRows: document.querySelectorAll('main table tbody tr').length,
        chartNodes: document.querySelectorAll('main svg').length,
      }));
      const api = serverSamples.slice(firstApi);
      assert.ok(api.every(sample => sample.status < 400), JSON.stringify({ route, api }));
      observations.push({
        pass, route, hash: await page.evaluate(() => location.hash), readyMs, browserStreams, streamRequests: streams,
        api, paint,
        cdp: Object.fromEntries(['TaskDuration', 'ScriptDuration', 'LayoutDuration', 'RecalcStyleDuration', 'LayoutCount', 'RecalcStyleCount'].map(name => [name, after[name] - before[name]])),
        nodes: after.Nodes, heapBytes: after.JSHeapUsedSize,
      });
      console.log(`${pass} ${route}: ${readyMs.toFixed(0)} ms, ${api.length} API reads`);
    }
  }
  assert.equal(await page.evaluate(() => performance.getEntriesByType('navigation').length), 1);
  await page.close();
  const closeDeadline = performance.now() + 5_000;
  while (JSON.stringify(listeners()) !== JSON.stringify(baseline)) {
    assert.ok(performance.now() < closeDeadline, 'SSE listeners did not return to baseline');
    await delay(50);
  }
  assert.deepEqual(errors, []);
  const extent = db.prepare('SELECT MIN(ts) AS first, MAX(ts) AS last, COUNT(*) AS records FROM usage_event').get() as { first: number; last: number; records: number };
  assert.equal(extent.records, recordCount);
  const result = {
    status: 'observed', runtime, browser: browser.version(), node: process.version, platform: process.platform,
    cpu: cpus()[0]?.model, logicalCpus: cpus().length,
    webIndexSha256: createHash('sha256').update(readFileSync(resolve(webRoot, 'index.html'))).digest('hex'),
    fixture: { ...fixture, recordCount, extentDays: (extent.last - extent.first) / 86_400_000, databaseBytes: statSync(dbPath).size }, observations,
    streams, streamFailures, baseline, afterClose: listeners(), limits: 'Single machine and Chromium. Headless foreground route observations; native visibility and animation use separate checks.',
  };
  writeFileSync(resolve(evidence, 'verification.json'), JSON.stringify(result, null, 2) + '\n');
  console.log(`Profile observations: ${evidence}`);
} finally {
  await browser?.close();
  await daemon.close();
  db.close();
}
