import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { buildServer } from '../packages/daemon/src/api/server.js';
import { openDb } from '../packages/daemon/src/db/index.js';
import { Scheduler } from '../packages/daemon/src/ingest/scheduler.js';
import { en } from '../packages/web/src/i18n/en.js';
import { th } from '../packages/web/src/i18n/th.js';

const webRoot = resolve(process.argv[2] ?? 'packages/web/dist');
const token = 'providers-empty-test';
const db = openDb(':memory:');
const scheduler = new Scheduler(db, [], { pollMs: 1_000_000, detectMs: 1_000_000 });
const daemon = buildServer(db, scheduler, { token, port: 0, webRoot });
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;

try {
  const address = await daemon.listen({ host: '127.0.0.1', port: 0 });
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  for (const lang of ['en', 'th'] as const) for (const theme of ['light', 'dark']) for (const width of [390, 1672]) {
    const labels = lang === 'th' ? th : en;
    const page = await browser.newPage({ viewport: { width, height: 941 }, reducedMotion: 'reduce' });
    const browserErrors: string[] = [];
    page.on('pageerror', error => browserErrors.push(String(error)));
    await page.addInitScript(({ lang, theme, token }) => {
      Object.assign(window, { __QUOTAPULSE_TOKEN__: token });
      localStorage.setItem('quotapulse-prefs', JSON.stringify({ lang, currency: 'USD', rate: 1, hiddenSubscriptions: [] }));
      localStorage.setItem('quotapulse-theme', theme);
    }, { lang, theme, token });
    await page.goto(`${address}/#providers?section=quotas`);
    const emptyReaders = page.locator('.qp-provider-reader-empty');
    const comparison = page.locator('#provider-quotas');
    const health = page.locator('.qp-provider-health');
    try {
      await emptyReaders.waitFor({ timeout: 15_000 });
    } catch (error) {
      throw new Error(`Providers failed to settle at ${page.url()}: ${await page.locator('body').innerText()}\n${browserErrors.join('\n')}`, { cause: error });
    }
    assert.equal(await emptyReaders.innerText(), labels['redesign.providerNoReaders']);
    assert.ok(await comparison.getByText(labels['redesign.providerNoComparison'], { exact: true }).isVisible());
    assert.equal(await health.getByRole('heading').innerText(), labels['redesign.providerReaderHealth']);
    assert.ok(await page.locator('.qp-provider-card').count() > 0, 'The API catalog provides waiting/inactive subscription entries');
    assert.equal(await page.locator('.qp-provider-card[data-has-quota=true], .qp-provider-comparison-chart, .qp-provider-table, .qp-provider-health-summary').count(), 0);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(browserErrors, []);
    await page.getByRole('link', { name: labels['redesign.providerDiagnostics'], exact: true }).focus();
    await page.keyboard.press('Enter');
    await page.waitForURL(url => url.hash === '#settings?section=diagnostics');
    await page.context().close();
    console.log(`Providers empty state and keyboard diagnostics passed: ${lang}/${theme}/${width}`);
  }

  // Exercise the web contract for an API catalog that supplies no prelisted subscriptions.
  const noOwners = await browser.newPage({ reducedMotion: 'reduce' });
  await noOwners.route('**/api/overview', async route => {
    const response = await route.fetch();
    const overview = await response.json();
    await route.fulfill({ response, json: { ...overview, subscriptions: [] } });
  });
  await noOwners.goto(`${address}/#providers?section=quotas`);
  await noOwners.locator('.qp-provider-account-empty').waitFor();
  assert.ok(await noOwners.locator('#provider-quotas').isVisible());
  assert.ok(await noOwners.locator('.qp-provider-reader-empty').isVisible());
  assert.equal(await noOwners.locator('.qp-provider-card, .qp-provider-exclusions').count(), 0);
  await noOwners.context().close();

  const now = Date.now();
  db.prepare(`INSERT INTO source(id,harness,profile,root_path,display_name,detected_at)
    VALUES (1,'codex','fixture','/synthetic/nonexistent','Codex fixture',?)`).run(now);
  db.prepare(`INSERT INTO limit_sample(source_id,window_kind,used_percent,resets_at,observed_at,last_seen_at,source_fetched_at,origin)
    VALUES (1,'monthly',42,?,?,?,?,'fixed-fixture')`).run(now + 3_600_000, now, now, now);
  const populated = await browser.newPage({ reducedMotion: 'reduce' });
  await populated.goto(`${address}/#providers`);
  await populated.locator('.qp-provider-card[data-has-quota=true]').waitFor();
  assert.equal(await populated.locator('.qp-provider-card[data-has-quota=true]').count(), 1);
  assert.equal(await populated.locator('.qp-provider-table tbody tr').count(), 1);
  await populated.locator('.qp-provider-comparison-chart').getByText('42%', { exact: true }).waitFor();
  assert.equal(await populated.locator('.qp-provider-account-empty, .qp-provider-reader-empty').count(), 0);
  console.log('Providers populated state passed: one reader and its published 42% reading');
  console.log('Compiled web index SHA-256', createHash('sha256').update(readFileSync(resolve(webRoot, 'index.html'))).digest('hex'));
} finally {
  await browser?.close();
  await daemon.close();
  db.close();
}
