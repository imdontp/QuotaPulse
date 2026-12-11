/** Repeatability gate; synthetic production captures, not approved visual baselines. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Page, type Request, type Route } from 'playwright';
import { openDb } from '../packages/daemon/src/db/index.js';
import { buildServer } from '../packages/daemon/src/api/server.js';
import { Scheduler } from '../packages/daemon/src/ingest/scheduler.js';
import { recordQuotaAlerts } from '../packages/daemon/src/api/queries.js';
import type { Overview, CompareResult, MinuteTrendResponse, ProviderModelMinuteResponse, ProjectDetailResponse, DetailedProjectResponse, DetailedModelResponse, ModelDetailResponse, CostAnalysisResponse, QuotaHistoryResponse, UsageResponse, AlertEvent } from '../packages/web/src/api.js';
import { en } from '../packages/web/src/i18n/en.js';
import { th } from '../packages/web/src/i18n/th.js';
import { dimensions, runtimeActivityState, type RuntimeGraph } from '../packages/web/src/redesign/model.js';
import { activeQuotaRiskCount, getQuotaRiskModel } from '../packages/web/src/redesign/alert-risks.js';
import { averageDailyTokenPace, cacheShareTrendSeries, metricTrendSeries } from '../packages/web/src/redesign/metric-series.js';
import { cacheSharePercent, percentagePointChange, relativeChangePercent } from '../packages/web/src/redesign/insight-model.js';
import type { UsageEventsResponse } from '../packages/web/src/lib/usage-events.js';
import { age, countdown, tokens as formatTokens, vendorLabel } from '../packages/web/src/format.js';
import { usageEventParams } from '../packages/web/src/lib/usage-events.js';
import { activityTokensPerMinute, activityTrendScope, latestActivityByHarness } from '../packages/web/src/redesign/activity-trend.js';
import { ACTIVITY_SPARKLINE_HEIGHT } from '../packages/web/src/redesign/activity-sparkline.js';
import { checkLiveMinuteRefresh } from './check-live-minute-refresh.mjs';
import { checkLiveTokenFlow } from './check-live-token-flow.mjs';
import { checkSectionMarks } from './check-section-marks.mjs';
import { installBrowserFixedDate } from './browser-fixed-date.mjs';
import { checkHistoryTimeline } from './history-timeline-helper.mjs';
import { checkTrendInspection } from './check-trend-inspection.mjs';
import { checkCostInspection } from './check-cost-inspection.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const priorTimezone = process.env.TZ;
process.env.TZ = 'Asia/Bangkok';
const liveOnly = process.env.QUOTAPULSE_CAPTURE_SCOPE === 'live';
const compositionOnly = process.env.QUOTAPULSE_CAPTURE_SCOPE === 'composition';
const runtimeLayoutOnly = process.env.QUOTAPULSE_CAPTURE_SCOPE === 'runtime-layout';
const overviewOnly = process.env.QUOTAPULSE_CAPTURE_SCOPE === 'overview' || runtimeLayoutOnly;
const projectsOnly = process.env.QUOTAPULSE_CAPTURE_SCOPE === 'projects';
const providersOnly = process.env.QUOTAPULSE_CAPTURE_SCOPE === 'providers';
const modelsOnly = process.env.QUOTAPULSE_CAPTURE_SCOPE === 'models';
const costOnly = process.env.QUOTAPULSE_CAPTURE_SCOPE === 'cost';
const historyOnly = process.env.QUOTAPULSE_CAPTURE_SCOPE === 'history';
const alertsOnly = process.env.QUOTAPULSE_CAPTURE_SCOPE === 'alerts';
const settingsOnly = process.env.QUOTAPULSE_CAPTURE_SCOPE === 'settings';
const captureLanguages = process.env.QUOTAPULSE_CAPTURE_LANGUAGE ? [process.env.QUOTAPULSE_CAPTURE_LANGUAGE] : ['en', 'th'];
const captureThemes = process.env.QUOTAPULSE_CAPTURE_THEME ? [process.env.QUOTAPULSE_CAPTURE_THEME] : ['dark', 'light'];
assert.ok(captureLanguages.every(language => language === 'en' || language === 'th'), 'Capture language must be en or th');
assert.ok(captureThemes.every(theme => theme === 'dark' || theme === 'light'), 'Capture theme must be dark or light');
const output = resolve(root, process.env.QUOTAPULSE_CAPTURE_OUTPUT ?? (runtimeLayoutOnly ? 'screens/runtime-layout' : liveOnly ? 'screens/live-density' : compositionOnly ? 'screens/reference-composition' : overviewOnly ? 'screens/overview-layout' : projectsOnly ? 'screens/projects-cards' : providersOnly ? 'screens/providers-comparison' : modelsOnly ? 'screens/models-comparison' : costOnly ? 'screens/cost-axes' : historyOnly ? 'screens/history-details' : alertsOnly ? 'screens/alerts-refinement' : settingsOnly ? 'screens/settings-composition' : 'screens/stable-captures'));
mkdirSync(output, { recursive: true });
// A failed attempt must never leave a previous success manifest in this folder.
rmSync(resolve(output, 'verification.json'), { force: true });
rmSync(resolve(output, 'raster-failures.json'), { force: true });
rmSync(resolve(output, 'cost-reference-layout.json'), { force: true });
rmSync(resolve(output, 'reference-detail-regions.json'), { force: true });
const fixedNow = Date.parse('2025-05-17T13:42:00.000Z');
// Freeze Date only, keeping real timers/performance for HTTP, browser and cleanup.
// This applies to internal query helpers too, without changing production clocks.
const realDate = globalThis.Date;
globalThis.Date = new Proxy(realDate, {
  construct(target, args) { return Reflect.construct(target, args.length ? args : [fixedNow]); },
  apply() { return new realDate(fixedNow).toString(); },
  get(target, property, receiver) { return property === 'now' ? () => fixedNow : Reflect.get(target, property, receiver); },
});
const db = openDb(':memory:');
db.exec(`INSERT INTO source(id,harness,profile,root_path,display_name,detected_at,account_key,account_provider,account_display_name,account_state,account_last_success_at)
  VALUES (1,'codex','fixed','/synthetic/nonexistent','Codex fixture',0,'openai:subscription','openai','OpenAI Subscription','active',${fixedNow}),
    (2,'hermes','fixed','/synthetic/nonexistent','Hermes fixture',0,'opencode:go','opencode','OpenCode Go Subscription','active',${fixedNow}),
    (3,'claude-code','fixed','/synthetic/nonexistent','Claude Code fixture',0,'opencode:go','opencode','OpenCode Go Subscription','active',${fixedNow}),
    (4,'opencode','fixed','/synthetic/nonexistent','OpenCode fixture',0,'openai:subscription','openai','OpenAI Subscription','active',${fixedNow});`);
const referenceProjects = ['QuotaPulse', 'Agent Platform', 'Edge Services', 'Developer Tools', 'Research Lab'];
const referenceModels = [
  { name: 'DeepSeek V4.1', provider: 'deepseek', share: 38 },
  { name: 'GPT-5.x', provider: 'openai', share: 24 },
  { name: 'Claude 3.7', provider: 'anthropic', share: 18 },
  { name: 'Claude 3.5', provider: 'anthropic', share: 11 },
  { name: 'Others', provider: 'openrouter', share: 9 },
  { name: 'GPT-4.1 mini', provider: 'openai', share: 0 },
];
const session = db.prepare('INSERT INTO session(id,source_id,native_session_id,project,last_seen_at) VALUES (?,?,?,?,?)');
const usage = db.prepare('INSERT INTO usage_event(source_id,session_id,dedup_key,ts,model,provider,input_tokens,cached_input_tokens,output_tokens,total_tokens,call_count,cost_usd,cost_source,cost_input_usd,cost_cached_input_usd,cost_cache_write_usd,cost_output_usd,cost_cache_saving_usd,price_provider) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
// Synthetic catalogue rates for the in-memory visual fixture only. The saved
// amount is derived from the same fresh/cached input components the UI reports.
const fixtureInputUsdPerMillion = 0.0593846153846154, fixtureCachedInputUsdPerMillion = 0.004, fixtureOutputUsdPerMillion = 0.004;
for (let index = 0; index < 12; index++) {
  // Keep the reference map's 4 Codex, 2 Claude Code, 6 Hermes, 0 OpenCode
  // recent-session distribution while preserving the same 12 sessions.
  const source = [1, 1, 1, 1, 3, 3, 2, 2, 2, 2, 2, 2][index]!;
  session.run(index + 1, source, `fixture-session-${index}`, referenceProjects[0], fixedNow - 10_000);
  const model = referenceModels[index % referenceModels.length]!;
  const totalTokens = model.share === 0 ? 1 : model.share * 721_000_000 / 600;
  for (let call = 0; call < 3; call++) {
    const inputShare = [.6, .65, .7][(index + call) % 3]!;
    const inputTokens = totalTokens * inputShare * .58, cachedInputTokens = totalTokens * inputShare * .42;
    const outputTokens = totalTokens * (1 - inputShare);
    const costSource = index === 0 ? 'native' : 'computed';
    const inputUsd = inputTokens / 1_000_000 * fixtureInputUsdPerMillion;
    const cachedInputUsd = cachedInputTokens / 1_000_000 * fixtureCachedInputUsdPerMillion;
    const outputUsd = outputTokens / 1_000_000 * fixtureOutputUsdPerMillion;
    const cacheSavingUsd = cachedInputTokens / 1_000_000 * (fixtureInputUsdPerMillion - fixtureCachedInputUsdPerMillion);
    // Keep each session's latest record within four minutes, then spread older calls across the visible 30-minute interval.
    const ageMs = call === 0 ? 15_000 + index * 20_000 : source === 2
      ? 300_000 + index * 120_000 + (call === 2 ? 30_000 : 0)
      : 300_000 + index * 240_000 + (call === 2 ? 90_000 : 0);
    const recordedAt = fixedNow - ageMs;
    usage.run(source, index + 1, `fixed-${index}-${call}`, recordedAt, model.name, model.provider,
      inputTokens, cachedInputTokens, outputTokens, totalTokens, call + 1,
      costSource === 'native' ? (index + 1) / 100 : inputUsd + cachedInputUsd + outputUsd, costSource,
      costSource === 'native' ? null : inputUsd, costSource === 'native' ? null : cachedInputUsd,
      costSource === 'native' ? null : 0, costSource === 'native' ? null : outputUsd,
      costSource === 'native' ? null : cacheSavingUsd, costSource === 'native' ? null : model.provider);
  }
}
// A stale recorded OpenCode route keeps the concept's zero-active-session edge
// visible without manufacturing a provider relationship or changing live counts.
const openCodeAt = fixedNow - 10 * 60_000;
session.run(13, 4, 'fixture-opencode-quota-pulse', referenceProjects[0], openCodeAt);
usage.run(4, 13, 'fixed-opencode-route', openCodeAt, 'DeepSeek V4.1', 'deepseek', 1, 0, 0, 1, 1,
  null, 'unknown', null, null, null, null, null, null);
// The monthly concept is focused on QuotaPulse while the machine-wide quick
// stats still report all five named projects. Keep four small monthly records
// for the other projects, outside the recent-session window.
for (let index = 1; index < referenceProjects.length; index++) {
  const id = 100 + index, source = [1, 3, 4, 2][index - 1]!;
  const model = referenceModels[index - 1]!;
  const at = fixedNow - 10 * 60_000;
  session.run(id, source, `fixture-project-${index}`, referenceProjects[index], at);
  const inputUsd = fixtureInputUsdPerMillion / 1_000_000;
  usage.run(source, id, `fixture-project-usage-${index}`, at, model.name, model.provider, 1, 0, 0, 1, 1,
    inputUsd, 'computed', inputUsd, 0, 0, 0, 0, model.provider);
}
// Values below the old visual minimum catch inflated nonzero bars in both charts.
const tinyUsage = db.prepare("INSERT INTO usage_event(source_id,session_id,dedup_key,ts,model,provider,input_tokens,cached_input_tokens,output_tokens,total_tokens,call_count,cost_usd,cost_source) VALUES (1,1,?,?,'DeepSeek V4.1','deepseek',1,0,0,1,1,0,'computed')");
tinyUsage.run('fixed-tiny-minute', fixedNow - 15 * 60_000);
tinyUsage.run('fixed-tiny-day', fixedNow - 3 * 86_400_000);
const quota = db.prepare('INSERT INTO limit_sample(source_id,window_kind,used_percent,resets_at,observed_at,last_seen_at,source_fetched_at,origin) VALUES (?,?,?,?,?,?,?,?)');
const addQuotaSample = (sourceId: number, window: string, percent: number | null, resetAt: number | null, observedAt: number) => quota.run(sourceId, window, percent, resetAt, observedAt, observedAt, observedAt, 'fixed-fixture');
// Complete history must include older reset periods, nulls and more than eight
// readings per period, without changing the latest live quota/default selection.
for (let segment = 0; segment < 4; segment++) for (let index = 0; index < 12; index++) {
  const at = fixedNow - (5 - segment) * 3_600_000 + index * 60_000;
  addQuotaSample(1, '5h', index === 4 ? null : index === 1 ? 0.5 : index * 8, segment === 0 ? null : fixedNow - (4 - segment) * 3_600_000, at);
}
addQuotaSample(1, '5h', 38, fixedNow + (2 * 60 + 17) * 60_000, fixedNow - 5 * 60_000);
addQuotaSample(1, '5h', 83, fixedNow + (2 * 60 + 17) * 60_000, fixedNow - 30_000);
addQuotaSample(1, 'weekly', 62, fixedNow + (3 * 24 + 5) * 3_600_000, fixedNow - 30_000);
const monthlyReset = fixedNow + (6 * 24 + 2) * 3_600_000;
addQuotaSample(1, 'monthly', 59, monthlyReset, fixedNow - 48 * 3_600_000);
addQuotaSample(1, 'monthly', 65.5, monthlyReset, fixedNow - 24 * 3_600_000);
addQuotaSample(1, 'monthly', 72, monthlyReset, fixedNow - 30_000);
addQuotaSample(2, 'monthly', 58, fixedNow + (12 * 24 + 6) * 3_600_000, fixedNow - 30_000);
addQuotaSample(2, 'daily', 34, fixedNow + (7 * 60 + 18) * 60_000, fixedNow - 30_000);
recordQuotaAlerts(db, fixedNow);
const scheduler = new Scheduler(db, [], { pollMs: 1_000_000, detectMs: 1_000_000 });
const daemon = buildServer(db, scheduler, { token: 'stable-capture-test', port: 7804, webRoot: resolve(root, 'packages/web/dist') });
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
const errors: string[] = [];
const forbidden: string[] = [];
const requestOrigins = new WeakMap<Request, { route: string; started: number }>();
const chartChecks: Array<{ page: string; lang: string; theme: string; buckets: number; tokens: number; flowEvidence?: Awaited<ReturnType<typeof checkLiveTokenFlow>> }> = [];
const sectionMarkChecks: Array<Awaited<ReturnType<typeof checkSectionMarks>>> = [];
const modelCostChecks: Array<{ route: string; lang: string; theme: string; buckets: number; collapsedBottom: number }> = [];
const trendInspectionChecks: Array<{ page: string; lang: string; theme: string; route?: string; result: Awaited<ReturnType<typeof checkTrendInspection>> }> = [];
const quotaChecks: Array<{ page: string; lang: string; theme: string; segments: number; samples: number; unknown: number }> = [];
const pulseCoreChecks: Array<{ lang: string; theme: string; assetSha256: string; imageWidth: number; selectedUsed: number[]; boundaries: number[]; unknown: boolean; reducedMotion: boolean }> = [];
const pulseAmbientChecks: Array<{ lang: string; theme: string; width: number; height: number; centerError: number; decorative: boolean; staticArtwork: boolean }> = [];
const topModelScopeChecks: Array<{ lang: string; theme: string; model: string; source: number | null; tokens: number; runtimeProject: string; customBoundsPreserved: boolean }> = [];
const modelMarkChecks: Array<{ lang: string; theme: string; vendors: string[]; unknown: number; tokens: number; legacyFallback: boolean; keyboardDrilldown: boolean; framedMarkContained: boolean }> = [];
const overviewPeriodChecks: Array<{ lang: string; theme: string; tokensByRange: Record<string, number>; selectedQuotaPreserved: boolean; customSourcePreserved: boolean; focusRestored: boolean }> = [];
const overviewInsightChecks: Array<{ lang: string; theme: string; cards: number; cacheShare: number | null; pricedCalls: number; totalCalls: number; states: string[] }> = [];
const quotaGroupChecks: Array<{ lang: string; theme: string; owners: number; windows: number; sameNameSeparate: boolean; keyboardScrolled: boolean; historyIdentity: boolean; readerConfirmation: boolean }> = [];
const recentActivityChecks: Array<{ lang: string; theme: string; records: number; keyboardHistory: boolean; unknownGrain: boolean; largeTokens: boolean; perHarnessLatestQueries: boolean; futureRangeEmpty: boolean }> = [];
const iconViewports = new Map<string, unknown>();
const overviewVectors = new Map<string, unknown>();
const sidebarRasterStates = new Map<string, unknown>();
const sidebarRasterEvidence: Array<{ filename: string; pass: number; state: unknown }> = [];
const activityBitmapChecks: Array<{ lang: string; theme: string; recordId: number; points: number; width: number; height: number; paintedPixels: number; sha256: string }> = [];
const activityRendererChecks: Array<{ lang: string; theme: string; accessibleValues: boolean; themeRedraw: boolean; resized: boolean; singlePoint: boolean; zeroBaseline: boolean }> = [];
const runtimeProjectIdentityChecks: Array<{ lang: string; theme: string; identities: Array<string | null>; transitions: number }> = [];
const runtimeChecks: Array<{ lang: string; theme: string; nodes: number; edges: number; inspected: number; modelShares: number; directionArrows: boolean; nativeMotion: boolean }> = [];
const runtimeGeometryChecks: Array<{ lang: string; theme: string; state: string; paths: number; maxError: number }> = [];
const shellChecks: Array<{ page: string; lang: string; theme: string; modal: boolean; backgroundExcluded: boolean }> = [];
const headerChecks: Array<{ page: string; lang: string; theme: string; width: number; height: number; sidebarWidth: number; dateText: string | null }> = [];
const workspaceChecks: Array<{ page: string; lang: string; theme: string; label: { x: number; y: number; width: number; height: number }; scope: { x: number; y: number; width: number; height: number } }> = [];
const fontChecks: Array<{ page: string; lang: string; theme: string; family: string; custom: boolean; glyphs: number }> = [];
const settingsChecks: Array<{ lang: string; theme: string; sections: number; language: boolean; currency: boolean; rate: number; widths: number[] }> = [];
const cases: Array<{ page: string; lang: string; theme: string; filename: string; sha256: string; repeatSha256?: string; changedPixels?: number; maxChannelDelta?: number; semanticContrasts: Array<{ role: string; color: string; minimumRatio: number }>; checkedElements: string[] }> = [];
const rasterTolerance = { maxChannelDelta: 10, maxChangedPixelFraction: 0.00005, masks: false };
const rasterFailures: Array<{ filename: string; changedPixels: number; maxChannelDelta: number; pixelCount: number }> = [];
const overviewLayouts: Array<{ lang: string; theme: string; heroBottom: number; activityBottom: number; models: number; railHeight: number; runtimeProvidersVisible: number; edgeMaxError: number; pulseCenter: { x: number; y: number }; modelTitleOutside: boolean }> = [];
const overviewReferenceLabelChecks: Array<{ lang: string; theme: string; labels: string[]; modelRailLabel: string | null }> = [];
const overviewConceptDataChecks: Array<{ lang: string; theme: string; periodRange: string; modelNames: string[]; modelShares: number[]; quotaGroups: Array<{ owner: string; windows: string[]; labels: string[] }>; quotaContentHeight: number; quotaViewportHeight: number; selectedWindow: string | null; pulsePercent: number | null; pulseLabel: string | null; pulseDetail: string | null; cacheShare: number | null; cacheSavingsUsd: number | null; cacheSavingsKnownCalls: number; mapProject: string | null; mapProjects: number; mapRecords: number; mapSessions: number; mapHarnessSessions: Record<string, number> }> = [];
const referenceColumnChecks: Array<{ page: string; lang: string; theme: string; headerTop: number; railTop: number; summaryRight: number; railLeft: number }> = [];
const liveDensityChecks: Array<{ lang: string; theme: string; bottom: number; sessions: number; records: number }> = [];
const liveMinuteChecks: Array<{ lang: string; theme: string; state: string; pairs: number; cells: number; missing: number; zero: number; recorded: number; partial: number; included: number; aggregate: number; unknown: number; table: boolean; labelGeometry: Array<{ viewport: number; width: number; clientWidth: number; scrollWidth: number; modelClientWidth: number; modelScrollWidth: number; name: string | null | undefined }> }> = [];
const liveRefreshChecks: Array<Awaited<ReturnType<typeof checkLiveMinuteRefresh>>> = [];
const projectCardChecks: Array<{ lang: string; theme: string; cards: number; bottom: number; unknownNative: number; stableIdentityTones: boolean; sourceTopCards: Array<{ x: number; width: number }> }> = [];
const providerChecks: Array<{ lang: string; theme: string; bottom: number; compared: number; unavailable: boolean; expired: boolean; proportional: boolean }> = [];
const referenceDetailRegions: Array<{ page: string; lang: string; theme: string; regions: unknown }> = [];
const modelComparisonChecks: Array<{ lang: string; theme: string; bottom: number; rows: number; ratios: number; boundaryRatios: boolean; headerSort: boolean; stickyHeader: boolean }> = [];
const modelMakerChecks: Array<{ lang: string; theme: string; routes: string[]; maker: string; keyboard: boolean; responsive: number[]; intersection: boolean; legacyFallback: boolean; focusRestore: boolean; focusMovePreserved: boolean }> = [];
const costAxisChecks: Array<{ route: string; lang: string; theme: string; priced: boolean; maxAmount: number; maxTokens: number }> = [];
const costReferenceRegions: Array<{ lang: string; theme: string; pass: number; regions: Record<string, { x: number; y: number; width: number; height: number; bottom: number }> }> = [];
const historyChecks: Array<{ lang: string; theme: string; eventId: number; widths: number[]; modal: boolean; focusRestored: boolean }> = [];
const historyRailChecks: Array<{ lang: string; theme: string; x: number; y: number; width: number; height: number; contentGap: number; transparentBackdrop: boolean }> = [];
const pageHeadingChecks: Array<{ page: string; lang: string; theme: string; tileSize: number; headings: number; decorative: boolean }> = [];
const historyDensityChecks: Array<{ lang: string; theme: string; bottom: number; visibleRows: number; records: number; keyboardScrolled: boolean; table: { top: number; bottom: number; headerHeight: number }; firstRows: Array<{ top: number; bottom: number; height: number }>; cellContents: Array<{ selector: string; height: number; lineHeight: string; verticalAlign: string }> }> = [];
const alertChecks: Array<{ lang: string; theme: string; bottom: number; events: number; expandedEvents: number; keyboardScrolled: boolean; empty: boolean }> = [];
const sha = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
const fontPath = 'fonts/noto-sans-thai/';
const fontProvenance = JSON.parse(readFileSync(resolve(root, `packages/web/public/${fontPath}provenance.json`), 'utf8'));
assert.equal(sha(readFileSync(resolve(root, `packages/web/dist/${fontPath}NotoSansThai-variable.ttf`))), fontProvenance.sha256);
assert.deepEqual(readFileSync(resolve(root, `packages/web/dist/${fontPath}OFL.txt`)), readFileSync(resolve(root, `packages/web/public/${fontPath}OFL.txt`)));
// Use full raster for screenshots so cached partial paints do not vary between browser processes.
const rendererArgs = ['--disable-gpu', '--deterministic-mode', '--disable-skia-runtime-opts', '--force-color-profile=srgb', '--disable-partial-raster'];
const allPages = [
  ['overview', '.qp-activity-item'], ['live', '.qp-live-chart'],
  ['projects', '.qp-project-trend'], ['providers', '.qp-provider-health tbody tr'],
  ['models', '.qp-model-trend'], ['cost', '.qp-cost-chart'],
  ['history', '[data-testid="usage-history"] tbody tr'], ['alerts', '.qp-quota-point'],
  ['settings', '[data-slot="card"]'],
] as const;
const pages = liveOnly ? allPages.filter(([destination]) => destination === 'live') : compositionOnly ? allPages.filter(([destination]) => ['overview', 'live', 'models'].includes(destination)) : overviewOnly ? allPages.filter(([destination]) => destination === 'overview') : projectsOnly ? allPages.filter(([destination]) => destination === 'projects') : providersOnly ? allPages.filter(([destination]) => destination === 'providers') : modelsOnly ? allPages.filter(([destination]) => destination === 'models') : costOnly ? allPages.filter(([destination]) => destination === 'cost') : historyOnly ? allPages.filter(([destination]) => destination === 'history') : alertsOnly ? allPages.filter(([destination]) => destination === 'alerts') : settingsOnly ? allPages.filter(([destination]) => destination === 'settings') : allPages;

async function checkLiveMinuteValues(page: Page, data: ProviderModelMinuteResponse, lang: string, theme: string, state: string) {
  const expected = data.groups.slice(0, 12);
  const matrixNote = page.locator('.qp-live-matrix-note');
  const matrixSummary = matrixNote.locator('summary');
  await matrixSummary.focus(); await page.keyboard.press('Enter');
  assert.equal(await matrixNote.getAttribute('open'), '');
  const copy = lang === 'th' ? th : en;
  assert.deepEqual(await matrixNote.locator('p').allTextContents(), [
    `${copy['redesign.liveMatrixNote']} ${copy['redesign.liveMatrixTop']}`,
    copy['redesign.liveMinuteContext'],
    `${copy['redesign.liveMinuteNote']} ${copy['redesign.liveMinutePartialNote']}`,
    copy['redesign.liveMinuteWindowAll'],
    `${copy['redesign.liveMinuteExcluded']}: ${copy['redesign.liveAggregate']} · ${copy['redesign.liveUnknownGrain']}`,
  ], 'Matrix information must retain all original meaning, scope and provenance');
  await matrixNote.locator('[role=region]').focus();
  assert.equal(await matrixNote.locator('[role=region]').evaluate(element => element === document.activeElement), true);
  await matrixSummary.focus(); await page.keyboard.press('Enter');
  assert.equal(await matrixNote.getAttribute('open'), null);
  const matrix = page.locator('.qp-live-matrix-row');
  assert.equal(await matrix.count(), expected.length);
  const expectedRuns: Array<{ provider: string; keys: string[] }> = [];
  for (const group of expected) {
    const identity = JSON.stringify(group.provider), key = JSON.stringify([group.provider, group.model]);
    const previous = expectedRuns.at(-1);
    if (previous?.provider === identity) previous.keys.push(key);
    else expectedRuns.push({ provider: identity, keys: [key] });
  }
  const providerGroups = page.locator('.qp-live-provider-group');
  assert.deepEqual(await providerGroups.evaluateAll(groups => groups.map(group => ({
    provider: group.getAttribute('data-provider'),
    keys: Array.from(group.querySelectorAll('.qp-live-matrix-row')).map(row => row.getAttribute('data-pair-key')),
  }))), expectedRuns, 'Shared provider plates must retain exact consecutive identities and API pair ranking');
  for (const group of await providerGroups.all()) {
    assert.equal(await group.locator('.qp-live-matrix-provider-plate').count(), 1);
    assert.equal(await group.locator('.qp-live-provider-mark').count(), 1);
    assert.equal(await group.locator('.qp-live-matrix-provider-plate').getAttribute('aria-hidden'), 'true');
    assert.equal(await group.locator('.qp-live-provider-mark').evaluate(mark => {
      const bounds = mark.getBoundingClientRect();
      return bounds.width === 24 && bounds.height === 24;
    }), true, 'Shared provider mark retains its source-sized 24px glyph');
  }
  const rows = await matrix.evaluateAll(elements => elements.map(element => ({
    key: element.getAttribute('data-pair-key'),
    callRecords: Number(element.getAttribute('data-call-records')),
    aggregateRecords: Number(element.getAttribute('data-aggregate-records')),
    unknownRecords: Number(element.getAttribute('data-unknown-records')),
    total: element.querySelector('.qp-live-matrix-total>span')!.textContent,
    exactTotal: element.querySelector('.qp-live-matrix-total>span')!.getAttribute('aria-label'),
    totalTitle: element.querySelector('.qp-live-matrix-total>span')!.getAttribute('title'),
    filterable: element.querySelector('button') !== null,
    accessibleName: element.querySelector('button')?.getAttribute('aria-label') ?? null,
    cells: Array.from(element.querySelectorAll<HTMLElement>('.qp-live-minute-strip>i')).map(cell => ({
      at: Number(cell.dataset.at), state: cell.dataset.state,
      tokens: cell.hasAttribute('data-tokens') ? Number(cell.dataset.tokens) : null,
      records: cell.hasAttribute('data-records') ? Number(cell.dataset.records) : null,
      calls: cell.hasAttribute('data-calls') ? Number(cell.dataset.calls) : null,
      partial: cell.dataset.partial === 'true', intensity: Number(cell.style.getPropertyValue('--qp-minute-intensity')),
    })),
  })));
  const format = new Intl.NumberFormat(lang === 'th' ? 'th-TH' : 'en-US');
  const max = Math.max(0, ...data.rows.map(row => row.total_tokens));
  const times = Array.from({ length: Math.floor((data.to - 1) / 60000) - Math.floor(data.from / 60000) + 1 }, (_, index) => Math.floor(data.from / 60000) * 60000 + index * 60000);
  assert.equal(times.length, 31);
  let missing = 0, zero = 0, recorded = 0, partial = 0;
  const tableExpected: Array<{ key: string; at: number; state: string; tokens: string; records: string; calls: string }> = [];
  for (const [index, group] of expected.entries()) {
    const actual = rows[index], key = JSON.stringify([group.provider, group.model]);
    assert.equal(actual.key, key); assert.equal(actual.total, new Intl.NumberFormat(lang === 'th' ? 'th-TH' : 'en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(group.tokens));
    assert.equal(actual.exactTotal, String(group.tokens)); assert.equal(actual.totalTitle, format.format(group.tokens));
    assert.equal(actual.callRecords, group.callRecords); assert.equal(actual.aggregateRecords, group.aggregateRecords); assert.equal(actual.unknownRecords, group.unknownRecords);
    assert.equal(actual.filterable, group.provider !== null && group.provider !== '' && group.model !== null && group.model !== '');
    if (actual.filterable) assert.equal(actual.accessibleName, `${group.provider} · ${group.model} · ${String(group.tokens)} ${copy['redesign.tokens']} · ${copy['redesign.liveMinuteWindow']} · ${format.format(group.callRecords)} ${copy['redesign.liveMinuteIncluded']}`, 'Grouped model controls must retain full provider and recorded-value meaning');
    assert.equal(actual.cells.length, times.length);
    for (const [cellIndex, at] of times.entries()) {
      const row = data.rows.find(row => row.bucket_ts === at && row.provider === group.provider && row.model === group.model);
      const exists = row !== undefined && row.records > 0;
      const cellState = !exists ? 'missing' : row.total_tokens === 0 ? 'zero' : 'recorded';
      const cellPartial = Math.min(data.to, at + 60000) - Math.max(data.from, at) < 60000;
      assert.deepEqual(actual.cells[cellIndex], { at, state: cellState, tokens: exists ? row.total_tokens : null, records: exists ? row.records : null, calls: exists ? row.calls : null, partial: cellPartial, intensity: exists && max > 0 ? row.total_tokens / max : 0 });
      if (cellState === 'missing') missing++; else if (cellState === 'zero') zero++; else recorded++;
      if (cellPartial) partial++;
      tableExpected.push({ key, at, state: cellState, tokens: exists ? format.format(row.total_tokens) : '—', records: exists ? format.format(row.records) : '—', calls: exists ? format.format(row.calls) : '—' });
    }
  }
  const aggregate = data.groups.reduce((sum, group) => sum + group.aggregateRecords, 0);
  const unknown = data.groups.reduce((sum, group) => sum + group.unknownRecords, 0);
  for (const [coverage, count] of [['included', data.coverage.includedRecords], ['aggregate', aggregate], ['unknown', unknown]] as const) assert.equal(await page.locator(`.qp-live-matrix-coverage [data-coverage=${coverage}]`).getAttribute('data-count'), String(count));
  const summary = page.locator('.qp-live-minute-data>summary');
  await summary.focus(); await page.keyboard.press('Enter');
  assert.equal(await page.locator('.qp-live-minute-data').getAttribute('open'), '');
  const table = await page.locator('.qp-live-minute-data-table tbody tr').evaluateAll(elements => elements.map(element => ({
    key: element.getAttribute('data-pair-key'), at: Number(element.getAttribute('data-at')), state: element.getAttribute('data-state'),
    tokens: element.querySelectorAll('td')[3].firstChild!.textContent,
    records: element.querySelectorAll('td')[4].textContent, calls: element.querySelectorAll('td')[5].textContent,
  })));
  assert.deepEqual(table, tableExpected);
  const labelGeometry: (typeof liveMinuteChecks)[number]['labelGeometry'] = [];
  for (const width of [390, 900, 1280]) {
    await page.setViewportSize({ width, height: 941 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `Live minute table overflow at ${width}`);
    const labels = await page.locator('.qp-live-matrix-label>span:last-child').evaluateAll(elements => elements.map(element => {
      const model = element.querySelector('b')!;
      return { width: element.getBoundingClientRect().width, clientWidth: element.clientWidth, scrollWidth: element.scrollWidth, modelClientWidth: model.clientWidth, modelScrollWidth: model.scrollWidth, name: model.textContent };
    }));
    assert.ok(labels.every(label => label.width >= 45 || label.scrollWidth <= label.clientWidth), `Matrix model labels are nearly hidden at ${width}: ${JSON.stringify(labels)}`);
    labelGeometry.push(...labels.map(label => ({ viewport: width, ...label })));
  }
  await page.setViewportSize({ width: 1672, height: 941 });
  const desktopLabels = await page.locator('.qp-live-matrix-label>span:last-child').evaluateAll(elements => elements.map(element => {
    const model = element.querySelector('b')!;
    return { width: element.getBoundingClientRect().width, clientWidth: element.clientWidth, scrollWidth: element.scrollWidth, modelClientWidth: model.clientWidth, modelScrollWidth: model.scrollWidth, name: model.textContent };
  }));
  assert.ok(desktopLabels.every(label => label.modelScrollWidth <= label.modelClientWidth), `Desktop matrix model labels are clipped: ${JSON.stringify(desktopLabels)}`);
  labelGeometry.push(...desktopLabels.map(label => ({ viewport: 1672, ...label })));
  const region = page.locator('.qp-live-minute-data-table'); await region.focus(); await page.keyboard.press('End');
  await page.waitForFunction(() => { const e = document.querySelector('.qp-live-minute-data-table')!; return e.scrollTop > 0 && e.scrollTop + e.clientHeight >= e.scrollHeight - 1; });
  await summary.focus(); await page.keyboard.press('Enter'); await page.setViewportSize({ width: 1672, height: 941 }); await page.evaluate(() => scrollTo(0, 0));
  liveMinuteChecks.push({ lang, theme, state, pairs: expected.length, cells: times.length * expected.length, missing, zero, recorded, partial, included: data.coverage.includedRecords, aggregate, unknown, table: true, labelGeometry });
}

async function checkLiveDensity(page: Page, lang: string, theme: string, pending: Set<Request>) {
  await page.setViewportSize({ width: 1672, height: 941 });
  await page.evaluate(() => window.scrollTo(0, 0));
  referenceDetailRegions.push({ page: 'live', lang, theme, regions: await page.evaluate(() => Object.fromEntries(['.qp-live-top', '.qp-live-header', '.qp-live-metrics', '.qp-live-sessions', '.qp-live-session-tools', '.qp-live-table', '.qp-live-table thead', '.qp-live-table tbody tr', '.qp-live-trend', '.qp-live-records', '.qp-live-rail', '.qp-live-rail>section:first-child', '.qp-live-matrix-section', '.qp-live-matrix-heading', '.qp-live-minute-range', '.qp-live-matrix', '.qp-live-matrix-row:first-child', '.qp-live-matrix-coverage'].map(selector => {
    const { x, y, width, height, bottom } = document.querySelector(selector)!.getBoundingClientRect();
    return [selector, { x, y, width, height, bottom }];
  }))) });
  const note = page.locator('.qp-live-session-note');
  const noteSummary = note.locator('summary');
  await noteSummary.focus(); await page.keyboard.press('Enter');
  assert.equal(await note.getAttribute('open'), '');
  assert.equal(await note.locator('p').innerText(), (lang === 'th' ? th : en)['redesign.liveMetricsNote'], 'Full session counting disclosure remains available');
  await page.keyboard.press('Enter');
  assert.equal(await note.getAttribute('open'), null);
  const metrics = await page.locator('.qp-live-metrics>div').evaluateAll(cards => cards.map(card => {
    const value = card.querySelector('strong')!, label = card.querySelector('small')!, icon = card.querySelector('.qp-live-metric-icon')!;
    return { valueBottom: value.getBoundingClientRect().bottom, labelTop: label.getBoundingClientRect().top, tone: getComputedStyle(card).getPropertyValue('--qp-live-metric-tone').trim(), iconColor: getComputedStyle(icon).color };
  }));
  for (const metric of metrics) {
    assert.ok(metric.valueBottom <= metric.labelTop, 'Live metric value belongs above its label');
    assert.deepEqual(rgb(metric.iconColor), rgb(metric.tone), 'Metric icon must use its source card tone');
  }
  const tableGeometry = await page.locator('.qp-live-table').evaluate(element => ({ height: element.getBoundingClientRect().height, firstRowHeight: element.querySelector('tbody tr')!.getBoundingClientRect().height }));
  assert.ok(Math.abs(tableGeometry.height - 270) <= 1, `Live table source viewport: ${JSON.stringify(tableGeometry)}`);
  assert.ok(Math.abs(tableGeometry.firstRowHeight - 30) <= 1, `Live row source rhythm: ${JSON.stringify(tableGeometry)}`);
  const bottom = await page.locator('.qp-live-records').evaluate(element => element.getBoundingClientRect().bottom);
  assert.ok(bottom <= 941, `Live feed and pagination exceed viewport: ${bottom}`);
  const railBottom = await page.locator('.qp-live-matrix-section').evaluate(element => element.getBoundingClientRect().bottom);
  assert.ok(railBottom <= 941, `Live canonical minute matrix exceeds the source viewport: ${railBottom}`);
  const sessions = page.locator('.qp-live-table tbody tr');
  const records = page.locator('.qp-live-feed li');
  assert.equal(await sessions.count(), 10); assert.equal(await records.count(), 8);
  const sessionResponse = await daemon.inject({ method: 'GET', url: `/api/live-sessions?from=${fixedNow - 30 * 60_000}&to=${fixedNow + 1}&mode=recent&limit=10&offset=0`, headers: { 'x-quotapulse-token': 'stable-capture-test' } });
  assert.equal(sessionResponse.statusCode, 200);
  assert.equal(await page.locator('.qp-live-table th').count(), 9, 'Live sessions retain the reference nine-column composition');
  const sessionNumber = new Intl.NumberFormat(lang === 'th' ? 'th-TH' : 'en-US');
  for (const [index, row] of sessionResponse.json().rows.entries()) {
    const cells = sessions.nth(index).locator('td');
    assert.equal(await cells.nth(0).locator('button').getAttribute('title'), row.nativeSessionId + ' · ' + row.sourceName);
    assert.deepEqual(await cells.nth(5).locator('abbr').evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label'))), [sessionNumber.format(row.inputTokens), sessionNumber.format(row.outputTokens)]);
    assert.equal(await cells.nth(6).locator('abbr').getAttribute('aria-label'), sessionNumber.format(row.tokens));
    assert.equal(await cells.nth(8).locator('.qp-live-session-call-count').textContent(), sessionNumber.format(row.calls));
    const points = await cells.nth(8).locator('.qp-live-session-sparkline circle').evaluateAll(nodes =>
      nodes.map(node => ({ at: Number(node.getAttribute('data-at')), calls: Number(node.getAttribute('data-value')) })));
    assert.deepEqual(points, row.callMinutes, 'Session sparkline must show exact scoped call minutes and omit aggregates');
  }
  const feedResponse = await daemon.inject({ method: 'GET', url: `/api/usage-events?from=${fixedNow - 30 * 60_000}&to=${fixedNow + 1}&limit=8&offset=0`, headers: { 'x-quotapulse-token': 'stable-capture-test' } });
  assert.equal(feedResponse.statusCode, 200);
  const { rows: feedRows, scope: feedScope } = feedResponse.json<UsageEventsResponse>();
  const messages = lang === 'th' ? th : en;
  const feedNumber = new Intl.NumberFormat(lang === 'th' ? 'th-TH' : 'en-US');
  for (const [index, row] of feedRows.entries()) {
    const record = records.nth(index);
    assert.equal(await record.getAttribute('data-grain'), row.grain, 'Feed grain matches the actual API record');
    assert.equal(await record.locator('time').getAttribute('datetime'), new Date(row.timestamp_ms).toISOString());
    assert.equal(await record.locator('time').getAttribute('aria-label'), await record.locator('time').getAttribute('title'), 'Full timestamp remains accessible');
    assert.equal(await record.locator('.qp-live-feed-kind>span').textContent(), messages[row.grain === 'call' ? 'redesign.callRecord' : row.grain === 'session_aggregate' ? 'redesign.aggregateUpdate' : 'history.unknown']);
    assert.deepEqual(await record.locator('.qp-live-feed-identity>span:last-child').allTextContents(), [row.harness, row.provider ?? messages['redesign.unknownValue']]);
    assert.equal(await record.locator('.qp-live-feed-model').textContent(), row.model ?? messages['redesign.unknownValue']);
    const session = record.locator('.qp-live-feed-session');
    if (row.session_key === null) {
      assert.equal(await session.textContent(), messages['redesign.unknownValue']);
      assert.equal(await session.getAttribute('href'), null);
    } else {
      assert.equal(await session.textContent(), `#${row.session_key}`);
      const href = new URL(await session.getAttribute('href') ?? '', page.url());
      const params = new URLSearchParams(href.hash.split('?')[1]);
      assert.deepEqual(Object.fromEntries(params), {
        range: 'custom', from: String(feedScope.from),
        to: String(feedScope.to), session_id: String(row.session_key),
      });
    }
    assert.equal(await record.locator('strong').textContent(), feedNumber.format(row.total_tokens), 'No token rounding or lifecycle substitution');
  }
  const feedFrame = await page.locator('.qp-live-feed').boundingBox();
  assert.ok(feedFrame);
  const feedColumns = await records.evaluateAll(rows => rows.map(row => {
    const amount = row.querySelector('strong')!;
    const model = row.querySelector('.qp-live-feed-model')!;
    const text = document.createRange();
    text.selectNodeContents(amount);
    return { modelRight: model.getBoundingClientRect().right, amountLeft: text.getBoundingClientRect().left,
      amountRight: text.getBoundingClientRect().right, amountLines: text.getClientRects().length };
  }));
  for (const row of feedColumns) {
    assert.ok(Math.abs(row.amountLeft - row.modelRight - 8) <= 1, 'Live feed total sits beside the model column');
    assert.ok(row.amountLeft < feedFrame.x + feedFrame.width * 0.8, 'Live feed retains its trailing space');
    assert.ok(row.amountLines === 1 && row.amountRight <= feedFrame.x + feedFrame.width, 'Live feed total fits on one line');
  }
  assert.ok(await records.nth(5).evaluate((element, bottom) => element.getBoundingClientRect().bottom <= bottom + 1, feedFrame.y + feedFrame.height), 'Six complete feed rows must fit the source viewport');
  const firstFeedPage = await records.allTextContents();
  const feedButtons = page.locator('.qp-live-feed-pagination button');
  const nextFeed = page.waitForResponse(response => response.url().includes('/api/usage-events?') && new URL(response.url()).searchParams.get('offset') === '8');
  await feedButtons.last().focus(); await page.keyboard.press('Enter');
  assert.equal((await nextFeed).status(), 200); await settled(page, pending);
  assert.equal(await records.count(), 8);
  const previousFeed = page.waitForResponse(response => response.url().includes('/api/usage-events?') && (new URL(response.url()).searchParams.get('offset') ?? '0') === '0');
  await feedButtons.first().focus(); await page.keyboard.press('Enter');
  assert.equal((await previousFeed).status(), 200); await settled(page, pending);
  assert.deepEqual(await records.allTextContents(), firstFeedPage, 'Feed toolbar pagination must restore the original records');
  const query = new URLSearchParams({ bucket: 'minute', group_by: 'provider_model', from: String(fixedNow - 30 * 60_000), to: String(fixedNow + 1) });
  const response = await daemon.inject({ method: 'GET', url: `/api/trend?${query}`, headers: { 'x-quotapulse-token': 'stable-capture-test' } });
  assert.equal(response.statusCode, 200);
  await checkLiveMinuteValues(page, response.json<ProviderModelMinuteResponse>(), lang, theme, 'canonical');
  for (const selector of ['.qp-live-table', '.qp-live-feed']) {
    const region = page.locator(selector);
    await region.focus(); await page.keyboard.press('End');
    await page.waitForFunction(selector => {
      const element = document.querySelector(selector)!;
      return element.scrollTop > 0 && element.scrollTop + element.clientHeight >= element.scrollHeight - 1;
    }, selector);
    const bounds = await region.evaluate(element => {
      const last = element.querySelector('tbody tr:last-child, li:last-child')!.getBoundingClientRect();
      return { last: last.bottom, bottom: element.getBoundingClientRect().bottom };
    });
    assert.ok(bounds.last <= bounds.bottom + 1, `${selector} final record is not keyboard reachable`);
    await region.evaluate(element => { element.scrollTop = 0; });
  }
  const target = sessions.last().getByRole('button');
  await target.focus(); await page.keyboard.press('Enter');
  const detail = page.locator('.qp-live-dialog[open]'); await detail.waitFor();
  assert.equal(await detail.locator('dd').first().textContent(), await target.textContent());
  await page.keyboard.press('Escape'); await detail.waitFor({ state: 'hidden' });
  assert.equal(await target.evaluate(element => element === document.activeElement), true);
  await page.locator('.qp-live-table').evaluate(element => { element.scrollTop = 0; });
  liveDensityChecks.push({ lang, theme, bottom, sessions: await sessions.count(), records: await records.count() });
  // Owned memory-only diagnostic records. Restored before any later canonical page.
  const original = JSON.stringify(db.prepare('SELECT * FROM usage_event ORDER BY id').all());
  db.prepare("INSERT INTO source(id,harness,profile,root_path,display_name,detected_at) VALUES (910,'future-adapter','fixed','/synthetic/nonexistent','Unknown grain fixture',0)").run();
  const insert = db.prepare('INSERT INTO usage_event(source_id,session_id,dedup_key,ts,provider,model,input_tokens,output_tokens,total_tokens,call_count) VALUES (?,?,?,?,?,?,?,0,?,1)');
  insert.run(1, 1, 'live-minute-zero-fixture', fixedNow - 60000, 'nous', 'zero-minute-model', 0, 0);
  insert.run(1, 1, 'live-minute-empty-fixture', fixedNow - 120000, '', '', 1, 1);
  insert.run(910, null, 'live-minute-unknown-fixture', fixedNow - 60000, null, null, 400, 400);
  try {
    const diagnostic = await daemon.inject({ method: 'GET', url: `/api/trend?${query}`, headers: { 'x-quotapulse-token': 'stable-capture-test' } });
    assert.equal(diagnostic.statusCode, 200); const data = diagnostic.json<ProviderModelMinuteResponse>();
    await page.goto('http://127.0.0.1:7804/?live-minutes=states#live', { waitUntil: 'domcontentloaded' }); await page.locator('.qp-live-minute-strip').first().waitFor(); await settled(page, pending);
    await checkLiveMinuteValues(page, data, lang, theme, 'owned-diagnostic');
    const checked = liveMinuteChecks.at(-1)!; assert.ok(checked.zero > 0 && checked.missing > 0 && checked.recorded > 0 && checked.unknown > 0 && checked.aggregate > 0);
    const icon = page.locator('.qp-live-provider-group').filter({ has: page.locator('.qp-live-matrix-label b', { hasText: 'zero-minute-model' }) }).locator('.qp-live-provider-mark');
    const bounds = await icon.evaluate(element => { const outer = element.getBoundingClientRect(); return Array.from(element.querySelectorAll('svg')).map(svg => { const r = svg.getBoundingClientRect(); return r.left >= outer.left - .1 && r.top >= outer.top - .1 && r.right <= outer.right + .1 && r.bottom <= outer.bottom + .1; }); });
    assert.ok(bounds.length > 0 && bounds.every(Boolean), 'Nous mark is clipped');
    await page.screenshot({ path: resolve(output, `live-minute-states-${lang}-${theme}.png`), animations: 'disabled' });
  } finally {
    db.prepare("DELETE FROM usage_event WHERE dedup_key IN ('live-minute-zero-fixture','live-minute-empty-fixture','live-minute-unknown-fixture')").run();
    db.prepare('DELETE FROM source WHERE id=910').run();
    assert.equal(JSON.stringify(db.prepare('SELECT * FROM usage_event ORDER BY id').all()), original);
    await page.goto('http://127.0.0.1:7804/?live-minutes=restored#live', { waitUntil: 'domcontentloaded' }); await page.locator('.qp-live-minute-strip').first().waitFor(); await settled(page, pending);
  }
  liveRefreshChecks.push(await checkLiveMinuteRefresh(page, pending, response.json<ProviderModelMinuteResponse>(), lang, theme));
}

async function checkModelComparison(page: Page, lang: string, theme: string, pending: Set<Request>) {
  await page.setViewportSize({ width: 1672, height: 941 }); await page.evaluate(() => window.scrollTo(0, 0));
  referenceDetailRegions.push({ page: 'models', lang, theme, regions: await page.evaluate(() => Object.fromEntries(['.qp-model-comparison', '.qp-model-providers', '.qp-model-detail>.qp-panel:first-child', '.qp-model-distribution', '.qp-model-donut'].map(selector => {
    const { x, y, width, height, bottom } = document.querySelector(selector)!.getBoundingClientRect();
    return [selector, { x, y, width, height, bottom }];
  }))) });
  const bottom = await page.locator('.qp-model-providers').evaluate(element => element.getBoundingClientRect().bottom);
  const primaryRegions = await page.evaluate(() => Object.fromEntries(['.qp-model-header', '.qp-model-summary', '.qp-model-summary article:last-child', '.qp-model-comparison', '.qp-model-providers'].map(selector => {
    const { y, height, bottom } = document.querySelector(selector)!.getBoundingClientRect();
    return [selector, { y, height, bottom, ...(selector.endsWith('article:last-child') ? { fields: [...document.querySelector(selector)!.children].map(element => ({ text: element.textContent, height: element.getBoundingClientRect().height, width: element.getBoundingClientRect().width, lineHeight: getComputedStyle(element).lineHeight })) } : {}) }];
  })));
  assert.ok(bottom <= 941, `Model comparison/provider panels exceed viewport: ${JSON.stringify(primaryRegions)}`);
  const month = new Date(fixedNow); month.setDate(1); month.setHours(0, 0, 0, 0);
  const query = new URLSearchParams({ detailed: '1', trends: '1', from: String(month.getTime()), to: String(fixedNow + 1) });
  const result = await daemon.inject({ method: 'GET', url: `/api/models?${query}`, headers: { 'x-quotapulse-token': 'stable-capture-test' } });
  assert.equal(result.statusCode, 200); const data = result.json<DetailedModelResponse>();
  const rows = page.locator('.qp-model-table-wrap tbody tr'); assert.equal(await rows.count(), 6);
  referenceDetailRegions.push({ page: 'models', lang, theme, regions: await page.locator('.qp-model-layout').evaluate(element => Object.fromEntries(['.qp-model-detail>.qp-panel:first-child', '.qp-model-detail-identity', '.qp-model-detail-provider', '.qp-model-detail-identity h3', '.qp-model-detail-stats', '.qp-model-comparison', '.qp-model-maker-mark'].map(selector => {
    const node = element.querySelector(selector)!; const { x, y, width, height, bottom } = node.getBoundingClientRect();
    return [selector, { x, y, width, height, bottom }];
  }))) });
  assert.equal(await page.locator('.qp-model-summary-icon').count(), 4);
  const ring = page.locator('.qp-model-distribution[data-ring=input-output]');
  const selectedPair = await page.locator('.qp-model-table-wrap tr[data-selected=true]').getAttribute('data-model-pair-key');
  const ringGroup = data.groups.find(group => JSON.stringify([group.model, group.provider]) === selectedPair);
  assert.ok(ringGroup, 'Token distribution must retain the exact selected model/provider identity');
  const ringInput = ringGroup.inputTokens + ringGroup.cachedInputTokens + ringGroup.cacheWriteTokens;
  assert.equal(Number(await ring.getAttribute('data-recorded-total')), ringGroup.tokens);
  assert.ok(Math.abs(Number(await ring.getAttribute('data-component-total')) - ringInput - ringGroup.outputTokens) < 1e-6);
  assert.equal(await ring.locator('.qp-model-distribution-legend>li').count(), 2);
  assert.equal(Number(await ring.locator('[data-token-part=input]').getAttribute('data-value')), ringInput);
  assert.equal(Number(await ring.locator('[data-token-part=output]').getAttribute('data-value')), ringGroup.outputTokens);
  const inputDisclosure = ring.locator('details summary');
  await inputDisclosure.focus(); await page.keyboard.press('Enter');
  await ring.locator('details[open]').waitFor();
  assert.equal(await ring.locator('dl>div').count(), 3, 'The cache breakdown must remain available behind the two input/output sectors');
  await inputDisclosure.focus(); await page.keyboard.press('Enter');
  const providerCount = page.getByTestId('models-provider-count');
  assert.equal(Number(await providerCount.getAttribute('data-known-providers')), new Set(data.groups.map(group => group.provider).filter(provider => provider !== null && provider.trim() !== '')).size);
  const missingProviderPairs = data.groups.filter(group => group.provider === null || group.provider.trim() === '').length;
  assert.equal(Number(await providerCount.getAttribute('data-unknown-provider-pairs')), missingProviderPairs);
  assert.equal(await providerCount.locator('abbr').count(), missingProviderPairs > 0 ? 1 : 0);
  const componentFormat = new Intl.NumberFormat(lang === 'th' ? 'th-TH' : 'en-US', { maximumFractionDigits: 0 });
  for (const [component, expected] of [['input', data.totals.inputTokens + data.totals.cachedInputTokens + data.totals.cacheWriteTokens], ['output', data.totals.outputTokens]] as const) {
    const value = page.locator(`.qp-model-token-components [data-component=${component}]`);
    assert.equal(Number(await value.getAttribute('data-value')), expected, 'Models summary must use recorded scoped token components');
    assert.equal(await value.getAttribute('title'), componentFormat.format(expected), 'Exact token count must remain readable beyond compact display');
  }
  assert.ok(data.trends, 'Models fixture must include recorded histories');
  const recordedBuckets = new Map(data.trends.points.map(point => [point.start, point]));
  const bucketCount = Math.ceil((data.scope.to - data.scope.from) / data.trends.bucketMs);
  for (const [index, metric] of ['pairs', 'tokens', 'sessions', 'api_value_usd'].entries()) {
    const chart = page.locator('.qp-model-summary article').nth(index).locator('.qp-model-summary-spark');
    assert.equal(await chart.count(), 1, `Models ${metric} must render its real historical sparkline`);
    const rendered = await chart.locator('circle').evaluateAll(elements => elements.map(element => ({ at: Number(element.getAttribute('data-at')), value: Number(element.getAttribute('data-value')) })));
    const expected = Array.from({ length: bucketCount }, (_, bucket) => {
      const at = data.scope.from + bucket * data.trends!.bucketMs;
      const point = recordedBuckets.get(at);
      return metric === 'api_value_usd' && (!point || point.api_priced_calls === 0) ? null : { at, value: point ? point[metric as 'pairs' | 'tokens' | 'sessions' | 'api_value_usd'] : 0 };
    }).filter(point => point !== null);
    assert.deepEqual(rendered, expected, `Models ${metric} historical values differ from recorded API bins`);
  }
  const providerCharts = page.locator('.qp-model-provider-list button');
  assert.equal(await providerCharts.count(), new Set(data.groups.map(group => group.provider)).size);
  assert.equal(await page.locator('.qp-model-provider-caption').textContent(), (lang === 'th' ? th : en)['redesign.modelsPairs']);
  for (const button of await providerCharts.all()) {
    const provider = await button.getAttribute('data-provider-missing') === 'true' ? null : await button.getAttribute('data-provider');
    const groups = data.groups.filter(group => group.provider === provider);
    const total = groups.reduce((sum, group) => sum + group.tokens, 0), count = groups.length;
    const messages = lang === 'th' ? th : en, number = new Intl.NumberFormat(lang === 'th' ? 'th-TH' : 'en-US');
    const full = `${formatTokens(total)} · ${number.format(count)} ${messages[count === 1 ? 'redesign.modelsPair' : 'redesign.modelsPairs']}`;
    const short = `${formatTokens(total)} · ${number.format(count)} ${messages[count === 1 ? 'redesign.modelsPairShort' : 'redesign.modelsPairsShort']}`;
    const facts = button.locator('.qp-model-provider-facts');
    assert.equal(await facts.getAttribute('title'), full);
    assert.equal(await facts.locator('[aria-hidden=true]').textContent(), short);
    assert.equal(await facts.locator('.qp-visually-hidden').textContent(), full);
    assert.ok((await button.ariaSnapshot()).includes(full), 'Provider button must expose its full pair meaning to assistive technology');
    const expected = Array.from({ length: bucketCount }, (_, bucket) => {
      const at = data.scope.from + bucket * data.trends!.bucketMs;
      return { at, value: data.trends!.providers.find(point => point.provider === provider && point.start === at)?.tokens ?? 0 };
    });
    const rendered = await button.locator('.qp-model-provider-spark circle').evaluateAll(elements => elements.map(element => ({ at: Number(element.getAttribute('data-at')), value: Number(element.getAttribute('data-value')) })));
    assert.deepEqual(rendered, expected, `Provider ${JSON.stringify(provider)} sparkline differs from its exact scoped API history`);
  }
  const providerGeometry = await page.locator('.qp-model-provider-list').evaluate(list => ({ clientHeight: list.clientHeight, scrollHeight: list.scrollHeight }));
  assert.ok(providerGeometry.scrollHeight <= providerGeometry.clientHeight, `Canonical provider facts must remain fully visible: ${lang}/${theme} ${JSON.stringify(providerGeometry)}`);
  const historyDisclosure = page.locator('.qp-model-history');
  await historyDisclosure.locator('summary').focus(); await page.keyboard.press('Enter');
  assert.equal(await historyDisclosure.locator('tbody tr').count(), bucketCount, 'All Models summary/provider buckets must remain available');
  await historyDisclosure.locator('summary').focus(); await page.keyboard.press('Enter');
  const tokenSort = page.locator('.qp-model-table-wrap thead th').filter({ has: page.getByRole('button', { name: (lang === 'th' ? th : en)['redesign.modelsTokens'], exact: true }) });
  const pairOrder = await rows.evaluateAll(elements => elements.map(row => row.getAttribute('data-model-pair-key')));
  assert.equal(await tokenSort.getAttribute('aria-sort'), 'descending');
  await tokenSort.getByRole('button').focus(); await page.keyboard.press('Enter');
  assert.equal(await tokenSort.getAttribute('aria-sort'), 'ascending');
  assert.deepEqual(await rows.evaluateAll(elements => elements.map(row => row.getAttribute('data-model-pair-key'))), [...pairOrder].reverse());
  assert.equal(new URLSearchParams(new URL(page.url()).hash.split('?')[1]).get('order'), 'asc');
  await page.keyboard.press('Enter'); await settled(page, pending);
  assert.equal(await tokenSort.getAttribute('aria-sort'), 'descending');
  for (const group of data.groups) {
    const row = rows.filter({ has: page.getByRole('button', { name: group.model!, exact: true }) });
    assert.equal(await row.locator('.qp-model-maker-mark').getAttribute('data-vendor'), group.vendor, 'Maker artwork must retain the API maker independently of the routed provider');
    assert.equal(await row.locator('.qp-model-maker-mark').getAttribute('aria-hidden'), 'true', 'Decorative maker framing must not alter the model control name');
    if (group.provider && group.provider !== 'unknown') {
      assert.equal(await row.locator('.qp-model-brand').textContent(), vendorLabel(group.provider));
      assert.equal(await row.locator('.qp-model-brand').getAttribute('title'), group.provider);
    }
    if (group.provider === 'anthropic') {
      assert.equal(await row.locator('.qp-model-brand [data-provider-mark=anthropic]').count(), 1, 'Recorded provider uses the company identity');
      assert.equal(await row.locator('.qp-model-maker-mark [data-provider-mark]').count(), 0, 'Model artwork must retain its product identity');
    }
    const input = group.inputTokens + group.cachedInputTokens + group.cacheWriteTokens;
    const values = [group.cachedInputTokens / input * 100, (group.native_calls + group.computed_calls + group.estimated_calls) / group.calls * 100];
    const bars = row.locator('.qp-model-ratio .qp-bar>span'); assert.equal(await bars.count(), 2);
    for (const [index, value] of values.entries()) assert.ok(Math.abs(parseFloat((await bars.nth(index).getAttribute('style'))!.split(':')[1]) - value) < 0.0001);
  }
  const last = rows.last().getByRole('button'); const identity = await last.locator('.qp-model-name').textContent();
  await last.focus(); await page.keyboard.press('Enter'); await settled(page, pending);
  assert.equal(await last.getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('.qp-model-detail h3').textContent(), identity);
  const selectedGroup = data.groups.find(group => group.model === identity);
  assert.ok(selectedGroup);
  assert.equal(await page.locator('.qp-model-detail-provider').getAttribute('data-vendor'), selectedGroup.provider ?? selectedGroup.vendor ?? 'unknown');
  assert.equal(await page.locator('.qp-model-detail-provider svg, .qp-model-detail-provider>span').count(), 1, 'Selected model detail shows its actual provider mark or unknown fallback');
  await page.locator('.qp-model-search input').fill('no-such-synthetic-model'); assert.equal(await rows.count(), 0);
  await page.locator('.qp-model-search input').fill(''); await settled(page, pending);
  const fixture = structuredClone(data);
  fixture.groups[0].inputTokens = 0; fixture.groups[0].cachedInputTokens = 0; fixture.groups[0].cacheWriteTokens = 0; fixture.groups[0].calls = 0;
  fixture.groups[1].cachedInputTokens = 0;
  fixture.groups[1].native_calls = 0; fixture.groups[1].computed_calls = 0; fixture.groups[1].estimated_calls = 0;
  fixture.groups[2].inputTokens = 199; fixture.groups[2].cachedInputTokens = 1; fixture.groups[2].cacheWriteTokens = 0;
  fixture.groups[2].calls = 200; fixture.groups[2].native_calls = 0; fixture.groups[2].computed_calls = 1; fixture.groups[2].estimated_calls = 0;
  const pattern = '**/api/models?*';
  await page.route(pattern, route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fixture) }));
  try {
    await page.goto('http://127.0.0.1:7804/?model-ratios=boundary#models', { waitUntil: 'domcontentloaded' });
    await page.locator('.qp-model-table-wrap tbody tr').first().waitFor(); await settled(page, pending);
    for (const [index, expected] of [[0, null], [1, 0], [2, 0.5]] as const) {
      const row = page.locator('.qp-model-table-wrap tbody tr').filter({ has: page.getByRole('button', { name: fixture.groups[index].model!, exact: true }) });
      const bars = row.locator('.qp-model-ratio .qp-bar>span');
      if (expected === null) { assert.equal(await bars.count(), 0); assert.equal(await row.locator('td').nth(6).textContent(), '—'); assert.equal(await row.locator('td').nth(7).textContent(), '—'); }
      else { assert.equal(await bars.count(), 2); for (const bar of await bars.all()) assert.equal(await bar.evaluate(element => parseFloat(element.style.width)), expected); }
    }
    for (const width of [390, 900, 1280]) { await page.setViewportSize({ width, height: 941 }); assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true); }
    fixture.groups.push(...Array.from({ length: 14 }, (_, index) => ({ ...fixture.groups[0], model: `synthetic-dense-model-${index}`, tokens: index + 1 })));
    await page.setViewportSize({ width: 1672, height: 941 });
    await page.goto('http://127.0.0.1:7804/?model-comparison=dense#models', { waitUntil: 'domcontentloaded' });
    await rows.first().waitFor(); await settled(page, pending);
    assert.equal(await rows.count(), 20);
    const comparison = page.locator('.qp-model-table-wrap');
    const stickyTop = await comparison.locator('th').first().evaluate(element => element.getBoundingClientRect().top);
    await comparison.focus(); await page.keyboard.press('End');
    await page.waitForFunction(() => {
      const table = document.querySelector('.qp-model-table-wrap')!;
      return table.scrollTop > 0 && table.scrollTop + table.clientHeight >= table.scrollHeight - 1;
    });
    const headerTop = await comparison.locator('th').first().evaluate(element => element.getBoundingClientRect().top);
    assert.ok(Math.abs(headerTop - stickyTop) <= 1, 'Model headers remain in place while scrolling dense results');
    assert.ok(await comparison.evaluate(element => element.querySelector('tbody tr:last-child')!.getBoundingClientRect().bottom <= element.getBoundingClientRect().bottom + 1));
  } finally { await page.unroute(pattern); }
  modelComparisonChecks.push({ lang, theme, bottom, rows: data.groups.length, ratios: data.groups.length * 2, boundaryRatios: true, headerSort: true, stickyHeader: true });
}

async function checkModelMakerFooter(page: Page, lang: string, theme: string, pending: Set<Request>) {
  const key = 'maker-footer-cross-route-fixture';
  db.prepare(`INSERT INTO usage_event(source_id,session_id,dedup_key,ts,model,provider,input_tokens,cached_input_tokens,output_tokens,total_tokens,call_count,cost_usd,cost_source)
    VALUES (1,1,?,?,'GPT-5.x','openrouter',60,0,40,100,1,NULL,'unknown')`).run(key, fixedNow - 45_000);
  const home = 'http://127.0.0.1:7804/?maker-footer=fixture#models';
  const messages = lang === 'th' ? th : en;
  const list = page.locator('.qp-model-provider-list');
  const mode = page.getByRole('group', { name: messages['redesign.modelsGroupBy'] });
  try {
    await page.setViewportSize({ width: 1672, height: 941 });
    await page.goto(home, { waitUntil: 'domcontentloaded' });
    await page.locator('.qp-model-table-wrap tbody tr').first().waitFor(); await settled(page, pending);
    const month = new Date(fixedNow); month.setDate(1); month.setHours(0, 0, 0, 0);
    const params = new URLSearchParams({ detailed:'1', trends:'1', breakdown:'0', from:String(month.getTime()), to:String(fixedNow + 1) });
    const response = await daemon.inject({ method:'GET', url:`/api/models?${params}`, headers:{ 'x-quotapulse-token':'stable-capture-test' } });
    assert.equal(response.statusCode, 200);
    const facts = response.json<DetailedModelResponse>();
    assert.ok(facts.trends?.vendors, 'Maker histories must be supplied by the current daemon');
    const openai = facts.groups.filter(group => group.vendor === 'openai');
    assert.ok(openai.some(group => group.provider === 'openai') && openai.some(group => group.provider === 'openrouter'), 'Fixture must cross routed-provider boundaries');
    const switcher = mode.getByRole('button', { name:messages['redesign.modelsVendor'], exact:true });
    await switcher.focus(); await page.keyboard.press('Enter');
    assert.equal(await switcher.getAttribute('aria-pressed'), 'true');
    assert.equal(await list.getAttribute('data-group-mode'), 'vendor');
    assert.equal(await page.locator('.qp-model-providers h2').textContent(), messages['redesign.modelsVendorDistribution']);
    const maker = list.locator('[data-vendor="openai"]');
    assert.equal(await maker.count(), 1);
    const total = openai.reduce((sum, group) => sum + group.tokens, 0), number = new Intl.NumberFormat(lang === 'th' ? 'th-TH' : 'en-US');
    const full = `${formatTokens(total)} · ${number.format(openai.length)} ${messages[openai.length === 1 ? 'redesign.modelsPair' : 'redesign.modelsPairs']}`;
    assert.ok((await maker.ariaSnapshot()).includes(full));
    const expectedPoints = Array.from({ length:Math.ceil((facts.scope.to-facts.scope.from)/facts.trends.bucketMs) }, (_, index) => {
      const at = facts.scope.from + index * facts.trends!.bucketMs;
      return { at, value:facts.trends!.vendors!.find(row => row.vendor === 'openai' && row.start === at)?.tokens ?? 0 };
    });
    const points = await maker.locator('.qp-model-provider-spark circle').evaluateAll(nodes => nodes.map(node => ({at:Number(node.getAttribute('data-at')),value:Number(node.getAttribute('data-value'))})));
    assert.deepEqual(points, expectedPoints, 'Maker sparkline must use maker history rather than the matching-named provider route');
    for (const width of [390, 900, 1280, 1672]) {
      await page.setViewportSize({ width, height:941 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `Maker footer overflow at ${width}px`);
    }
    await maker.focus(); await page.keyboard.press('Enter'); await settled(page, pending);
    let route = new URLSearchParams(new URL(page.url()).hash.split('?')[1]);
    assert.equal(route.get('vendor'), 'openai'); assert.equal(route.get('provider'), null);
    await page.waitForFunction(count => document.querySelectorAll('.qp-model-table-wrap tr[data-model-pair-key]').length === count, openai.length);
    const pairs = await page.locator('.qp-model-table-wrap tr[data-model-pair-key]').evaluateAll(rows => rows.map(row => JSON.parse(row.getAttribute('data-model-pair-key')!)));
    assert.ok(pairs.some(pair => pair[1] === 'openai') && pairs.some(pair => pair[1] === 'openrouter'), 'Maker filter must retain both routes');
    const selected = list.locator('[data-vendor="openai"]'); assert.equal(await selected.getAttribute('aria-pressed'), 'true');
    assert.equal(await selected.evaluate(element => element === document.activeElement), true, 'Keyboard maker selection must restore focus after filtered data loads');
    await selected.focus(); await page.keyboard.press('Enter'); await settled(page, pending);
    route = new URLSearchParams(new URL(page.url()).hash.split('?')[1]); assert.equal(route.get('vendor'), null);
    assert.equal(await list.getAttribute('data-group-mode'), 'vendor');
    assert.equal(await list.locator('[data-vendor="openai"]').evaluate(element => element === document.activeElement), true, 'Clearing a maker filter must restore focus to its card');
    const providerReply = page.waitForResponse(response => { const url = new URL(response.url()); return url.pathname === '/api/models' && url.searchParams.get('provider') === 'openrouter' && !url.searchParams.has('vendor'); });
    await page.locator('.qp-model-toolbar select').first().selectOption('openrouter');
    await providerReply; await settled(page, pending);
    const makerWithinRoute = list.locator('[data-vendor="openai"]');
    await makerWithinRoute.waitFor();
    const intersectionReply = page.waitForResponse(response => { const url = new URL(response.url()); return url.pathname === '/api/models' && url.searchParams.get('provider') === 'openrouter' && url.searchParams.get('vendor') === 'openai'; });
    await makerWithinRoute.click(); await intersectionReply; await settled(page, pending);
    route = new URLSearchParams(new URL(page.url()).hash.split('?')[1]);
    assert.equal(route.get('vendor'), 'openai'); assert.equal(route.get('provider'), 'openrouter');
    const intersectedPairs = await page.locator('.qp-model-table-wrap tr[data-model-pair-key]').evaluateAll(rows => rows.map(row => JSON.parse(row.getAttribute('data-model-pair-key')!)));
    assert.deepEqual(intersectedPairs, [['GPT-5.x','openrouter']], 'Combined filters must retain the exact routed maker intersection');
    const clearReply = page.waitForResponse(response => { const url = new URL(response.url()); return url.pathname === '/api/models' && url.searchParams.get('provider') === 'openrouter' && !url.searchParams.has('vendor'); });
    await list.locator('[data-vendor="openai"]').click(); await clearReply; await settled(page, pending);
    route = new URLSearchParams(new URL(page.url()).hash.split('?')[1]); assert.equal(route.get('vendor'), null); assert.equal(route.get('provider'), 'openrouter');
    await mode.getByRole('button', { name:messages['redesign.modelsProvider'], exact:true }).click();
    assert.equal(await list.getAttribute('data-group-mode'), 'provider');
    const providerCard = list.locator('[data-provider="openrouter"]'); assert.equal(await providerCard.getAttribute('aria-pressed'), 'true');
    await providerCard.focus(); await page.keyboard.press('Enter'); await settled(page, pending);
    assert.equal(await list.locator('[data-provider="openrouter"]').evaluate(element => element === document.activeElement), true, 'Clearing the provider filter must restore focus to its card');
    const legacyPattern = '**/api/models?*';
    await page.route(legacyPattern, async intercepted => {
      const response = await intercepted.fetch(), body = await response.json();
      if (body.trends) delete body.trends.vendors;
      await intercepted.fulfill({ response, json:body });
    });
    try {
      await page.goto(home, { waitUntil:'domcontentloaded' });
      await page.reload({ waitUntil:'domcontentloaded' });
      await page.locator('.qp-model-table-wrap tbody tr').first().waitFor(); await settled(page, pending);
      await mode.getByRole('button', { name:messages['redesign.modelsVendor'], exact:true }).click();
      const legacyMaker = list.locator('[data-vendor="openai"]'); await legacyMaker.waitFor();
      assert.equal(await legacyMaker.locator('.qp-model-provider-spark').count(), 0, 'Older daemon without maker history must not invent a sparkline');
      assert.equal(await legacyMaker.locator('.qp-bar').count(), 1, 'Older daemon retains the known scoped share');
    } finally { await page.unroute(legacyPattern); }
    let release!: () => void, entered!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    const held = new Promise<void>(resolve => { entered = resolve; });
    await page.route(legacyPattern, async intercepted => {
      const url = new URL(intercepted.request().url());
      if (url.searchParams.get('vendor') === 'openai') { entered(); await gate; }
      await intercepted.continue();
    });
    try {
      await list.locator('[data-vendor="openai"]').focus(); await page.keyboard.press('Enter');
      await Promise.race([held, new Promise<never>((_resolve, reject) => setTimeout(() => reject(new Error('Maker response was not held')), 10000))]);
      const search = page.locator('.qp-model-search input'); await search.focus();
      release(); await settled(page, pending);
      await list.locator('[data-vendor="openai"]').waitFor();
      assert.equal(await search.evaluate(element => element === document.activeElement), true, 'A later user focus move must not be stolen by a delayed maker response');
    } finally { release(); await page.unroute(legacyPattern); }
    modelMakerChecks.push({ lang, theme, routes:['openai','openrouter'], maker:'openai', keyboard:true, responsive:[390,900,1280,1672], intersection:true, legacyFallback:true, focusRestore:true, focusMovePreserved:true });
  } finally {
    db.prepare('DELETE FROM usage_event WHERE dedup_key=?').run(key);
  }
}

async function checkAlerts(page: Page, lang: string, theme: string, pending: Set<Request>) {
  await page.setViewportSize({ width: 1672, height: 941 }); await page.evaluate(() => scrollTo(0, 0));
  const bottom = await page.locator('.qp-alert-layout').evaluate(element => element.getBoundingClientRect().bottom + scrollY);
  const geometry = await page.locator('.qp-alert-main').evaluate(element => Array.from(element.children).map(child => { const rect = child.getBoundingClientRect(); return { className: (child as HTMLElement).className, top: rect.top, bottom: rect.bottom, height: rect.height }; }));
  assert.ok(bottom <= 941, `Alerts occupied panels exceed viewport: ${JSON.stringify({ bottom, geometry })}`);
  referenceDetailRegions.push({ page: 'alerts', lang, theme, regions: await page.evaluate(() => Object.fromEntries(['.qp-alert-top', '.qp-alert-header', '.qp-alert-summary', '.qp-alert-chart', '.qp-alert-forecast', '.qp-alert-forecast-reading', '.qp-alert-forecast-orb', '.qp-alert-forecast-facts', '.qp-alert-forecast-warning', '.qp-alert-guidance', '.qp-alert-guidance-heading', '.qp-alert-guidance-list', '.qp-alert-guidance-list>li:first-child', '.qp-alert-history', '.qp-alert-history-heading'].map(selector => {
    const element = document.querySelector(selector);
    if (!element) return [selector, null];
    const { x, y, width, height, bottom } = element.getBoundingClientRect();
    return [selector, { x, y, width, height, bottom }];
  }))) });
  assert.deepEqual(await page.locator('.qp-alert-rules [data-threshold]').allTextContents(), ['50%', '80%', '95%']);
  const copy = lang === 'th' ? th : en;
  const overviewResult = await daemon.inject({ method: 'GET', url: '/api/overview', headers: { 'x-quotapulse-token': 'stable-capture-test' } });
  const overview = overviewResult.json<Overview>();
  const risks = getQuotaRiskModel(overview.limits, overview.settings.hidden_subscriptions, overview.now).risks;
  const riskRows = page.locator('.qp-alert-risk>ul>li[data-level]');
  const riskLayout = await riskRows.evaluateAll(rows => rows.map(row => {
    const box = row.getBoundingClientRect(), region = row.parentElement!.getBoundingClientRect();
    return { height: box.height, visible: box.top >= region.top && box.bottom <= region.bottom };
  }));
  if (risks.length <= 4) assert.ok(riskLayout.every(row => row.visible), 'Current native risks must fit without clipping the last row');
  if (lang === 'en') assert.ok(riskLayout.every(row => row.height <= 50), 'Native English risk rows follow the source48px density');
  for (const row of await riskRows.all()) {
    assert.equal(await row.locator(':scope>a').getAttribute('aria-label'), copy['redesign.alertOpenProvider']);
    assert.equal(await row.locator(':scope>a>span').textContent(), copy['redesign.alertGuidanceView']);
  }
  const summaryCount = await page.locator('[data-summary="redesign.alertCurrent"] strong').innerText();
  for (const level of ['critical', 'warning', 'info', 'stale', 'all']) {
    const button = page.locator(`.qp-alert-risk-filters button[data-level="${level}"]`);
    await button.click();
    assert.equal(await button.getAttribute('aria-pressed'), 'true');
    assert.equal(await riskRows.count(), risks.filter(risk => level === 'all' || risk.level === level).length, 'Filtered rows must match actual quota risks');
    assert.equal(await page.locator('[data-summary="redesign.alertCurrent"] strong').innerText(), summaryCount, 'Filtering must not change global risk count');
  }
  const search = page.locator('.qp-alert-risk-search input');
  if (risks.length) {
    await search.fill(risks[0].owner);
    assert.deepEqual(await riskRows.evaluateAll(rows => rows.map(row => row.getAttribute('data-owner'))), risks.filter(risk => risk.owner.toLowerCase().includes(risks[0].owner.toLowerCase()) || [risk.title, risk.window, risk.reading.subscription_provider, risk.reading.account_provider].some(value => value?.toLowerCase().includes(risks[0].owner.toLowerCase()))).map(risk => risk.owner));
  }
  await search.fill('no-matching-quota-owner-7654321');
  assert.equal(await riskRows.count(), 0);
  await page.getByText(copy['redesign.alertNoMatch'], { exact: true }).waitFor();
  await search.fill('');
  const sort = page.locator('.qp-alert-risk-toolbar select');
  await sort.selectOption('recent');
  assert.deepEqual(await riskRows.evaluateAll(rows => rows.map(row => [row.getAttribute('data-owner'), row.getAttribute('data-window')])), [...risks].sort((a,b) => b.reading.last_seen_at-a.reading.last_seen_at || a.title.localeCompare(b.title)).map(risk => [risk.owner, risk.window]));
  await sort.selectOption('severity');
  await settled(page, pending);
  const forecastSelect = page.locator('.qp-alert-chart select');
  const initialWindow = await forecastSelect.inputValue();
  const forecastStates = new Set<string>();
  const forecastWindows: string[] = [];
  const keys = await forecastSelect.locator('option').evaluateAll(options => options.map(option => (option as HTMLOptionElement).value));
  for (const key of keys) {
    if (await forecastSelect.inputValue() !== key) {
      await forecastSelect.selectOption(key);
      await page.waitForFunction(key => document.querySelector('.qp-alert-chart')?.getAttribute('data-history-key') === key, key);
      await settled(page, pending);
    }
    const [owner, window] = JSON.parse(key) as [string, string];
    const params = new URLSearchParams({ subscription_key: owner, window_kind: window, from: String(Math.max(0, fixedNow - 30 * 86_400_000)), to: String(fixedNow + 1) });
    const quotaResponse = await daemon.inject({ method: 'GET', url: `/api/quota-history?${params}`, headers: { 'x-quotapulse-token': 'stable-capture-test' } });
    assert.equal(quotaResponse.statusCode, 200);
    const quota = quotaResponse.json<QuotaHistoryResponse>();
    forecastStates.add(quota.reader?.forecast.status ?? 'unknown');
    if (quota.reader?.forecast.status === 'ready' && quota.reader.forecast.projectedFullAt != null) forecastWindows.push(key);
    const expected = quota.reader?.forecast.status === 'ready' && quota.reader.forecast.projectedFullAt != null
      ? new Intl.NumberFormat(lang === 'th' ? 'th-TH' : 'en-US', { maximumFractionDigits: 1 }).format(Math.max(0, (quota.reader.forecast.projectedFullAt - fixedNow) / 86_400_000))
      : lang === 'th' ? 'ไม่ทราบ' : 'Unknown';
    assert.equal(await page.getByTestId('alert-forecast-days').textContent(), expected, 'Forecast days differ from daemon result');
      const facts = page.locator('.qp-alert-forecast-facts');
    const clock = new Intl.DateTimeFormat(lang === 'th' ? 'th-TH' : 'en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    const projected = quota.reader?.forecast.status === 'ready' && quota.reader.forecast.projectedFullAt != null
      ? clock.format(quota.reader.forecast.projectedFullAt) : copy['redesign.alertForecastUnknown'];
    assert.deepEqual(await facts.locator('dt').allTextContents(), [copy['redesign.projected'], copy['redesign.alertReset']]);
    assert.deepEqual(await facts.locator('dd').allTextContents(), [projected, quota.reader?.resetAt == null ? '--' : clock.format(quota.reader.resetAt)], 'Adjacent forecast dates differ from selected daemon reader');
    assert.ok((await facts.locator('small').innerText()).includes(quota.reader!.origin), 'Forecast reader origin disappeared from adjacent facts');
    const fullAt = quota.reader?.forecast.status === 'ready' ? quota.reader.forecast.projectedFullAt : null;
    const resetAt = quota.reader?.resetAt;
    const guidance = page.locator('.qp-alert-guidance-list');
    assert.deepEqual(await guidance.locator('li').evaluateAll(rows => rows.map(row => row.getAttribute('data-guidance'))), ['quota', 'reset', 'reader', 'notifications']);
    const ownerHref = `#providers?${new URLSearchParams({ owner, window })}`;
    for (const action of ['quota', 'reset']) assert.equal(await guidance.locator(`[data-guidance="${action}"] a`).getAttribute('href'), ownerHref, 'Guidance must follow the selected quota');
    assert.equal(await guidance.locator('[data-guidance="reset"] p').innerText(), resetAt != null && resetAt > fixedNow ? `${copy['redesign.alertGuidanceReportedReset']} ${clock.format(resetAt)}` : copy['redesign.alertGuidanceResetUnknown']);
    if (quota.reader?.sourceId != null) assert.equal(await guidance.locator('[data-guidance="reader"] a').getAttribute('href'), `#settings?section=diagnostics&source=${quota.reader.sourceId}`, 'Diagnostics must identify the actual selected reader');
    assert.equal(await guidance.locator('[data-guidance="notifications"] a').getAttribute('href'), '#settings');
    const beforeReset = fullAt != null && resetAt != null && fullAt < resetAt;
    const warning = page.locator('.qp-alert-forecast-warning');
    assert.equal(await warning.count(), beforeReset ? 1 : 0, 'Forecast warning must follow the selected daemon forecast');
    if (beforeReset) {
      assert.equal(await warning.locator('strong').innerText(), copy['redesign.alertForecast']);
      assert.equal(await warning.locator(':scope > div > span').innerText(), `${resetAt - fullAt < 60_000 ? '<1m' : countdown(resetAt, fullAt)} ${copy['redesign.beforeReset']}`);
    }
  }
  assert.ok(forecastStates.has('ready'), 'Ready forecast fixture was not checked');
  assert.ok([...forecastStates].some(status => status !== 'ready'), 'Unavailable forecast fixture was not checked');
  assert.equal(initialWindow, forecastWindows[0] ?? keys[0], 'Alerts should default to the first quota window with an API-backed forecast');
  if (await forecastSelect.inputValue() !== initialWindow) {
    await forecastSelect.selectOption(initialWindow);
    await page.waitForFunction(key => document.querySelector('.qp-alert-chart')?.getAttribute('data-history-key') === key, initialWindow);
    await settled(page, pending);
  }
  for (const [threshold, color] of [[80, '--qp-warning'], [95, '--qp-danger']] as const) {
    const swatch = await page.locator(`.qp-alert-rules [data-threshold="${threshold}"]`).first().evaluate((element, color) => ({ actual: getComputedStyle(element).color, expected: getComputedStyle(document.querySelector('.qp-redesign')!).getPropertyValue(color).trim() }), color);
    assert.deepEqual(rgb(swatch.actual), rgb(swatch.expected));
  }
  const response = await daemon.inject({ method: 'GET', url: '/api/alerts?limit=100', headers: { 'x-quotapulse-token': 'stable-capture-test' } });
  assert.equal(response.statusCode, 200); const events = response.json<{ events: AlertEvent[] }>().events;
  const items = page.locator('.qp-alert-history li'); assert.equal(await items.count(), events.length);
  for (const [index, event] of events.entries()) {
    assert.equal(await items.nth(index).locator('.qp-alert-event-threshold').innerText(), `${event.threshold}%`);
    assert.ok((await items.nth(index).locator('strong').innerText()).includes(event.subscription_display_name ?? event.display_name));
  }
  const more = page.locator('.qp-alert-history button'); const originalLabel = await more.innerText();
  const expanded = page.waitForResponse(response => response.url().includes('/api/alerts?limit=500'));
  await more.focus(); await page.keyboard.press('Enter'); assert.equal((await expanded).status(), 200); await settled(page, pending);
  assert.notEqual(await more.innerText(), originalLabel);
  const collapsed = page.waitForResponse(response => response.url().includes('/api/alerts?limit=100'));
  await page.keyboard.press('Enter'); assert.equal((await collapsed).status(), 200); await settled(page, pending);
  assert.equal(await more.innerText(), originalLabel);
  assert.ok(events.length > 0);
  const pattern = '**/api/alerts?*';
  for (const state of ['large', 'empty']) {
    const fixture = state === 'empty' ? [] : Array.from({ length: 60 }, (_, index) => ({ ...events[index % events.length], id: 1000 + index }));
    await page.route(pattern, route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ events: fixture }) }));
    try {
      await page.goto(`http://127.0.0.1:7804/?alert-history=${state}#alerts`, { waitUntil: 'domcontentloaded' });
      await page.locator('.qp-alert-history').waitFor(); await settled(page, pending);
      assert.equal(await page.locator('.qp-alert-history li').count(), fixture.length);
      assert.ok(await page.locator('.qp-alert-layout').evaluate(element => element.getBoundingClientRect().bottom + scrollY <= 941));
      const list = page.locator('.qp-alert-history ol');
      if (state === 'empty') assert.equal(await list.count(), 0);
      else {
        await list.focus(); await page.keyboard.press('End'); await page.waitForTimeout(300);
        assert.ok(await list.evaluate(element => element.scrollTop > 0));
        assert.ok(await list.evaluate(element => element.lastElementChild!.getBoundingClientRect().bottom <= element.getBoundingClientRect().bottom + 1));
        for (const width of [390, 900, 1280]) { await page.setViewportSize({ width, height: 941 }); assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true); }
        await page.setViewportSize({ width: 1672, height: 941 });
      }
    } finally { await page.unroute(pattern); }
  }
  const notificationPattern = '**/api/notification-settings';

  for (const quietEnd of [420, 1320]) {
    const settings = { enabled: false, snooze_until: fixedNow + 3_600_000, quiet_start: 1320, quiet_end: quietEnd, updated_at: fixedNow };
    await page.route(notificationPattern, route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(settings) }));
    try {
      await page.goto(`http://127.0.0.1:7804/?notification-guidance=${quietEnd}#alerts`, { waitUntil: 'domcontentloaded' });
      await page.locator('.qp-alert-guidance-list').waitFor(); await settled(page, pending);
      const text = await page.locator('[data-guidance="notifications"] p').innerText();
      assert.ok(text.includes(copy['redesign.alertGuidanceNotificationsOff']));
      assert.ok(text.includes(copy['redesign.alertGuidanceSnoozedUntil']));
      assert.equal(text.includes(copy['redesign.alertGuidanceQuietHours']), quietEnd !== 1320, 'Equal quiet-hour endpoints disable the quiet window');
      if (quietEnd === 420) assert.ok(text.includes('22:00–07:00'));
      assert.ok(await page.locator('.qp-alert-layout').evaluate(element => element.getBoundingClientRect().bottom + scrollY <= 941), 'Long notification facts must remain in the native frame');
    } finally { await page.unroute(notificationPattern); }
  }
  alertChecks.push({ lang, theme, bottom, events: events.length, expandedEvents: 60, keyboardScrolled: true, empty: true, selectedGuidance: true, notificationGuidance: true });
}

async function checkHistoryDetails(page: Page, lang: string, theme: string, pass: number, pending: Set<Request>) {
  const history = page.getByTestId('usage-history');
  const trigger = history.locator('tbody tr').first().getByRole('button');
  if (await page.locator('[data-history-detail-rail]').count()) {
    assert.equal(await history.locator('tr[data-selected=true]').count(), 1, 'History opens with one recorded event selected');
  }
  // Explicit user selection establishes the return target; initial auto-selection
  // legitimately returns to the table rather than an unopened record button.
  const eventId = Number((await trigger.innerText()).slice(1));
  await trigger.focus(); await page.keyboard.press('Enter');
  const response = await daemon.inject({ method: 'GET', url: `/api/usage-events?from=0&to=${fixedNow}&limit=50`, headers: { 'x-quotapulse-token': 'stable-capture-test' } });
  assert.equal(response.statusCode, 200);
  const records = response.json<UsageEventsResponse>().rows;
  const badgeRows = await history.locator('tbody tr[data-history-record]').evaluateAll(elements => elements.map(element => {
    const badge = element.querySelector('.qp-history-kind-badge');
    const cell = badge?.closest('td');
    const bounds = badge?.getBoundingClientRect(), cellBounds = cell?.getBoundingClientRect();
    return { id: JSON.parse(element.getAttribute('data-history-record')!)[0] as number,
      grain: badge?.getAttribute('data-grain'), text: badge?.textContent,
      contained: !!bounds && !!cellBounds && bounds.right <= cellBounds.right + 1 && bounds.bottom <= cellBounds.bottom + 1 };
  }));
  const labels = lang === 'th' ? th : en;
  for (const badge of badgeRows) {
    const record = records.find(item => item.event_id === badge.id);
    assert.ok(record, `Visible history record ${badge.id} must exist in the API response`);
    assert.equal(badge.grain, record.grain, 'History badge must use the recorded grain');
    assert.equal(badge.text, labels[`history.${record.grain}`], 'History badge text must describe the actual record type');
    assert.ok(badge.contained, 'History badge must fit in its cell');
    const basis = record.cost_usd !== null && ['native','computed','estimated'].includes(record.cost_source)
      ? record.cost_source as 'native' | 'computed' | 'estimated' : 'unknownCost';
    const cost = history.locator('tbody tr').filter({ has: page.getByRole('button', { name: `${labels['history.detail']} ${badge.id}`, exact: true }) }).locator('.qp-history-row-cost');
    assert.equal(await cost.getAttribute('data-cost-basis'), basis);
    assert.equal(await cost.locator('small').getAttribute('title'), labels[`history.${basis}`]);
    assert.equal(await cost.locator('small>span[aria-hidden]').innerText(), labels[`history.costShort.${basis}`]);
    assert.equal(await cost.locator('.qp-history-row-cost-amount').innerText() === '—', basis === 'unknownCost');
  }
  const row = records.find(item => item.event_id === eventId);
  assert.ok(row);
  const dialog = page.locator('[data-history-detail-rail]'); await dialog.waitFor();
  assert.equal(await history.locator('dialog').count(), 0, 'Redesign details use a nonmodal aside');
  assert.equal(await dialog.getAttribute('role'), null);
  assert.equal(await dialog.evaluate(element => element.tagName), 'ASIDE');
  const recordedAt = dialog.locator('.qp-history-detail-record-meta time');
  assert.equal(await recordedAt.getAttribute('datetime'), new Date(row.timestamp_ms).toISOString());
  assert.equal(await recordedAt.innerText(), new Intl.DateTimeFormat(lang === 'th' ? 'th-TH' : 'en-US', {
    timeZone: 'Asia/Bangkok', month: 'short', day: 'numeric', year: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).format(row.timestamp_ms));

  assert.equal(await history.locator('tr[data-selected=true]').count(), 1);
  assert.equal(await history.locator('tr[data-selected=true] button').innerText(), `#${eventId}`);
  const groups = dialog.locator('.qp-history-detail-groups section'); assert.equal(await groups.count(), 4);
  const tokens = dialog.locator('[data-group="history.tokenBreakdown"] dd');
  for (const [index, value] of [row.total_tokens, row.input_tokens, row.cached_input_tokens, row.cache_write_tokens, row.output_tokens, row.reasoning_tokens].entries()) {
    assert.equal(await tokens.nth(index).innerText(), formatTokens(value));
    assert.equal(await tokens.nth(index).getAttribute('aria-label'), String(value));
    assert.equal(await tokens.nth(index).getAttribute('title'), value.toLocaleString(lang, { maximumFractionDigits: 20 }));
  }
  for (const value of [row.project, row.harness, row.provider, row.vendor, row.model]) assert.ok((await groups.first().innerText()).includes(value));
  const ownerData = (await daemon.inject({ method: 'GET', url: '/api/overview', headers: { 'x-quotapulse-token': 'stable-capture-test' } })).json<Overview>();
  const harnessOwner = ownerData.harnesses.find(harness => harness.harness === row.harness && harness.source_ids.includes(row.source_id));
  assert.ok(harnessOwner, 'Selected recorded source has no harness ownership metadata');
  const harnessMark = dialog.locator('.qp-history-detail-identity[data-field="3"] svg').first();
  assert.equal(await harnessMark.count(), 1, 'Known recorded harness must display its dedicated glyph');
  if (['hermes', 'codex', 'claude-code', 'opencode'].includes(row.harness)) assert.equal(await harnessMark.getAttribute('data-dashboard-harness'), row.harness, 'Dashboard glyph follows the recorded harness identity');
  if (harnessOwner.vendor !== row.vendor) {
    const modelMark = dialog.locator('.qp-history-detail-identity[data-field="6"] svg').first();
    assert.notEqual(await harnessMark.innerHTML(), await modelMark.innerHTML(), 'Harness owner mark was replaced with the routed model maker');
  }
  await page.evaluate(() => window.scrollTo(0, 0)); await settled(page, pending);
  // Exercise the same layout reads before both selected History screenshots.
  const rail = (await dialog.boundingBox())!;
  const content = (await history.boundingBox())!;
  const backdrop = await page.locator(':modal').count();
  assert.ok(Math.abs(rail.x - 1374) <= 8, 'History detail rail differs from source desktop position estimate');
  assert.equal(rail.width, 288); assert.equal(rail.y, 60); assert.equal(rail.height, 867);
  const contentGap = rail.x - content.x - content.width;
  assert.ok(contentGap >= 8 && contentGap <= 16, `History content/detail gap: ${contentGap}`);
  assert.equal(backdrop, 0, 'History must not add a modal backdrop');
  const regions = await dialog.evaluate(element => Object.fromEntries(['.qp-history-detail-record-meta', '.qp-history-detail-identities', '.qp-history-detail-identity[data-field="2"]', '[data-group="history.tokenBreakdown"]', '[data-group="history.pricingSource"]'].map(selector => {
    const { x, y, width, height, bottom } = element.querySelector(selector)!.getBoundingClientRect();
    return [selector, { x, y, width, height, bottom }];
  })));
  if (pass === 0) {
    historyRailChecks.push({ lang, theme, ...rail, contentGap, transparentBackdrop: true });
    referenceDetailRegions.push({ page: 'history', lang, theme, regions });
  } else {
    const first = referenceDetailRegions.find(item => item.page === 'history' && item.lang === lang && item.theme === theme);
    assert.deepEqual(regions, first?.regions, 'Selected History detail regions changed between captures');
  }
  const filename = `history-selected-${lang}-${theme}.png`;
  await page.evaluate(() => { const focused = document.activeElement; if (focused instanceof HTMLElement) focused.blur(); });
  await page.mouse.move(0, 0);
  await page.waitForTimeout(200);
  await page.addStyleTag({ content: '*,*::before,*::after{transition:none!important;caret-color:transparent!important}' });
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  const screenshot = await page.screenshot({ path: resolve(output, pass === 0 ? filename : `repeat-${filename}`), animations: 'disabled' });
  if (pass === 0) cases.push({ page: 'history-selected', lang, theme, filename, sha256: sha(screenshot), semanticContrasts: [], checkedElements: ['API-matched recorded metadata', 'nonmodal detail rail', 'selected record'] });
  else await recordRepeatCapture(page, filename, screenshot);
  if (pass === 0) {
    for (const width of [390, 900, 1280]) {
      await page.setViewportSize({ width, height: 941 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      assert.equal(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth), true);
      const box = await dialog.boundingBox(); assert.ok(box && box.x >= 0 && box.x + box.width <= width);
      assert.equal(await dialog.evaluate(element => getComputedStyle(element).position), width >= 1280 ? 'fixed' : 'static', 'Detail rail follows its existing 1280px docking breakpoint');
      const disclosures = dialog.locator('.qp-history-detail-fold>summary');
      assert.equal(await dialog.locator('.qp-history-detail-fold[open]').count(), 0);
      await dialog.locator('.qp-history-detail-close').focus();
      for (const disclosure of await disclosures.all()) {
        await page.keyboard.press('Tab');
        assert.ok(await disclosure.evaluate(element => element === document.activeElement));
        await page.keyboard.press('Enter');
        assert.ok(await disclosure.evaluate(element => (element.parentElement as HTMLDetailsElement).open));
        if (width >= 1280) assert.deepEqual(await dialog.boundingBox(), box, 'Disclosures keep the docked rail within the same bounds');
        await page.keyboard.press('Space');
        assert.equal(await disclosure.evaluate(element => (element.parentElement as HTMLDetailsElement).open), false);
      }
      await page.keyboard.press('Tab');
      const copy = dialog.locator('.qp-history-detail-actions button');
      assert.ok(await copy.evaluate(element => element === document.activeElement), 'Keyboard reaches rail metadata action');
      const action = await copy.boundingBox(); assert.ok(action && action.y >= 0 && action.y + action.height <= 941, 'Narrow rail actions remain reachable');
    }
    // Stress only the compact text layout after canonical screenshots; this is
    // not an API fixture or a substituted value in production/reference captures.
    const compactToken = tokens.first().locator('span');
    const originalCompactToken = await compactToken.innerText();
    try {
      await compactToken.evaluate((element, value) => { element.textContent = value; }, formatTokens(1e12));
      assert.equal(await tokens.first().evaluate(element => element.scrollWidth <= element.clientWidth), true, 'Large History token count exceeds its tile');
      assert.equal(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth), true, 'Large History token count creates horizontal dialog overflow');
    } finally {
      await compactToken.evaluate((element, value) => { element.textContent = value; }, originalCompactToken);
    }
    await trigger.focus();
    assert.equal(await trigger.evaluate(element => element === document.activeElement), true, 'Nonmodal rail allows focus on background records');
  }
  await dialog.getByRole('button').first().focus();
  await page.keyboard.press('Escape'); await dialog.waitFor({ state: 'hidden' });
  assert.equal(await trigger.evaluate(element => element === document.activeElement), true);
  assert.equal(await history.locator('tr[data-selected=true]').count(), 0);
  if (pass === 0) historyChecks.push({ lang, theme, eventId, widths: [390, 900, 1280], modal: false, focusRestored: true });
  await page.setViewportSize({ width: 1672, height: 941 }); await page.evaluate(() => window.scrollTo(0, 0));
}
async function checkHistoryDensity(page: Page, lang: string, theme: string) {
  const history = page.getByTestId('usage-history');
  const region = history.locator('.qp-history-table');
  const geometry = await region.evaluate(element => {
    const box = element.getBoundingClientRect();
    const rows = [...element.querySelectorAll('tbody tr')];
    return {
      visibleRows: rows.filter(row => { const rect = row.getBoundingClientRect(); return rect.top >= box.top && rect.bottom <= box.bottom; }).length,
      records: rows.length,
      table: { top: box.top, bottom: box.bottom, headerHeight: element.querySelector('thead')!.getBoundingClientRect().height },
      firstRows: rows.slice(0, 10).map(row => { const rect = row.getBoundingClientRect(); return { top: rect.top, bottom: rect.bottom, height: rect.height }; }),
      cellContents: ['.qp-history-harness', '.qp-history-project', '.qp-history-provider', 'button'].map(selector => {
        const content = rows[0].querySelector(selector)!;
        const style = getComputedStyle(content);
        return { selector, height: content.getBoundingClientRect().height, lineHeight: style.lineHeight, verticalAlign: style.verticalAlign };
      }),
    };
  });
  const bottom = await history.locator('.qp-history-records').evaluate(element => element.getBoundingClientRect().bottom + scrollY);
  console.log('History occupied geometry', lang, theme, { bottom, ...geometry });
  console.log('History summary geometry', JSON.stringify(await history.locator('.qp-history-summary article').evaluateAll(elements => elements.map(element => ({ height: element.getBoundingClientRect().height, children: [...element.children].map(child => ({ tag: child.tagName, text: child.textContent, y: child.getBoundingClientRect().y, height: child.getBoundingClientRect().height, column: getComputedStyle(child).gridColumn, row: getComputedStyle(child).gridRow })) })))));
  assert.ok(bottom <= 941, `History pagination outside desktop viewport: ${bottom}`);
  assert.ok(geometry.visibleRows >= 10, `Fewer than ten complete History fixture rows: ${geometry.visibleRows}`);
  assert.equal(await history.locator('.qp-history-heading select').first().inputValue(), 'last30', 'History defaults to the concept 30-day view');
  const response = await daemon.inject({ method: 'GET', url: `/api/usage-events?from=${fixedNow - 30 * 86_400_000}&to=${fixedNow + 1}&limit=50`, headers: { 'x-quotapulse-token': 'stable-capture-test' } });
  assert.equal(response.statusCode, 200);
  const expectedRecords = response.json<UsageEventsResponse>().total;
  assert.equal(geometry.records, expectedRecords, 'Scrollable region dropped API records in the selected 30-day range');
  for (const row of response.json<UsageEventsResponse>().rows) {
    const rendered = region.locator('tbody tr').filter({ has: page.locator('button').filter({ hasText: new RegExp(`^#${row.event_id}$`) }) });
    assert.equal(await rendered.count(), 1, `Missing History record #${row.event_id}`);
    assert.equal(await rendered.locator('.qp-history-harness .qp-history-identity-label').textContent(), row.source_name, 'History keeps the complete source name');
    assert.equal(await rendered.locator('.qp-history-harness').getAttribute('title'), row.source_name, 'History keeps the source tooltip');
    assert.equal(await rendered.locator('.qp-history-project .qp-history-identity-label').textContent(), row.project ?? (lang === 'th' ? th : en)['redesign.unassigned'], 'History keeps the complete project identity');
    assert.equal(await rendered.locator('.qp-history-project').getAttribute('title'), row.project ?? (lang === 'th' ? th : en)['redesign.unassigned'], 'History keeps the project tooltip');
    for (const label of await rendered.locator('.qp-history-identity-label').all()) assert.equal(await label.evaluate(element => getComputedStyle(element).textOverflow), 'ellipsis');
    assert.equal(await rendered.locator('.qp-history-model-name').textContent(), row.model ?? '—', 'History preserves the raw API model name');
    assert.equal(await rendered.locator('.qp-history-model').getAttribute('title'), row.model, 'History preserves the complete model tooltip');
    assert.equal(await rendered.locator('.qp-history-model-maker').getAttribute('data-vendor'), row.vendor, 'History maker comes from vendor metadata independently of provider');
    assert.equal(await rendered.locator('.qp-history-model-maker').getAttribute('aria-hidden'), 'true');
  }
  referenceDetailRegions.push({ page: 'history-summary', lang, theme, regions: await history.locator('.qp-history-summary').evaluate(element => [...element.querySelectorAll('article')].map(article => {
    const plate = article.querySelector('i')!;
    const caption = article.querySelector('small');
    if (caption) {
      const a = plate.getBoundingClientRect(), b = caption.getBoundingClientRect();
      if (Math.min(a.right, b.right) > Math.max(a.left, b.left) && Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top)) throw new Error('History summary plate overlaps factual caption');
    }
    return Object.fromEntries([['article', article], ['plate', plate], ['label', article.querySelector('span')!], ['caption', caption]].map(([name, node]) => {
      if (!(node instanceof Element)) return [name, null];
      const { x, y, width, height, bottom } = node.getBoundingClientRect();
      return [name, { x, y, width, height, bottom }];
    }));
  })) });
  await region.focus(); await page.keyboard.press('End'); await page.waitForTimeout(300);
  assert.ok(await region.evaluate(element => element.scrollTop > 0), 'History region did not scroll with keyboard');
  const last = region.locator('tbody tr').last().getByRole('button');
  await last.focus(); await page.keyboard.press('Enter'); await page.locator('[data-history-detail-rail]').waitFor();
  assert.ok((await page.locator('#history-detail-title').innerText()).includes(await last.innerText()));
  await page.locator('[data-history-detail-rail]').getByRole('button').first().focus();
  await page.keyboard.press('Escape'); await page.locator('[data-history-detail-rail]').waitFor({ state: 'hidden' });
  assert.equal(await last.evaluate(element => element === document.activeElement), true);
  await region.evaluate(element => { element.scrollTop = 0; element.scrollLeft = 0; });
  await last.evaluate(element => element.blur()); await page.evaluate(() => scrollTo(0, 0));
  historyDensityChecks.push({ lang, theme, bottom, ...geometry, keyboardScrolled: true });
}
async function checkProviders(page: Page, lang: string, theme: string, pending: Set<Request>) {
  const providerUrl = page.url();
  const providerMessages = lang === 'th' ? th : en;
  const diagnostics = page.locator('.qp-provider-actions>a');
  assert.equal(await diagnostics.getAttribute('aria-label'), providerMessages['redesign.providerDiagnostics']);
  assert.equal(await diagnostics.getAttribute('href'), '#settings?section=diagnostics');
  await diagnostics.focus(); await page.keyboard.press('Enter');
  await page.getByTestId('production-settings').waitFor(); await settled(page, pending);
  assert.equal(await page.locator('.qp-settings-nav a[href="#settings?section=diagnostics"]').getAttribute('aria-current'), 'page');
  await page.getByRole('heading', { name: providerMessages['health.coverage'], exact: true }).waitFor();
  await page.goto(providerUrl, { waitUntil: 'domcontentloaded' });
  await page.getByTestId('production-providers').waitFor(); await settled(page, pending);

  await page.setViewportSize({ width: 1672, height: 941 });
  await page.evaluate(() => window.scrollTo(0, 0));
  const bottom = await page.locator('.qp-provider-bottom').evaluate(element => element.getBoundingClientRect().bottom);
  const geometry = await page.evaluate(() => ({ scrollY, documentHeight: document.documentElement.scrollHeight, viewport: { width: innerWidth, height: innerHeight }, cards: Array.from(document.querySelectorAll<HTMLElement>('.qp-provider-card')).map(element => ({ title: element.querySelector('.qp-provider-card-head button')?.textContent, hasQuota: element.dataset.hasQuota, top: element.getBoundingClientRect().top, bottom: element.getBoundingClientRect().bottom, height: element.getBoundingClientRect().height })), gridColumns: getComputedStyle(document.querySelector('.qp-provider-grid')!).gridTemplateColumns, panels: ['.qp-provider-header', '.qp-provider-grid', '.qp-provider-inspector', '.qp-provider-bottom'].map(selector => { const element = document.querySelector<HTMLElement>(selector); const rect = element?.getBoundingClientRect(); return { selector, exists: !!element, top: rect?.top, bottom: rect?.bottom, height: rect?.height, open: element instanceof HTMLDetailsElement ? element.open : undefined }; }) }));
  assert.ok(bottom <= 941, `Provider comparison/reader panels exceed viewport: ${JSON.stringify(geometry)}`);
  const withQuota = geometry.cards.filter(card => card.hasQuota === 'true');
  const withoutQuota = geometry.cards.filter(card => card.hasQuota === 'false');
  assert.equal(withQuota.length, 2);
  assert.equal(withoutQuota.length, 2);
  assert.ok(withoutQuota.every(card => card.height < Math.min(...withQuota.map(item => item.height))), 'Cards without a quota must not stretch to the height of adjacent quota cards');
  for (const card of await page.locator('.qp-provider-card[data-has-quota=false]').all()) {
    const bounds = await card.boundingBox();
    const footer = await card.locator('footer').boundingBox();
    assert.ok(bounds && footer && footer.y >= bounds.y && footer.y + footer.height <= bounds.y + bounds.height + 0.5, 'Compact cards retain their footer and controls');
  }
  referenceDetailRegions.push({ page: 'providers', lang, theme, regions: geometry });
  const result = await daemon.inject({ method: 'GET', url: '/api/overview', headers: { 'x-quotapulse-token': 'stable-capture-test' } });
  assert.equal(result.statusCode, 200);
  const data = result.json<Overview>();
  const expectedVendors = [...data.subscriptions.map(subscription => subscription.provider), ...data.sourceStatus.filter(source => source.account_key === null).map(source => source.vendor ?? 'unknown')].sort();
  const readerTable = page.getByRole('region', { name: providerMessages['redesign.providerReaderHealth'], exact: true });
  assert.equal(await readerTable.locator('tbody tr').count(), data.sourceStatus.length);
  assert.equal(await readerTable.locator('th[scope=col]').count(), 6);
  const stickyReaderHeader = await readerTable.evaluate(element => {
    const region = element as HTMLElement;
    const previousHeight = region.style.maxHeight;
    const previousScroll = region.scrollTop;
    try {
      const header = region.querySelector('th')!;
      region.style.maxHeight = '88px';
      const topBefore = header.getBoundingClientRect().top;
      region.scrollTop = region.scrollHeight;
      const topAfter = header.getBoundingClientRect().top;
      return { scrolled: region.scrollTop > 0, headerOffset: Math.abs(topAfter - topBefore) };
    } finally {
      region.style.maxHeight = previousHeight;
      region.scrollTop = previousScroll;
    }
  });
  assert.ok(stickyReaderHeader.scrolled && stickyReaderHeader.headerOffset < 1, 'Reader column labels must remain visible while rows scroll');
  await readerTable.focus();
  assert.ok(await readerTable.evaluate(element => element === document.activeElement && element.matches(':focus-visible')));
  const actualVendors = await page.locator('.qp-provider-card').evaluateAll(elements => elements.map(element => element.getAttribute('data-vendor') ?? 'unknown').sort());
  assert.deepEqual(actualVendors, expectedVendors, 'Provider card tint selector must use the card\'s actual vendor metadata');
  const latest = [1, 2].map(source => data.limits.filter(reading => reading.source_id === source && reading.window_kind === 'monthly').sort((a, b) => b.last_seen_at - a.last_seen_at)[0]);
  const rows = page.locator('.qp-provider-comparison-chart li'); assert.equal(await rows.count(), 2);
  const exclusions = page.locator('.qp-provider-exclusions');
  const exclusionSummary = exclusions.locator('summary');
  assert.equal(await exclusionSummary.innerText(), `2 ${providerMessages['redesign.providerExcluded']}`);
  await exclusionSummary.focus(); await page.keyboard.press('Enter');
  assert.equal(await exclusions.getAttribute('open'), '');
  assert.deepEqual(await exclusions.locator('li>span').allTextContents(), Array(2).fill(providerMessages['redesign.providerComparisonMissing']));
  const unavailableOwner = exclusions.locator('li>button').first();
  const unavailableTitle = await unavailableOwner.textContent();
  await unavailableOwner.focus(); await page.keyboard.press('Enter');
  assert.equal(await unavailableOwner.getAttribute('aria-pressed'), 'true');
  assert.ok((await page.locator('.qp-provider-detail h2').textContent())!.includes(unavailableTitle!));
  await exclusionSummary.focus(); await page.keyboard.press('Enter');
  assert.equal(await exclusions.getAttribute('open'), null);
  const visibleWindows = page.locator('.qp-provider-card .qp-provider-windows>div');
  assert.equal(await visibleWindows.count(), 5, 'Provider cards show every published quota window');
  assert.deepEqual(await visibleWindows.evaluateAll(elements => elements.map(element => element.getAttribute('data-window-kind')).sort()), ['5h', 'daily', 'monthly', 'monthly', 'weekly']);
  for (const [index, reading] of latest.entries()) {
    const bar = rows.nth(index).locator('.qp-bar');
    assert.equal(await bar.evaluate(element => element.style.getPropertyValue('--qp-quota-used')), `${reading.used_percent}%`);
    const heights = await bar.evaluate(element => ({ outer: element.getBoundingClientRect().height, inner: element.firstElementChild!.getBoundingClientRect().height }));
    assert.ok(Math.abs(heights.inner / heights.outer * 100 - reading.used_percent!) < 0.02);
    assert.ok((await rows.nth(index).locator('strong').textContent())!.includes(String(reading.used_percent)));
    const valueBox = await rows.nth(index).locator('strong').boundingBox();
    const barBox = await bar.boundingBox(); const nameBox = await rows.nth(index).locator('button').boundingBox();
    assert.ok(valueBox && barBox && nameBox && valueBox.y + valueBox.height <= barBox.y + barBox.height - heights.inner + 1 && nameBox.y >= barBox.y + barBox.height, 'Percent must sit above the observed bar and owner below its plot');
  }
  const emptyOwner = page.locator('.qp-provider-card[data-has-quota=false]').first().locator('.qp-provider-card-head button');
  const emptyTitle = await emptyOwner.textContent();
  await emptyOwner.focus(); await page.keyboard.press('Enter');
  assert.equal(await emptyOwner.getAttribute('aria-pressed'), 'true');
  assert.ok((await page.locator('.qp-provider-detail h2').textContent())!.includes(emptyTitle!));
  assert.ok((await page.locator('.qp-provider-detail').textContent())!.includes(providerMessages['redesign.providerNoQuota']));
  const last = rows.last().locator('button'); const owner = await last.locator('.qp-provider-comparison-name').textContent();
  const chartTop = await page.locator('.qp-provider-comparison-chart').evaluate(element => element.getBoundingClientRect().top + scrollY);
  await last.focus(); await page.keyboard.press('Enter');
  assert.equal(await last.getAttribute('aria-pressed'), 'true');
  assert.ok((await page.locator('.qp-provider-detail h2').textContent())!.includes(owner!));
  assert.equal(await page.locator('.qp-provider-inspector').getAttribute('open'), '');
  assert.equal(await page.locator('.qp-provider-detail').isVisible(), true);
  const inspectorToggle = page.locator('.qp-provider-inspector>summary');
  assert.ok(await inspectorToggle.evaluate(element => document.activeElement === element));
  assert.equal(await page.locator('.qp-provider-comparison-chart').evaluate(element => element.getBoundingClientRect().top + scrollY), chartTop);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.qp-provider-inspector').getAttribute('open'), null);
  assert.ok(await last.evaluate(element => document.activeElement === element));
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('.qp-provider-detail-windows>div').count(), 2, 'The owner inspector retains every quota window');
  await page.locator('.qp-provider-comparison select').selectOption('weekly');
  assert.equal(await visibleWindows.count(), 5, 'Changing the comparison window does not hide card quota rows');
  assert.equal(await page.locator('.qp-provider-detail-windows>div').count(), 2, 'Changing the comparison window does not hide owner detail');
  await page.locator('.qp-provider-comparison select').selectOption('monthly');
  await inspectorToggle.focus(); await page.keyboard.press('Enter');
  assert.equal(await page.locator('.qp-provider-detail').isVisible(), false);
  await inspectorToggle.focus(); await page.keyboard.press('Enter');
  assert.equal(await page.locator('.qp-provider-detail').isVisible(), true);
  for (const width of [390, 900, 1280]) {
    await page.setViewportSize({ width, height: 941 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `Provider horizontal overflow at ${lang}/${theme}/${width}px`);
  }
  const pattern = '**/api/overview';
  for (const state of ['unknown', 'expired', 'future', 'negative', 'tiny', 'no-readings'] as const) {
    const fixture = structuredClone(data);
    if (state === 'no-readings') fixture.limits = [];
    for (const reading of fixture.limits) {
      if (state === 'unknown') reading.used_percent = null;
      else if (state === 'expired') reading.resets_at = fixedNow - 1;
      else if (state === 'future') reading.observed_at = fixedNow + 1;
      else if (state === 'negative') reading.used_percent = -1;
      else reading.used_percent = reading.source_id === 1 ? 0.5 : 0;
    }
    await page.route(pattern, route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fixture) }));
    try {
      await page.setViewportSize({ width: 1672, height: 941 });
      await page.goto(`http://127.0.0.1:7804/?provider-check=${state}#providers`, { waitUntil: 'domcontentloaded' });
      await page.locator('.qp-provider-health').waitFor(); await settled(page, pending);
      if (state === 'no-readings') {
        assert.equal(await page.locator('.qp-provider-card[data-has-quota=false]').count(), data.subscriptions.length + data.sourceStatus.filter(source => source.account_key === null).length);
        const grid = await page.locator('.qp-provider-grid').boundingBox();
        assert.ok(grid && grid.height < 360, 'An entirely empty quota grid must not reserve the tall-card height');
        assert.equal(await page.locator('.qp-provider-card footer a').count(), await page.locator('.qp-provider-card').count());
      }
      if (state !== 'tiny') { assert.equal(await page.locator('.qp-provider-comparison-chart li').count(), 0); assert.equal(await page.locator('.qp-provider-comparison-chart').count(), 0); }
      else {
        const heights = await page.locator('.qp-provider-comparison-chart li .qp-bar').evaluateAll(elements => elements.map(element => element.firstElementChild!.getBoundingClientRect().height));
        assert.equal(heights.length, 2); assert.ok(heights[0] > 0 && heights[0] < 1); assert.equal(heights[1], 0);
      }
      if (state === 'expired' || state === 'future') {
        await exclusionSummary.focus(); await page.keyboard.press('Enter');
        const reason = providerMessages[state === 'expired' ? 'redesign.providerComparisonExpired' : 'redesign.providerComparisonInvalidTime'];
        assert.equal(await exclusions.locator('li>span').filter({ hasText: reason }).count(), 2);
        const cardNotes = await page.locator('.qp-provider-windows [data-window-kind] small').allTextContents();
        assert.ok(cardNotes.length > 0 && cardNotes.every(note => note === reason));
      }
    } finally { await page.unroute(pattern); }
  }
  const dense = structuredClone(data);
  for (const [index, value] of [40, 56, 83, 0].entries()) {
    const key = `test:additional-provider:${index}`;
    const title = `Additional synthetic subscription ${index + 1}`;
    dense.subscriptions.push({ ...dense.subscriptions[0]!, account_key: key, subscription_key: key, display_name: title, subscription_display_name: title });
    dense.limits.push({ ...latest[0]!, source_id: 100 + index, account_key: key, subscription_key: key, used_percent: value });
  }
  await page.route(pattern, route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(dense) }));
  try {
    await page.goto('http://127.0.0.1:7804/?provider-check=dense#providers', { waitUntil: 'domcontentloaded' });
    await page.locator('.qp-provider-health').waitFor(); await settled(page, pending);
    assert.equal(await page.locator('.qp-provider-card').count(), 8);
    const compact = page.locator('.qp-provider-card[data-window-count="1"]');
    assert.equal(await compact.count(), 4);
    const sizes = await compact.evaluateAll(cards => cards.map(card => {
      const bounds = card.getBoundingClientRect();
      const rowPeers = [...card.parentElement!.querySelectorAll('.qp-provider-card[data-has-quota=true]')]
        .filter(peer => Math.abs(peer.getBoundingClientRect().top - bounds.top) <= 0.5);
      return {
        height: bounds.height,
        footerInside: card.querySelector('footer')!.getBoundingClientRect().bottom <= bounds.bottom,
        rowAligned: rowPeers.every(peer => Math.abs(peer.getBoundingClientRect().bottom - bounds.bottom) <= 0.5),
        rowHasLongerCard: rowPeers.some(peer => peer.getAttribute('data-window-count') !== '1'),
      };
    }));
    assert.ok(sizes.some(card => card.rowHasLongerCard) && sizes.some(card => !card.rowHasLongerCard));
    assert.ok(sizes.every(card => card.footerInside && card.rowAligned && (card.rowHasLongerCard || card.height < 245)),
      `Single-window cards align with the quota cards in their row and stay compact in compact rows: ${JSON.stringify(sizes)}`);
    assert.equal(await rows.count(), 6);
    const chart = await page.locator('.qp-provider-comparison-chart').boundingBox();
    assert.ok(chart && chart.y >= 0 && chart.y + chart.height <= 941, `Dense provider cards must leave the complete comparison in view: ${JSON.stringify(chart)}`);
    const fullOwnerNames = await rows.locator('.qp-provider-comparison-name').evaluateAll(elements => elements.every(element => element.getAttribute('title') === element.textContent));
    assert.ok(fullOwnerNames, 'Compact chart labels must retain the full owner name');
  } finally { await page.unroute(pattern); }
  providerChecks.push({ lang, theme, bottom, compared: latest.length, unavailable: true, expired: true, proportional: true });
}

async function checkProjectCards(page: Page, lang: string, theme: string, pending: Set<Request>) {
  await page.evaluate(() => scrollTo(0, 0));
  const primaryAction = await page.locator('.qp-project-header>button').evaluate(button => ({ rect: button.getBoundingClientRect().toJSON(), background: getComputedStyle(button).backgroundImage }));
  assert.equal(primaryAction.rect.x, 1506); assert.equal(primaryAction.rect.y, 78);
  assert.equal(primaryAction.rect.width, 147); assert.equal(primaryAction.rect.height, 42);
  assert.ok(primaryAction.background.includes('linear-gradient'), 'Real Refresh retains the reference primary-action plate');
  const month = new Date(fixedNow); month.setDate(1); month.setHours(0, 0, 0, 0);
  const query = new URLSearchParams({ detailed: '1', trends: '1', from: String(month.getTime()), to: String(fixedNow + 1) });
  const result = await daemon.inject({ method: 'GET', url: `/api/projects?${query}`, headers: { 'x-quotapulse-token': 'stable-capture-test' } });
  assert.equal(result.statusCode, 200);
  const data = result.json<DetailedProjectResponse>();
  const cards = page.locator('.qp-project-card');
  assert.equal(await cards.count(), 5);
  referenceDetailRegions.push({ page: 'projects', lang, theme, regions: await page.locator('.qp-project-layout').evaluate(element => Object.fromEntries(['.qp-project-card', '.qp-project-card .qp-project-icon', '.qp-project-card-identity>strong', '.qp-project-detail', '.qp-project-detail .qp-project-icon', '.qp-project-detail h2', '.qp-project-trend-panel', '.qp-project-rail'].map(selector => {
    const node = element.querySelector(selector)!; const { x, y, width, height, bottom } = node.getBoundingClientRect();
    return [selector, { x, y, width, height, bottom }];
  }))) });
  const bottom = await page.locator('.qp-project-cards').evaluate(element => element.getBoundingClientRect().bottom);
  const trendPanel = await page.locator('.qp-project-trend-panel').evaluate(element => {
    const panel = element.getBoundingClientRect();
    return { x: panel.x, width: panel.width, enclosed: Array.from(element.querySelectorAll('h3,svg,.qp-chart-access,.qp-footnote')).every(child => { const r = child.getBoundingClientRect(); return r.left >= panel.left && r.right <= panel.right + .1 && r.top >= panel.top && r.bottom <= panel.bottom + .1; }) };
  });
  assert.ok(Math.abs(trendPanel.x - 1137) <= 2 && Math.abs(trendPanel.width - 503) <= 2, `Project trend enclosure differs from original source horizontal geometry: ${JSON.stringify(trendPanel)}`);
  assert.ok(trendPanel.enclosed, 'Actual trend, scale, chart-data action and pricing coverage must stay inside the project trend enclosure');
  const sourceTopCards = await page.locator('.qp-project-card').evaluateAll(elements => elements.slice(0, 2).map(element => {
    const rect = element.getBoundingClientRect(); return { x: rect.x, width: rect.width };
  }));
  const sourceCardEstimates = [{ x: 243, width: 465 }, { x: 716, width: 396 }];
  assert.equal(sourceTopCards.length, sourceCardEstimates.length);
  for (const [index, card] of sourceTopCards.entries()) {
    assert.ok(Math.abs(card.x - sourceCardEstimates[index]!.x) <= 6 && Math.abs(card.width - sourceCardEstimates[index]!.width) <= 6,
      `Project card ${index + 1} differs from the reference top row: ${JSON.stringify(card)}`);
  }
  assert.ok(bottom <= 941, `Project card region exceeds canonical viewport: ${bottom}`);
  const railBottom = await page.locator('.qp-project-rail').evaluate(element => element.getBoundingClientRect().bottom);
  assert.ok(railBottom <= 941, `Project ranking rail exceeds canonical viewport: ${railBottom}`);
  const money = new Intl.NumberFormat(lang === 'th' ? 'th-TH' : 'en-US', { style: 'currency', currency: 'USD' });
  const tonesByProject = new Map<string, string>();
  for (const group of data.groups) {
    const card = cards.filter({ has: page.locator('.qp-project-card-identity>strong', { hasText: group.key! }) });
    assert.equal(await card.count(), 1);
    tonesByProject.set(JSON.stringify(group.key), (await card.getAttribute('data-tone'))!);
    assert.equal(await card.evaluate(element => element.querySelector('.qp-project-card-facts')!.getBoundingClientRect().bottom <= element.getBoundingClientRect().bottom - 1), true, 'Project facts are clipped by the card');
    const actual = await card.locator('.qp-project-spark>circle').evaluateAll(elements => elements.map(element => ({ at: Number(element.getAttribute('data-at')), value: Number(element.getAttribute('data-value')) })));
    const expected = Array.from({ length: Math.ceil((data.scope.to - data.scope.from) / data.trends!.bucketMs) }, (_, index) => {
      const at = data.scope.from + index * data.trends!.bucketMs;
      return { at, value: data.trends!.points.find(point => point.project === group.key && point.start === at)?.tokens ?? 0 };
    });
    assert.deepEqual(actual, expected);
    assert.equal(actual.reduce((sum, point) => sum + point.value, 0), group.tokens);
    const values = card.locator('.qp-project-card-money>span');
    for (const [index, amount, priced] of [[0, group.reported_native_usd, group.native_calls], [1, group.api_value_usd, group.computed_calls + group.estimated_calls]]) {
      const expected = priced === 0 ? (lang === 'th' ? 'ไม่ทราบ' : 'Unknown') : `${money.format(amount)}${priced < group.calls ? '+' : ''}`;
      assert.equal(await values.nth(index).locator('.qp-cost-value>span:first-child').textContent(), expected);
      assert.ok((await values.nth(index).locator('.qp-cost-value').getAttribute('title'))!.includes(`${priced} / ${group.calls}`));
    }
  }
  assert.ok(data.groups.some(group => group.native_calls === 0));
  assert.ok(data.groups.some(group => group.native_calls > 0 && group.native_calls < group.calls));
  const sortSelect = page.locator('.qp-project-toolbar select').last();
  await sortSelect.selectOption('recent'); await settled(page, pending);
  for (const group of data.groups) {
    const card = cards.filter({ has: page.locator('.qp-project-card-identity>strong', { hasText: group.key! }) });
    assert.equal(await card.getAttribute('data-tone'), tonesByProject.get(JSON.stringify(group.key)), 'Project identity tint changed when sorting cards');
  }
  await sortSelect.selectOption('tokens'); await settled(page, pending);
  // Keyboard selection must keep the existing detail/identity behavior.
  const last = cards.last(); const identity = await last.locator('.qp-project-card-identity>strong').textContent(); const lastTone = await last.getAttribute('data-tone');
  await last.focus(); await page.keyboard.press('Enter'); await settled(page, pending);
  const lastBounds = await last.boundingBox(); const regionBounds = await page.locator('.qp-project-cards').boundingBox();
  assert.ok(lastBounds && regionBounds && lastBounds.y >= regionBounds.y && lastBounds.y + lastBounds.height <= regionBounds.y + regionBounds.height + 1, 'Final project card is not keyboard reachable');
  assert.equal(await last.getAttribute('aria-pressed'), 'true');
  assert.ok((await page.locator('.qp-project-detail h2').textContent())!.includes(identity!));
  assert.equal(await page.locator('.qp-project-detail').getAttribute('data-tone'), lastTone, 'Selected project detail tint must match its card');
  await page.locator('.qp-project-search input').fill('no-such-synthetic-project');
  assert.equal(await cards.count(), 0);
  await page.locator('.qp-project-search input').fill('');
  const first = cards.filter({ has: page.locator('.qp-project-card-identity>strong', { hasText: 'QuotaPulse' }) });
  await first.click(); await settled(page, pending);
  const selectedRows = data.rows.filter(row => row.project === 'QuotaPulse');
  const panels = page.locator('.qp-project-identity-panel');
  assert.equal(await panels.count(), 2);
  assert.equal(await panels.nth(0).locator('.qp-project-identity-mark').count(), new Set(selectedRows.map(row => row.harness).filter(Boolean)).size);
  assert.equal(await panels.nth(1).locator('.qp-project-identity-mark').count(), new Set(selectedRows.map(row => row.provider).filter(Boolean)).size);
  const messages = lang === 'th' ? th : en;
  await page.getByRole('button', { name: messages['redesign.projectMetadataTab'], exact: true }).click();
  await settled(page, pending);
  assert.equal(await page.locator('.qp-project-full-breakdown li').count(), selectedRows.length);
  const actualBreakdown = await page.locator('.qp-project-full-breakdown li strong').allTextContents();
  const formatter = new Intl.NumberFormat(lang === 'th' ? 'th-TH' : 'en-US', { maximumFractionDigits: 0 });
  assert.deepEqual(actualBreakdown, selectedRows.map(row => formatter.format(row.tokens)));
  await page.getByRole('button', { name: messages['redesign.projectOverviewTab'], exact: true }).click();
  await settled(page, pending);
  await first.evaluate(element => (element as HTMLElement).blur()); await page.evaluate(() => window.scrollTo(0, 0));
  projectCardChecks.push({ lang, theme, cards: data.groups.length, bottom, unknownNative: data.groups.filter(group => group.native_calls === 0).length, stableIdentityTones: true, sourceTopCards });
}

async function settled(page: Page, pending: Set<Request>) {
  const deadline = performance.now() + 30_000;
  let idle = 0;
  while (idle < 12) {
    if (performance.now() >= deadline) {
      const waiting = [...pending].map(request => {
        const url = new URL(request.url()), origin = requestOrigins.get(request);
        return { method: request.method(), path: url.pathname, queryKeys: [...url.searchParams.keys()],
          routeAtStart: origin?.route, ageMs: origin ? Math.round(performance.now() - origin.started) : null,
          failure: request.failure()?.errorText ?? null };
      });
      assert.fail(`API requests did not settle: ${JSON.stringify(waiting)}`);
    }
    idle = pending.size === 0 ? idle + 1 : 0;
    await page.waitForTimeout(25);
  }
  await page.evaluate(async () => {
    await document.fonts.load('14px "Noto Sans Thai"', 'ไทย');
    await document.fonts.ready;
  });
  // Native form controls/compositor paints can outlive the last HTTP request.
  await page.waitForTimeout(1_000);
}

async function openRuntimeMapOptions(page: Page) {
  const disclosure = page.locator('.qp-runtime-options');
  if (await disclosure.getAttribute('open') === null) {
    await page.locator('.qp-runtime-options>summary').focus();
    await page.keyboard.press('Enter');
  }
  await page.locator('.qp-runtime-options[open]').waitFor();
}

async function closeRuntimeMapOptions(page: Page) {
  const disclosure = page.locator('.qp-runtime-options');
  if (await disclosure.getAttribute('open') !== null) {
    await page.locator('.qp-runtime-options>summary').focus();
    await page.keyboard.press('Enter');
  }
  await page.locator('.qp-runtime-options:not([open])').waitFor();
}

async function comparePixels(page: Page, first: Buffer, second: Buffer) {
  return page.evaluate(async ({ first, second }) => {
    // Inline decoding avoids tsx's nested-function __name helper in page context.
    const firstImage = new Image(); firstImage.src = `data:image/png;base64,${first}`;
    const secondImage = new Image(); secondImage.src = `data:image/png;base64,${second}`;
    await Promise.all([firstImage.decode(), secondImage.decode()]);
    const firstCanvas = new OffscreenCanvas(firstImage.width, firstImage.height);
    const secondCanvas = new OffscreenCanvas(secondImage.width, secondImage.height);
    const firstContext = firstCanvas.getContext('2d')!; firstContext.drawImage(firstImage, 0, 0);
    const secondContext = secondCanvas.getContext('2d')!; secondContext.drawImage(secondImage, 0, 0);
    const a = { width: firstImage.width, height: firstImage.height, pixels: firstContext.getImageData(0, 0, firstImage.width, firstImage.height).data };
    const b = { width: secondImage.width, height: secondImage.height, pixels: secondContext.getImageData(0, 0, secondImage.width, secondImage.height).data };
    if (a.width !== b.width || a.height !== b.height) throw new Error('Capture dimensions differ');
    let changedPixels = 0; let maxChannelDelta = 0;
    for (let index = 0; index < a.pixels.length; index += 4) {
      let changed = false;
      for (let channel = 0; channel < 4; channel++) {
        const delta = Math.abs(a.pixels[index + channel] - b.pixels[index + channel]);
        maxChannelDelta = Math.max(maxChannelDelta, delta); changed ||= delta !== 0;
      }
      if (changed) {
        changedPixels++;
      }
    }
    return { changedPixels, maxChannelDelta, pixelCount: a.width * a.height };
  }, { first: first.toString('base64'), second: second.toString('base64') });
}

async function recordRepeatCapture(page: Page, filename: string, screenshot: Buffer) {
  const item = cases.find(item => item.filename === filename);
  assert.ok(item, `Missing first capture: ${filename}`);
  item.repeatSha256 = sha(screenshot);
  const difference = await comparePixels(page, readFileSync(resolve(output, filename)), screenshot);
  item.changedPixels = difference.changedPixels;
  item.maxChannelDelta = difference.maxChannelDelta;
  // Collect every unmasked raster failure before failing the run.
  if (difference.maxChannelDelta > rasterTolerance.maxChannelDelta ||
      difference.changedPixels / difference.pixelCount > rasterTolerance.maxChangedPixelFraction) {
    rasterFailures.push({ filename, ...difference });
    console.error(`${filename}: capture differs beyond raster tolerance (${JSON.stringify(difference)})`);
  }
}

// WCAG relative luminance. Check computed CSS colors, rather than antialiased glyphs.
const rgb = (color: string) => color.startsWith('#') ? (color.length === 4 ? color.slice(1).split('').map(value => value + value).join('') : color.slice(1)).match(/../g)!.map(value => parseInt(value, 16)) : color.match(/[\d.]+/g)!.slice(0, 3).map(Number);
const luminance = (color: string) => rgb(color).map(value => value / 255).map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4).reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
const contrast = (foreground: string, background: string) => (Math.max(luminance(foreground), luminance(background)) + 0.05) / (Math.min(luminance(foreground), luminance(background)) + 0.05);
assert.deepEqual(rgb('#fff'), rgb('rgb(255, 255, 255)'));
assert.equal(contrast('#000', '#fff'), 21);
async function semanticContrast(page: Page) {
  const result = await page.evaluate(() => {
    const root = document.querySelector('.qp-redesign')!; const style = getComputedStyle(root);
    const colors = Object.fromEntries(['danger', 'warning', 'series', 'success', 'muted'].map(role => [role, style.getPropertyValue(`--qp-${role}`).trim()]));
    const backgrounds = [style.backgroundColor, style.getPropertyValue('--qp-panel').trim(), style.backgroundImage.match(/rgb\([^)]+\)/)![0]];
    const samples = [['danger', '.qp-alert-level[data-level=critical]'], ['warning', '.qp-alert-level[data-level=warning]'], ['series', '.qp-cost-chart-labels>span:nth-child(2)'], ['success', '.qp-daemon-badge[data-state=live]'], ['muted', '.qp-chart-scale>span']].flatMap(([role, selector]) => {
      const element = root.querySelector(selector); return element ? [{ role, selector, color: getComputedStyle(element).color }] : [];
    });
    return { colors, backgrounds, samples };
  });
  const semanticContrasts = Object.entries(result.colors).map(([role, color]) => ({ role, color, minimumRatio: Math.min(...result.backgrounds.map(background => contrast(color, background))) }));
  for (const item of semanticContrasts) assert.ok(item.minimumRatio >= 4.5, `${item.role}: insufficient text contrast (${item.minimumRatio})`);
  for (const sample of result.samples) assert.deepEqual(rgb(sample.color), rgb(result.colors[sample.role]), `${sample.selector}: semantic color was overridden`);
  return { semanticContrasts, checkedElements: result.samples.map(sample => sample.selector) };
}

async function checkChartAccess(page: Page, destination: 'live' | 'projects', lang: string, theme: string, pending: Set<Request>) {
  const headers = { 'x-quotapulse-token': 'stable-capture-test' };
  if (destination === 'live') {
    const result = await daemon.inject({ method: 'GET', url: `/api/trend?bucket=minute&group_by=none&from=${fixedNow - 1_800_000}&to=${fixedNow + 1}`, headers });
    assert.equal(result.statusCode, 200);
    const trend = result.json<MinuteTrendResponse>();
    const flowEvidence = await checkLiveTokenFlow(page, trend, lang, theme, pending, output);
    chartChecks.push({ page: destination, lang, theme, buckets: Math.floor((trend.to - 1) / 60000) - Math.floor(trend.from / 60000) + 1, tokens: trend.rows.reduce((sum, row) => sum + row.total_tokens, 0), flowEvidence });
    return;
  }
  const month = new Date(fixedNow); month.setDate(1); month.setHours(0, 0, 0, 0);
  const query = new URLSearchParams({ from: String(month.getTime()), to: String(fixedNow + 1), project: 'QuotaPulse' });
  const result = await daemon.inject({ method: 'GET', url: `/api/project-detail?${query}&limit=20&offset=0`, headers });
  assert.equal(result.statusCode, 200);
  const detail = result.json<ProjectDetailResponse>();
  const expected = Array.from({ length: Math.ceil((detail.scope.to - detail.scope.from) / detail.bucketMs) }, (_, index) => ({ at: detail.scope.from + index * detail.bucketMs, tokens: detail.points.find(point => point.start === detail.scope.from + index * detail.bucketMs)?.tokens ?? 0 }));
  const disclosure = page.locator('.qp-chart-data'); const summary = disclosure.locator('summary');
  await summary.focus(); await page.keyboard.press('Enter');
  assert.equal(await disclosure.getAttribute('open'), '');
  assert.equal(await disclosure.locator('table').isVisible(), true);
  const rows = await disclosure.locator('tbody tr').evaluateAll(elements => elements.map(element => ({ at: Number(element.getAttribute('data-at')), tokens: Number(element.getAttribute('data-value')), text: element.querySelector('td:last-child')!.textContent, stamp: element.querySelector('td:first-child')!.textContent, iso: element.querySelector('time')!.getAttribute('datetime') })));
  assert.deepEqual(rows.map(({ at, tokens }) => ({ at, tokens })), expected);
  const format = new Intl.NumberFormat(lang === 'th' ? 'th-TH' : 'en-US');
  for (const row of rows) { assert.equal(row.text, format.format(row.tokens)); assert.equal(row.iso, new Date(row.at).toISOString()); assert.equal(row.stamp, new Date(row.at).toLocaleString(lang === 'th' ? 'th-TH' : 'en-US')); }
  const maximum = Math.max(0, ...expected.map(point => point.tokens));
  assert.ok(expected.some(point => point.tokens === 1) && expected.some(point => point.tokens === 0), 'Tiny and zero bucket regression fixtures must be present');
  const points = await page.locator('.qp-project-trend>circle').evaluateAll(elements => elements.map(element => ({ at: Number(element.getAttribute('data-at')), tokens: Number(element.getAttribute('data-value')), cy: Number(element.getAttribute('cy')) })));
  assert.deepEqual(points.map(({ at, tokens }) => ({ at, tokens })), expected);
  points.forEach((point, index) => assert.ok(Math.abs(point.cy - (94 - 88 * expected[index].tokens / (maximum || 1))) < 0.0001, 'Project line point is not proportional to the API value'));
  if (theme === 'dark') {
    const accented = await page.locator('.qp-project-trend>circle[vector-effect="non-scaling-stroke"]').evaluateAll(elements => elements.map(element => ({
      at: Number(element.getAttribute('data-at')), value: Number(element.getAttribute('data-value')),
      paint: element.getAttribute('stroke'), width: element.getAttribute('stroke-width'),
      gradientExists: !!document.getElementById((element.getAttribute('stroke') ?? '').match(/^url\(#(.+)\)$/)?.[1] ?? ''),
    })));
    const indices = expected.length <= 7 ? expected.map((_, index) => index) : Array.from({ length: 7 }, (_, index) => Math.round(index * (expected.length - 1) / 6));
    assert.deepEqual(accented.map(({ at, value }) => ({ at, tokens: value })), indices.map(index => expected[index]), 'Visible marker accents must identify real API buckets');
    assert.ok(accented.every(point => point.gradientExists && point.width === '3'), 'Marker accents use a real gradient and screen-space stroke');
  }
  const axisValues = await page.locator('.qp-project-trend-axes .qp-trend-y>span').evaluateAll(elements => elements.map(element => ({ value: Number(element.getAttribute('data-axis-value')), label: element.textContent })));
  assert.deepEqual(axisValues.map(tick => tick.value), [maximum, maximum * .75, maximum * .5, maximum * .25, 0]);
  const axisNumber = new Intl.NumberFormat(lang === 'th' ? 'th-TH' : 'en-US', { notation: 'compact', maximumFractionDigits: 1 });
  for (const tick of axisValues) assert.equal(tick.label, axisNumber.format(tick.value));
  const axisDates = await page.locator('.qp-project-trend-axes .qp-trend-x>time').evaluateAll(elements => elements.map(element => ({ at: Number(element.getAttribute('data-axis-at')), index: Number(element.getAttribute('data-axis-index')), iso: element.getAttribute('datetime'), title: element.getAttribute('title') })));
  assert.equal(axisDates.length, 5);
  assert.equal(axisDates[0].at, expected[0].at); assert.equal(axisDates.at(-1)!.at, expected.at(-1)!.at);
  for (const tick of axisDates) {
    assert.equal(tick.at, expected[tick.index].at, 'Project date tick must identify its actual plotted bucket');
    assert.equal(tick.iso, new Date(tick.at).toISOString());
    assert.equal(tick.title, new Date(tick.at).toLocaleString(lang === 'th' ? 'th-TH' : 'en-US'));
  }
  for (const width of [390, 900, 1280]) {
    await page.setViewportSize({ width, height: 941 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${destination}: expanded data table overflows at ${width}`);
  }
  await summary.focus(); await page.keyboard.press('Enter'); assert.equal(await disclosure.getAttribute('open'), null);
  chartChecks.push({ page: destination, lang, theme, buckets: expected.length, tokens: expected.reduce((sum, point) => sum + point.tokens, 0) });
  trendInspectionChecks.push({ page: destination, lang, theme, result: await checkTrendInspection(page, expected.map(point => ({ at: point.at, value: point.tokens })), (lang === 'th' ? th : en)['redesign.tokens']) });
}

async function checkModelCostAccess(page: Page, destination: 'models' | 'cost', lang: string, theme: string, pending: Set<Request>) {
  const routes = destination === 'models'
    ? ['models?metric=tokens', 'models?metric=calls', 'models?metric=api_value_usd']
    : ['cost?basis=api&range=month', 'cost?basis=native&range=month&bucket=week', 'cost?basis=native&range=month&source=2'];
  const locale = lang === 'th' ? 'th-TH' : 'en-US';
  const number = new Intl.NumberFormat(locale);
  const money = new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD' });
  for (const route of routes) {
    await page.setViewportSize({ width: 1672, height: 941 });
    const responsePromise = page.waitForResponse(response => response.url().includes(destination === 'models' ? '/api/model-detail?' : '/api/cost-analysis?') && response.status() === 200);
    await page.goto(`http://127.0.0.1:7804/?chart-access=${encodeURIComponent(route)}#${route}`, { waitUntil: 'domcontentloaded' });
    const response = await responsePromise;
    // Query the daemon independently using the precise scope/identity requested by the UI.
    const result = await daemon.inject({ method: 'GET', url: new URL(response.url()).pathname + new URL(response.url()).search, headers: { 'x-quotapulse-token': 'stable-capture-test' } });
    assert.equal(result.statusCode, 200);
    const data = result.json<ModelDetailResponse | CostAnalysisResponse>();
    await page.locator('.qp-chart-data').waitFor(); await settled(page, pending);
    const collapsedBottom = await page.locator(destination === 'models' ? '.qp-model-detail' : '.qp-cost-layout').evaluate(element => element.getBoundingClientRect().bottom);
    if (destination === 'cost' && collapsedBottom >= 941) console.log('Cost overflow geometry', await page.locator('.qp-cost-top,.qp-cost-summary,.qp-cost-trend,.qp-cost-models,.qp-cost-projects,.qp-cost-sessions,.qp-cost-insights').evaluateAll(elements => elements.map(element => ({ className: element.className, top: element.getBoundingClientRect().top, height: element.getBoundingClientRect().height }))));
    assert.ok(collapsedBottom < 941, `${route}: collapsed detail outside viewport (${collapsedBottom})`);
    if (destination === 'cost') {
      const cost = data as CostAnalysisResponse;
      // Independently sampled dot centers in refs/cost.png; these represent identity, not rank.
      const sourcePalette = new Map([['openai', '#177af6'], ['anthropic', '#7a3cf6'], ['google', '#01bcf5'], ['deepseek', '#f78c3f']]);
      const pricedProviders = cost.providers.filter(row => row.pricedCalls > 0);
      const legendColors = await page.locator('.qp-cost-providers ol>li>i').evaluateAll(nodes => nodes.map(node => getComputedStyle(node).backgroundColor));
      assert.deepEqual(legendColors.map(rgb), pricedProviders.map(row => rgb(sourcePalette.get(row.provider?.toLowerCase() ?? '') ?? '#7d8ba0')), 'Cost legend colors must follow source provider identities regardless of actual rank');
      const legend = page.locator('.qp-cost-providers ol>li');
      const shareFormat = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 });
      const canonicalProviders = new Map([['openai', 'OpenAI'], ['anthropic', 'Anthropic'], ['google', 'Google'], ['deepseek', 'DeepSeek'], ['openrouter', 'OpenRouter']]);
      const costMessages = lang === 'th' ? th : en;
      const projection = page.locator('.qp-cost-summary article').filter({
        has: page.getByText(costMessages['redesign.costProjection'], { exact: true }),
      });
      assert.equal(await projection.locator('strong').innerText(), costMessages['redesign.unknownValue']);
      const projectionReason = route.includes('basis=native') ? 'redesign.costNativeProjection'
        : cost.totals.nonCallCalls > 0 ? 'redesign.costProjectionNonCall'
        : cost.totals.pricedCalls < cost.totals.allCalls ? 'redesign.costProjectionIncompleteValue'
        : 'redesign.costProjectionUnavailable';
      assert.equal(await projection.locator('small').innerText(), costMessages[projectionReason]);
      const recordedCoverage = projection.locator('.qp-cost-projection-coverage');
      const coverageBuckets = cost.basis === 'api' ? cost.points.filter(point => point.allCalls > 0) : [];
      assert.equal(await recordedCoverage.count(), coverageBuckets.length > 0 ? 1 : 0);
      if (coverageBuckets.length > 0) {
        assert.equal(await recordedCoverage.locator('figcaption').innerText(), costMessages['redesign.costProjectionCoverage']);
        const markers = await recordedCoverage.locator('circle').evaluateAll(nodes => nodes.map(node => ({
          at: Number(node.getAttribute('data-at')), value: Number(node.getAttribute('data-value')), y: Number(node.getAttribute('cy')),
        })));
        assert.deepEqual(markers, coverageBuckets.map(point => {
          const value = point.pricedCalls / point.allCalls;
          return { at: point.start, value, y: 94 - 88 * value };
        }), 'Observed pricing coverage uses the actual call-weighted bucket and a fixed 0–100% scale');
      }
      const renderedProviders = await legend.locator('.qp-cost-provider-name').evaluateAll(nodes =>
        nodes.map(node => ({ label: node.textContent, id: node.getAttribute('title') })));
      assert.deepEqual(renderedProviders, pricedProviders.map(row => ({
        label: row.provider === null ? costMessages['redesign.modelsUnspecified'] : row.provider === ''
          ? costMessages['redesign.costEmptyProvider'] : canonicalProviders.get(row.provider) ?? row.provider,
        id: row.provider || null,
      })), 'Cost labels must preserve the raw provider identity alongside the canonical display name');
      assert.deepEqual(await legend.locator('.qp-cost-provider-amount .qp-cost-value>span:first-child').allTextContents(), pricedProviders.map(row => money.format(row.amount) + (row.pricedCalls < row.allCalls ? '+' : '')));
      assert.deepEqual(await legend.locator('.qp-cost-provider-share').allTextContents(), pricedProviders.map(row => cost.totals.amount > 0 ? shareFormat.format(row.amount / cost.totals.amount) : '—'));
      if (pricedProviders.length > 0) {
        const amount = page.locator('.qp-cost-donut-amount .qp-cost-value>span:first-child');
        assert.equal(await amount.evaluate(element => { const range = document.createRange(); range.selectNodeContents(element); return range.getClientRects().length; }), 1, 'Localized known Cost amount and its partial-price marker must fit on one line');
      }
      const positiveProviders = cost.providers.filter(row => row.pricedCalls > 0 && row.amount > 0);
      const edgeShares = await page.locator('.qp-cost-donut-edge:not(.qp-cost-donut-inner-edge)').evaluateAll(nodes => nodes.map(node => Number(node.getAttribute('stroke-dasharray')?.split(' ')[0])));
      assert.deepEqual(edgeShares, cost.totals.amount > 0 ? positiveProviders.map(row => row.amount / cost.totals.amount) : [], 'Decorative Cost edges must retain actual provider amount fractions');
      const edgeColors = await page.locator('.qp-cost-donut-edge:not(.qp-cost-donut-inner-edge)').evaluateAll(nodes => nodes.map(node => getComputedStyle(node).color));
      // Original sector rims are brighter than their independently sampled legend dots.
      const sourceRims = new Map([['openai', '#2ad1fb'], ['anthropic', '#a35ffa'], ['google', '#00bfed'], ['deepseek', '#f89840']]);
      assert.deepEqual(edgeColors.map(rgb), cost.totals.amount > 0 ? positiveProviders.map(row => rgb(sourceRims.get(row.provider?.toLowerCase() ?? '') ?? '#75879d')) : [], 'Cost ring rims must follow independently sampled source colors in actual provider order');
      assert.equal(await page.locator('.qp-cost-donut-seam').count(), cost.totals.amount > 0 && positiveProviders.length > 1 ? positiveProviders.length : 0, 'Zero or single-provider cost must not invent sector boundaries');
      const expectedBucket = route.includes('bucket=week') ? 'week' : 'day';
      assert.equal(cost.bucket, expectedBucket, `${route}: response bucket must match the selected interval`);
      assert.equal(cost.bucketMs, expectedBucket === 'week' ? 7 * 86_400_000 : 86_400_000);
      const interval = page.locator('.qp-cost-trend').getByRole('combobox', { name: (lang === 'th' ? th : en)['redesign.costBucket'], exact: true });
      assert.equal(await interval.inputValue(), expectedBucket, `${route}: interval selection must match API aggregation`);
      if (route === 'cost?basis=api&range=month') {
        const monthStart = new Date(fixedNow); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
        assert.equal(await page.locator('.qp-cost-toolbar select').first().inputValue(), 'month', 'Explicit month Cost route must select month-to-date');
        assert.equal(cost.scope.from, monthStart.getTime(), 'Month Cost API request must begin at local month start');
        assert.equal(cost.scope.to, fixedNow + 1, 'Month Cost API request must end at the current instant');
        const unitValue = await page.locator('.qp-cost-summary article:nth-child(4)>strong').innerText();
        const prefs = await page.evaluate(() => JSON.parse(localStorage.getItem('quotapulse-prefs') ?? '{}') as { currency?: string; rate?: number });
        const currency = prefs.currency === 'THB' ? 'THB' : 'USD';
        const rate = currency === 'THB' && Number.isFinite(prefs.rate) && prefs.rate! > 0 ? prefs.rate! : 1;
        const expectedUnitValue = new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: 6 })
          .format(cost.totals.amount / cost.totals.pricedTokens * 1000 * rate);
        assert.equal(unitValue, expectedUnitValue, 'Per-1K cost must retain meaningful precision for fractional-unit values');
      }
      const maxAmount = Math.max(0, ...cost.points.map(point => point.amount));
      const maxTokens = Math.max(0, ...cost.points.map(point => point.pricedTokens));
      if (cost.totals.pricedCalls > 0) {
        for (const [axis, maximum] of [['amount', maxAmount], ['tokens', maxTokens]] as const) {
          const ticks = page.locator(`.qp-cost-axis[data-axis=${axis}]>span`);
          assert.equal(await ticks.count(), 5);
          assert.deepEqual(await ticks.evaluateAll(elements => elements.map(element => Number(element.getAttribute('data-value')))), [1, 0.75, 0.5, 0.25, 0].map(fraction => fraction * maximum));
          if (axis === 'amount') {
            const digits = maximum > 0 ? Math.max(2, Math.ceil(-Math.log10(maximum / 4))) : 2;
            const axisMoney = new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD', maximumFractionDigits: digits > 6 ? 2 : digits, ...(digits > 6 ? { notation: 'scientific' as const } : {}) });
            assert.deepEqual(await ticks.allTextContents(), [1, 0.75, 0.5, 0.25, 0].map(fraction => fraction === 0 ? money.format(0) : axisMoney.format(fraction * maximum)), 'Monetary axis labels retain the precision of their quarter-step');
          }
        }
        const times = page.locator('.qp-cost-plot-dates time');
        assert.equal(await times.nth(0).getAttribute('datetime'), new Date(cost.scope.from).toISOString());
        assert.equal(await times.last().getAttribute('datetime'), new Date(cost.scope.to).toISOString());
        assert.ok(await times.count() >= 2 && await times.count() <= 9, 'Cost axis must sample a bounded set of actual dates');
        const timeValues = await times.evaluateAll(elements => elements.map(element => Date.parse(element.getAttribute('datetime')!)));
        assert.ok(timeValues.every((at, index) => index === 0 || at > timeValues[index - 1]), 'Cost dates must be strictly chronological');
        assert.ok(timeValues.slice(1, -1).every(at => at > cost.scope.from && at < cost.scope.to && Number.isInteger((at - cost.scope.from) / cost.bucketMs)), 'Interior Cost ticks must identify boundaries on the API bucket grid, including empty buckets');
        assert.equal(await times.nth(0).getAttribute('title'), new Date(cost.scope.from).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' }));
        const heights = await page.locator('.qp-cost-column').evaluateAll(elements => elements.map(element => parseFloat((element as HTMLElement).style.height)));
        const points = Array.from({ length: Math.ceil((cost.scope.to - cost.scope.from) / cost.bucketMs) }, (_, index) => cost.points.find(point => point.start === cost.scope.from + index * cost.bucketMs)?.amount ?? 0);
        assert.equal(heights.length, points.length);
        heights.forEach((height, index) => assert.ok(Math.abs(height - points[index] / (maxAmount || 1) * 100) < 0.0001));
        const tokenPoints = await page.locator('.qp-cost-token-line>circle').evaluateAll(elements => elements.map(element => ({ at: Number(element.getAttribute('data-at')), value: Number(element.getAttribute('data-value')), x: Number(element.getAttribute('cx')), y: Number(element.getAttribute('cy')) })));
        const expectedTokens = points.map((_, index) => { const at = cost.scope.from + index * cost.bucketMs; return { at, value: cost.points.find(point => point.start === at)?.pricedTokens ?? 0 }; });
        assert.deepEqual(tokenPoints.map(({ at, value }) => ({ at, value })), expectedTokens);
        tokenPoints.forEach((point, index) => {
          assert.ok(Math.abs(point.y - (100 - 100 * point.value / (maxTokens || 1))) < 0.0001, 'Token line does not match its own axis');
          assert.ok(Math.abs(point.x - 1000 * (index + 0.5) / tokenPoints.length) < 0.0001, 'Token point is not centered on its bucket');
        });
        await checkCostInspection(page, cost, { locale, currency: 'USD', rate: 1, basisLabel: (lang === 'th' ? th : en)[cost.basis === 'api' ? 'redesign.costApiBasis' : 'redesign.costNativeBasis'], unknown: (lang === 'th' ? th : en)['redesign.unknownValue'] });
      } else assert.equal(await page.locator('.qp-cost-plot').count(), 0, 'Unpriced scope must not show a monetary plot/axis');
      for (const [selector, groups] of [['.qp-cost-models', cost.models], ['.qp-cost-projects', cost.projects]] as const) {
        const expected = groups.filter(group => group.pricedCalls > 0).slice(0, 8);
        const bars = await page.locator(`${selector} .qp-cost-share b`).evaluateAll(elements => elements.map(element => parseFloat((element as HTMLElement).style.width)));
        assert.equal(bars.length, expected.length);
        bars.forEach((width, index) => assert.ok(Math.abs(width - (cost.totals.amount > 0 ? expected[index].amount / cost.totals.amount * 100 : 0)) < 0.0001, 'Share bar differs from recorded amount fraction'));
        if (selector === '.qp-cost-models') {
          const vendors = expected.map(row => (row as CostAnalysisResponse['models'][number]).vendor.toLowerCase());
          assert.deepEqual(await page.locator(`${selector} tbody tr`).evaluateAll(rows => rows.map(row => row.getAttribute('data-vendor'))), vendors);
          const palette = theme === 'dark' ? new Map([['openai', '#2080f8'], ['anthropic', '#9d7bfa'], ['deepseek', '#1d9ff2'], ['google', '#17b1ec']]) : new Map([['openai', '#2158a6'], ['anthropic', '#7040bb'], ['deepseek', '#06658b'], ['google', '#06658b']]);
          const starts = await page.locator(`${selector} .qp-cost-share b`).evaluateAll(elements => elements.map(element => getComputedStyle(element).backgroundImage.match(/rgb\([^)]+\)/)![0]));
          assert.deepEqual(starts.map(rgb), vendors.map(vendor => rgb(palette.get(vendor) ?? (theme === 'dark' ? '#7c889b' : '#52657c'))), 'Cost model colors must follow the real model maker, including when native/API ranking changes');
        }
      }
      // Row token totals include all recorded calls, independently of price coverage.
      for (const [selector, groups] of [['.qp-cost-models', cost.models.filter(group => group.pricedCalls > 0).slice(0, 8)], ['.qp-cost-projects', cost.projects.filter(group => group.pricedCalls > 0).slice(0, 8)], ['.qp-cost-sessions', cost.sessions]] as const) {
        const cells = page.locator(`${selector} [data-testid="cost-row-tokens"]`);
        assert.deepEqual(await cells.evaluateAll(elements => elements.map(element => Number(element.getAttribute('data-value')))), groups.map(group => group.allTokens), 'Table token totals must match the scoped API response');
        assert.deepEqual(await cells.allTextContents(), groups.map(group => formatTokens(group.allTokens)));
        if (selector !== '.qp-cost-projects') assert.deepEqual(await page.locator(`${selector} tbody .qp-cost-rank`).allTextContents(), groups.map((_, index) => String(index + 1)), 'Row numbers must follow the displayed cost order');
      }
      if (cost.sessions.length > 0) {
        const table = page.locator('.qp-cost-sessions .qp-cost-table');
        assert.equal(await table.locator('tbody tr').count(), cost.sessions.length);
        const messages = lang === 'th' ? th : en;
        const models = table.locator('tbody .qp-cost-session-model');
        assert.equal(await models.count(), cost.sessions.length);
        assert.equal(await table.getByRole('columnheader', { name: messages['redesign.modelsModel'], exact: true }).getAttribute('title'), messages['redesign.costSessionModelNote']);
        for (const [index, session] of cost.sessions.entries()) {
          const identity = session.pricedModel;
          assert.ok(identity, 'The packaged API must include priced model identity');
          const cell = models.nth(index);
          assert.equal(await cell.getAttribute('data-kind'), identity.kind);
          assert.equal(await cell.locator('span').last().textContent(), identity.kind === 'single' ? identity.model : messages[identity.kind === 'mixed' ? 'redesign.costSessionMixedModels' : 'redesign.unknownValue']);
          const link = table.locator('tbody tr').nth(index).getByRole('link');
          const href = new URL(await link.getAttribute('href') ?? '', page.url());
          assert.equal(new URLSearchParams(href.hash.split('?')[1]).get('session_id'), String(session.sessionKey));
        }
        const visibleRows = await table.evaluate(frame => {
          const bottom = frame.getBoundingClientRect().bottom;
          return [...frame.querySelectorAll('tbody tr')].filter(row => row.getBoundingClientRect().bottom <= bottom + 1).length;
        });
        assert.ok(visibleRows >= Math.min(7, cost.sessions.length), 'The session table should display the reference row density');
        await table.focus(); await page.keyboard.press('End');
        const last = table.locator('tbody tr:last-child a');
        await last.focus(); await page.keyboard.press('Tab'); await page.keyboard.press('Shift+Tab');
        assert.equal(await last.evaluate(element => element === document.activeElement), true, 'Last session link is not keyboard reachable');
        assert.equal(await last.evaluate(element => { const row = element.getBoundingClientRect(); const scroll = element.closest('.qp-cost-table')!.getBoundingClientRect(); return row.top >= scroll.top && row.bottom <= scroll.bottom; }), true, 'Last session is hidden by its table viewport');
      }
      costAxisChecks.push({ route, lang, theme, priced: cost.totals.pricedCalls > 0, maxAmount, maxTokens });
    }
    const disclosure = page.locator('.qp-chart-data'); const summary = disclosure.locator('summary');
    await summary.focus(); await page.keyboard.press('Enter');
    assert.equal(await disclosure.getAttribute('open'), '');
    const starts = Array.from({ length: Math.ceil((data.scope.to - data.scope.from) / data.bucketMs) }, (_, index) => data.scope.from + index * data.bucketMs);
    const rows = disclosure.locator('tbody tr'); assert.equal(await rows.count(), starts.length);
    const calls = route.includes('metric=calls');
    const values: number[] = [];
    for (const [index, start] of starts.entries()) {
      const row = rows.nth(index);
      assert.equal(await row.getAttribute('data-at'), String(start));
      assert.equal(await row.locator('time').getAttribute('datetime'), new Date(start).toISOString());
      assert.equal(await row.locator('time').textContent(), new Date(start).toLocaleString(locale));
      if (destination === 'models') {
        const point = (data as ModelDetailResponse).points.find(point => point.start === start);
        const value = (calls ? point?.calls : point?.tokens) ?? 0; values.push(value);
        assert.equal(await row.getAttribute('data-value'), String(value));
        assert.equal(await row.locator('td').nth(1).textContent(), number.format(value));
      } else {
        const point = (data as CostAnalysisResponse).points.find(point => point.start === start) ?? { amount: 0, pricedTokens: 0, pricedCalls: 0, allCalls: 0 };
        for (const [attribute, value] of Object.entries({ amount: point.amount, 'priced-tokens': point.pricedTokens, 'priced-calls': point.pricedCalls, 'all-calls': point.allCalls })) assert.equal(await row.getAttribute(`data-${attribute}`), String(value));
        const expected = point.allCalls === 0 ? money.format(0) : point.pricedCalls === 0 ? (lang === 'th' ? 'ไม่ทราบ' : 'Unknown') : money.format(point.amount) + (point.pricedCalls < point.allCalls ? '+' : '');
        assert.equal(await row.locator('.qp-cost-value>span').first().textContent(), expected);
        assert.equal(await row.locator('td').nth(2).textContent(), number.format(point.pricedTokens));
        assert.equal(await row.locator('td').nth(3).textContent(), `${number.format(point.pricedCalls)} / ${number.format(point.allCalls)} ${lang === 'th' ? 'คำขอ' : 'Calls'}`);
      }
    }
    if (destination === 'models') {
      assert.ok(values.includes(0), 'Zero model buckets must remain zero');
      if (!route.includes('api_value_usd')) assert.ok(values.includes(1), 'Tiny model bucket fixture is missing');
      const points = await page.locator('.qp-model-trend>circle').evaluateAll(elements => elements.map(element => ({ at: Number(element.getAttribute('data-at')), value: Number(element.getAttribute('data-value')), cy: Number(element.getAttribute('cy')) })));
      const maximum = Math.max(0, ...values);
      assert.deepEqual(points.map(point => point.at), starts);
      assert.deepEqual(points.map(point => point.value), values);
      points.forEach((point, index) => assert.ok(Math.abs(point.cy - (94 - 88 * values[index] / (maximum || 1))) < 0.0001));
      const axisValues = await page.locator('.qp-model-trend-axes .qp-trend-y>span').evaluateAll(elements => elements.map(element => ({ value: Number(element.getAttribute('data-axis-value')), text: element.textContent })));
      assert.deepEqual(axisValues.map(tick => tick.value), maximum > 0 ? [maximum, maximum * .75, maximum * .5, maximum * .25, 0] : [0]);
      const compact = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 });
      for (const tick of axisValues) assert.equal(tick.text, compact.format(tick.value));
      const axisDates = await page.locator('.qp-model-trend-axes .qp-trend-x>time').evaluateAll(elements => elements.map(element => ({ at: Number(element.getAttribute('data-axis-at')), index: Number(element.getAttribute('data-axis-index')), iso: element.getAttribute('datetime') })));
      assert.equal(axisDates.length, Math.min(3, starts.length));
      assert.equal(axisDates[0].at, starts[0]); assert.equal(axisDates.at(-1)!.at, starts.at(-1));
      for (const tick of axisDates) { assert.equal(tick.at, starts[tick.index]); assert.equal(tick.iso, new Date(tick.at).toISOString()); }
      const header = await disclosure.locator('th').nth(1).textContent();
      assert.equal(header, lang === 'th' ? (calls ? 'คำขอ' : 'โทเคนรวม') : (calls ? 'Calls' : 'Total Tokens'));
    } else {
      const cost = data as CostAnalysisResponse;
      assert.equal(await disclosure.getAttribute('data-basis'), cost.basis);
      if (route.includes('source=2')) {
        assert.ok(cost.totals.allCalls > 0); assert.equal(cost.totals.pricedCalls, 0);
      } else if (cost.basis === 'api') {
        assert.ok(cost.points.some(point => point.pricedCalls > 0 && point.amount === 0), 'Known-zero price bucket fixture is missing');
        assert.ok(cost.points.some(point => point.pricedCalls > 0 && point.pricedCalls < point.allCalls), 'Partial price bucket fixture is missing');
      } else assert.ok(cost.points.some(point => point.allCalls > 0 && point.pricedCalls === 0), 'Unknown native bucket fixture is missing');
    }
    for (const width of [390, 900, 1280]) {
      await page.setViewportSize({ width, height: 941 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${route}: expanded table overflow at ${width}`);
    }
    await summary.focus(); await page.keyboard.press('Enter'); assert.equal(await disclosure.getAttribute('open'), null);
    modelCostChecks.push({ route, lang, theme, buckets: starts.length, collapsedBottom });
    if (destination === 'models') trendInspectionChecks.push({ page: destination, lang, theme, route, result: await checkTrendInspection(page, starts.map((at, index) => ({ at, value: values[index] })), (lang === 'th' ? th : en)[calls ? 'redesign.modelsCalls' : 'redesign.modelsTokens']) });
    if (route === 'models?metric=tokens') {
      const trendMetric = page.locator('.qp-model-trend-heading select');
      const before = await page.evaluate(() => location.hash);
      assert.equal(await trendMetric.inputValue(), 'tokens');
      await trendMetric.focus();
      await page.keyboard.press('ArrowDown');
      assert.equal(await trendMetric.inputValue(), 'calls');
      assert.equal(await page.evaluate(() => location.hash), before, 'The chart control must preserve the model comparison route');
      assert.ok(await trendMetric.evaluate(node => document.activeElement === node));
      const detail = data as ModelDetailResponse;
      const callValues = starts.map(at => detail.points.find(point => point.start === at)?.calls ?? 0);
      assert.deepEqual(await page.locator('.qp-model-trend>circle').evaluateAll(elements =>
        elements.map(element => Number(element.getAttribute('data-value')))), callValues);
      assert.deepEqual(await disclosure.locator('tbody tr td:nth-child(2)').allTextContents(), callValues.map(value => number.format(value)));
    }
  }
}

async function checkFontAccess(page: Page, destination: string, lang: string, theme: string) {
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send('DOM.enable'); await cdp.send('CSS.enable');
    const { root } = await cdp.send('DOM.getDocument');
    const selector = lang === 'th' ? '.qp-sidebar nav a span' : '.qp-tools .qp-language-toggle';
    const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector });
    assert.ok(nodeId, `${destination}/${lang}/${theme}: Thai font probe is missing`);
    const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId });
    const thai = fonts.find(font => font.familyName === 'Noto Sans Thai');
    assert.ok(thai && thai.isCustomFont && thai.glyphCount > 0, `${destination}/${lang}/${theme}: Thai glyphs did not use the bundled custom font`);
    assert.ok(fonts.every(font => font.isCustomFont), 'Selected Thai label must not fall back to system fonts');
    fontChecks.push({ page: destination, lang, theme, family: thai.familyName, custom: thai.isCustomFont, glyphs: thai.glyphCount });
  } finally { await cdp.detach(); }
}

async function checkShellAccess(page: Page, destination: string, lang: string, theme: string) {
  const originalViewport = page.viewportSize()!;
  const scopedPage = ['overview', 'live', 'projects', 'models', 'cost', 'history'].includes(destination);
  const monthStart = new Date(fixedNow); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
  const from = destination === 'live' ? fixedNow - 30 * 60_000 : destination === 'history' ? fixedNow - 30 * 86_400_000 : monthStart.getTime();
  const statsQuery = scopedPage ? `?from=${from}&to=${fixedNow + 1}` : '';
  const statsResponse = await daemon.inject({ method: 'GET', url: `/api/runtime-summary${statsQuery}`, headers: { 'x-quotapulse-token': 'stable-capture-test' } });
  assert.equal(statsResponse.statusCode, 200);
  const stats = statsResponse.json<Record<string, number>>();
  const overviewResponse = await daemon.inject({ method: 'GET', url: '/api/overview', headers: { 'x-quotapulse-token': 'stable-capture-test' } });
  assert.equal(overviewResponse.statusCode, 200);
  const overview = overviewResponse.json<Overview>();
  const expectedAlertCount = activeQuotaRiskCount(overview);
  await page.waitForFunction(expected => {
    const badge = document.querySelector<HTMLElement>('.qp-nav-count');
    return expected > 0 ? badge?.textContent === (expected > 99 ? '99+' : String(expected)) : badge === null;
  }, expectedAlertCount, { timeout: 15_000 });
  const alertsLink = page.locator('.qp-sidebar nav a[href="#alerts"]');
  const expectedAlertLabel = lang === 'th' ? th['redesign.currentQuotaRisks'] : en['redesign.currentQuotaRisks'];
  const formattedAlertCount = new Intl.NumberFormat(lang === 'th' ? 'th-TH' : 'en-US').format(expectedAlertCount);
  if (destination === 'alerts') {
    const pageRiskCount = page.locator('[data-summary="redesign.alertCurrent"] strong');
    await pageRiskCount.waitFor({ state: 'visible', timeout: 15_000 });
    assert.equal(await pageRiskCount.textContent(), formattedAlertCount, 'Alerts page summary and sidebar badge must share the same live risk count');
  }
  if (expectedAlertCount > 0) {
    assert.equal(await alertsLink.getAttribute('aria-label'), `${lang === 'th' ? th['redesign.alerts'] : en['redesign.alerts']} · ${expectedAlertLabel}: ${formattedAlertCount}`);
    assert.equal(await alertsLink.getAttribute('data-alert-count'), expectedAlertCount > 99 ? '99+' : String(expectedAlertCount));
    assert.equal(await alertsLink.locator('.qp-nav-count').getAttribute('aria-hidden'), 'true');
  } else {
    assert.equal(await alertsLink.getAttribute('data-alert-count'), null);
  }
  const statsCard = page.locator('.qp-quick-stats');
  assert.equal(await statsCard.getAttribute('aria-describedby'), 'qp-quick-stats-note');
  assert.equal(await statsCard.locator('h2').textContent(), 'Quick Stats');
  assert.equal(await statsCard.locator('p').count(), 0, 'Workspace scope is already shown in the header');
  assert.equal(await page.locator('.qp-sidebar nav a[href="#models"] > span').textContent(), lang === 'th' ? 'โมเดล' : 'Models');
  assert.equal(await page.locator('.qp-nav-more').count(), 0, `${destination}: destinations must be directly visible`);
  for (const href of ['#overview', '#live', '#projects', '#models', '#history', '#alerts', '#providers', '#cost?range=month', '#settings']) {
    assert.equal(await page.locator(`.qp-sidebar nav a[href="${href}"]`).isVisible(), true, `${destination}: global destination ${href} must be reachable`);
  }
  const statsNote = await statsCard.locator('#qp-quick-stats-note').boundingBox();
  assert.ok(statsNote && statsNote.width === 1 && statsNote.height === 1, 'The session-count caveat remains available to assistive technology without extending the reference card');
  const recentSessionLink = statsCard.locator('[data-stat=recentSessions]').locator('..').locator('dt a');
  const quickSessionsLabel = lang === 'th' ? 'เซสชันล่าสุด' : 'Recent Sessions';
  const noteKey = scopedPage ? 'redesign.quickStatsScopedNote' : 'redesign.quickStatsNote';
  const quickStatsNote = lang === 'th' ? th[noteKey] : en[noteKey];
  assert.equal(await recentSessionLink.locator('span').textContent(), quickSessionsLabel);
  assert.equal(await recentSessionLink.getAttribute('title'), quickStatsNote, 'Recent-session label must disclose its observation window and limitation');
  for (const key of ['namedProjects', 'models', 'providers', 'recentSessions']) {
    const value = statsCard.locator(`[data-stat=${key}]`);
    assert.equal(await value.textContent(), new Intl.NumberFormat(lang === 'th' ? 'th-TH' : 'en-US').format(stats[key]));
    const label = value.locator('..').locator('dt a>span');
    const valueBox = await value.boundingBox(); const labelBox = await label.boundingBox();
    assert.ok(valueBox && labelBox && valueBox.y + valueBox.height <= labelBox.y, 'Quick-stat count is not above its label');
  }
  assert.equal(await page.locator('.qp-sidebar-brand').count(), 1);
  for (const width of [originalViewport.width, 390, 900, 1280, 1440]) {
    await page.setViewportSize({ width, height: originalViewport.height });
    const header = await page.locator('.qp-topbar').boundingBox();
    const brand = await page.locator('.qp-topbar .qp-brand').boundingBox();
    const sidebar = await page.locator('.qp-sidebar').boundingBox();
    assert.ok(header && brand && sidebar);
    assert.equal(header.x, 0); assert.equal(header.width, width); assert.equal(header.height, 60);
    assert.equal(brand.x, 0);
    const overviewReferenceWidth = destination === 'overview' && width > 1500;
    const expectedSidebar = overviewReferenceWidth ? 211 : width <= 500 ? 48 : width <= 1100 ? 66 : width <= 1600 ? 216 : 226;
    const expectedBrand = overviewReferenceWidth ? 252 : width <= 1100 ? expectedSidebar : Math.max(253, Math.min(267, width * .16));
    assert.ok(Math.abs(brand.width - expectedBrand) < .02);
    assert.equal(sidebar.width, expectedSidebar);
    if (expectedAlertCount > 0) {
      const alertLinkBox = await alertsLink.boundingBox();
      const alertBadgeBox = await alertsLink.locator('.qp-nav-count').boundingBox();
      assert.ok(alertLinkBox && alertBadgeBox);
      assert.ok(alertBadgeBox.x >= alertLinkBox.x && alertBadgeBox.x + alertBadgeBox.width <= alertLinkBox.x + alertLinkBox.width,
        `Quota-risk badge escaped the Alerts link at ${width}px`);
      assert.ok(alertBadgeBox.y >= alertLinkBox.y && alertBadgeBox.y + alertBadgeBox.height <= alertLinkBox.y + alertLinkBox.height,
        `Quota-risk badge escaped the Alerts link vertically at ${width}px`);
    }
    let dateText: string | null = null;
    if (width > 1100) {
      const mark = await page.locator('.qp-topbar .qp-brand>svg').boundingBox();
      const wordmark = await page.locator('.qp-topbar .qp-brand>span').boundingBox();
      assert.ok(mark && wordmark);
      assert.equal(mark.width, 42); assert.equal(mark.height, 42);
      assert.equal(mark.x, 20);
      const brandRightGap = overviewReferenceWidth ? 2 : 8;
      assert.ok(wordmark.x + wordmark.width <= brand.x + brand.width - brandRightGap,
        `Brand text must fit its source-sized header column: ${JSON.stringify({ brand, mark, wordmark })}`);
      const status = page.locator('.qp-daemon-badge');
      const state = await status.getAttribute('data-state');
      assert.equal(state, 'live');
      assert.equal(await status.getAttribute('role'), 'status');
      assert.equal(await status.getAttribute('aria-label'), lang === 'th' ? 'การเชื่อมต่อ daemon: กำลังอัปเดต' : 'Daemon connection: live');
      assert.equal(await page.locator('.qp-daemon-caption').textContent(), lang === 'th' ? th['redesign.daemonConnected'] : en['redesign.daemonConnected']);
      assert.equal(await page.locator('.qp-workspace-label').textContent(), lang === 'th' ? 'พื้นที่ทำงาน' : 'Workspace');
      assert.equal((await page.locator('.qp-machine-scope').innerText()).trim(), lang === 'th' ? 'เครื่องนี้' : 'This machine');
      if (width >= 1536) {
        const workspace = await Promise.all(['.qp-workspace-context', '.qp-workspace-label>span', '.qp-machine-scope'].map(async selector => page.locator(selector).evaluate(element => {
          const rect = element.getBoundingClientRect();
          return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
        })));
        const [plate, label, scope] = workspace;
        const overview = destination === 'overview';
        if (lang === 'en' && (overview ? width === 1586 : width === 1672)) {
          const expected = overview ? { x: 518, y: 12, width: 271, label: 556, scope: 618 } : { x: 546, y: 13, width: 286, label: 585, scope: 650 };
          assert.ok(Math.abs(plate.x - expected.x) <= 1 && Math.abs(plate.y - expected.y) <= 1 && Math.abs(plate.width - expected.width) <= 1 && Math.abs(plate.height - 32) <= .1 && Math.abs(label.x - expected.label) <= 1 && Math.abs(scope.x - expected.scope) <= 1,
            `Workspace frame, label and field differ from original reference bounds: ${JSON.stringify({ plate, label, scope })}`);
        }
        assert.ok(scope.x >= label.x + label.width && Math.abs(scope.x + scope.width - plate.x - plate.width) <= 1, 'Localized label and real scope stay inside the shared plate');
        assert.ok(Math.abs((label.y + label.height / 2) - (scope.y + scope.height / 2)) <= 1,
          `Workspace label and scope should share a horizontal baseline: ${JSON.stringify({ label, scope })}`);
        assert.equal(await page.locator('.qp-workspace-context button,.qp-workspace-context select,.qp-workspace-context [role=button]').count(), 0, 'Machine scope is read-only');
        workspaceChecks.push({ page: destination, lang, theme, plate, label, scope });
      }
      assert.equal(await page.locator('.qp-topbar button[aria-haspopup=dialog]').getAttribute('aria-label'), lang === 'th' ? 'ค้นหาทุกอย่าง...' : 'Search anything...');
      assert.deepEqual(await page.locator('.qp-tools button').evaluateAll(elements => elements.map(element => element.getAttribute('aria-label'))), lang === 'th' ? ['เปลี่ยนธีมสี', 'เปลี่ยนภาษา'] : ['Switch color theme', 'Switch language']);
      assert.equal(await page.locator('.qp-tools .qp-language-toggle').innerText(), lang === 'th' ? 'EN' : 'ไทย');
      if (width > 1400) {
        dateText = await page.locator('.qp-header-clock time').first().textContent();
        const expectedDate = lang === 'en' ? 'Sat, May 17, 2025' : await page.evaluate(now => new Intl.DateTimeFormat('th-TH', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'Asia/Bangkok' }).format(now), fixedNow);
        assert.equal(dateText, expectedDate, 'Review clock date must match the source concept capture');
        assert.deepEqual(await page.locator('.qp-header-clock time').evaluateAll(elements => elements.map(element => element.getAttribute('datetime'))), [new Date(fixedNow).toISOString(), new Date(fixedNow).toISOString()]);
        const clock = await page.locator('.qp-header-clock time').last().textContent();
        assert.equal(clock, new Intl.DateTimeFormat(lang === 'th' ? 'th-TH' : 'en-US', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Bangkok' }).format(fixedNow));
      }
    }
    const navigation = page.locator('.qp-sidebar nav');
    assert.equal(await navigation.locator('a').count(), 9);
    assert.equal(await navigation.locator(':scope > a').count(), 9, 'All nine destinations must remain directly reachable');
    assert.equal(await navigation.locator('.qp-nav-more,.qp-nav-secondary').count(), 0, 'No destinations are hidden in a secondary menu');
    if (destination === 'overview' && width === originalViewport.width && width > 1500) {
      const menuCenters = await navigation.locator(':scope > a').evaluateAll(elements => elements.map(element => {
        const box = element.getBoundingClientRect(); return box.y + box.height / 2;
      }));
      const menuSteps = menuCenters.slice(1, 8).map((center, index) => center - menuCenters[index]!);
      assert.equal(menuCenters.length, 9);
      assert.ok(menuSteps.every(step => step >= 39 && step <= 47), `Overview navigation rhythm drifted from the concept: ${JSON.stringify(menuSteps)}`);
      await page.locator('.qp-topbar button[aria-haspopup=dialog]').click();
      const commandDialog = page.locator('.qp-command-dialog[open]');
      await commandDialog.waitFor({ state: 'visible' });
      const commandLabels = await commandDialog.locator('button').allTextContents();
      for (const key of ['redesign.provider', 'redesign.cost', 'redesign.settings'] as const) {
        const label = lang === 'th' ? th[key] : en[key];
        assert.ok(commandLabels.some(value => value.includes(label)), `The command palette must retain ${key} after its sidebar entry is collapsed`);
      }
      await page.keyboard.press('Escape');
      await page.locator('.qp-command-dialog').waitFor({ state: 'hidden' });
      const quickStatsBox = await statsCard.boundingBox();
      const navigationBox = await navigation.boundingBox();
      assert.ok(quickStatsBox && navigationBox && quickStatsBox.y >= navigationBox.y + navigationBox.height, `Quick Stats must follow the full navigation: ${JSON.stringify({quickStatsBox,navigationBox})}`);
    }
    assert.equal(await page.locator('.qp-sidebar nav a[aria-current=page]').count(), 1);
    const shellBounds = await page.evaluate(() => {
      const selectors = ['.qp-runtime', '.qp-runtime>.qp-section-heading', '.qp-runtime-controls', '.qp-map-scroll', '.qp-map'];
      return { documentWidth: document.documentElement.scrollWidth, viewportWidth: innerWidth, elements: selectors.map(selector => {
        const element = document.querySelector<HTMLElement>(selector);
        if (!element) return { selector, missing: true };
        const box = element.getBoundingClientRect(), style = getComputedStyle(element);
        return { selector, left: Math.round(box.left), right: Math.round(box.right), width: Math.round(box.width), scrollWidth: element.scrollWidth, minWidth: style.minWidth, overflowX: style.overflowX };
      }) };
    });
    assert.ok(shellBounds.documentWidth <= shellBounds.viewportWidth, `Shell horizontal overflow at ${destination}/${lang}/${theme}/${width}px: ${JSON.stringify(shellBounds)}`);
    const sourceReviewRegions = width > 1100 ? await page.evaluate(() => Object.fromEntries(['.qp-brand>span', '.qp-brand small', '.qp-sidebar nav>a', '.qp-quick-stats h2', '.qp-quick-stats dt a', '.qp-nav-active>svg'].map(selector => {
      const element = document.querySelector(selector)!;
      const { x, y, width, height } = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return [selector, { x, y, width, height, fontSize: style.fontSize, fontWeight: style.fontWeight, color: style.color, filter: style.filter }];
    }))) : undefined;
    headerChecks.push({ page: destination, lang, theme, width, height: header.height, sidebarWidth: sidebar.width, dateText, sourceReviewRegions });
  }
  await page.setViewportSize(originalViewport);
  const originalHash = await page.evaluate(() => location.hash);
  const shell = page.getByTestId(`production-${destination}`);
  assert.equal(await shell.locator('.qp-sidebar nav').getAttribute('aria-label'), lang === 'th' ? 'เมนูหลัก' : 'Main navigation');
  const main = shell.locator('main');
  assert.ok(await main.getAttribute('aria-label'));
  await shell.locator('.qp-skip').focus(); await page.keyboard.press('Enter');
  assert.equal(await main.evaluate(element => element === document.activeElement), true);
  const trigger = shell.locator('.qp-topbar button[aria-haspopup=dialog]');
  await trigger.focus(); await page.keyboard.press('Enter');
  const modal = shell.locator('.qp-command-dialog');
  await modal.waitFor();
  assert.equal(await modal.evaluate(element => element.matches(':modal')), true);
  assert.equal(await trigger.getAttribute('aria-expanded'), 'true');
  const search = modal.getByRole('searchbox');
  assert.ok(await search.getAttribute('aria-label'));
  assert.equal(await search.evaluate(element => element === document.activeElement), true);
  await page.keyboard.press('Shift+Tab');
  assert.equal(await modal.locator('button').last().evaluate(element => element === document.activeElement), true);
  await page.keyboard.press('Tab');
  assert.equal(await search.evaluate(element => element === document.activeElement), true);
  await page.evaluate(() => (document.querySelector('.qp-sidebar a') as HTMLElement).focus());
  assert.equal(await search.evaluate(element => element === document.activeElement), true, 'Background must remain inert');
  const cdp = await page.context().newCDPSession(page);
  try {
    const tree = await cdp.send('Accessibility.getFullAXTree');
    const roles = tree.nodes.filter(node => !node.ignored).map(node => node.role?.value);
    assert.ok(roles.includes('dialog') && roles.includes('searchbox'));
    assert.ok(!roles.includes('main') && !roles.includes('navigation'), 'Modal must exclude background landmarks from the browser accessibility tree');
  } finally { await cdp.detach(); }
  await page.keyboard.press('ArrowDown');
  assert.equal(await modal.getByRole('status').textContent(), lang === 'th' ? 'สด' : 'Live');
  await search.fill('no-such-synthetic-page');
  assert.equal(await modal.locator('button').count(), 1);
  await page.keyboard.press('Enter'); assert.equal(await modal.evaluate(element => element.matches(':modal')), true);
  await page.keyboard.press('Escape'); await modal.waitFor({ state: 'hidden' });
  assert.equal(await trigger.evaluate(element => element === document.activeElement), true);
  assert.equal(await trigger.getAttribute('aria-expanded'), 'false');
  await page.keyboard.press('Control+k'); await modal.waitFor();
  assert.equal(await search.inputValue(), '');
  if (destination === 'overview') {
    for (const width of [390, 900, 1280]) {
      await page.setViewportSize({ width, height: 992 });
      const box = await modal.locator('div').first().boundingBox();
      assert.ok(box && box.x >= 0 && box.x + box.width <= width && box.y + box.height <= 992);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      if (width === 390) await page.screenshot({ path: resolve(output, `palette-${lang}-${theme}-390.png`), animations: 'disabled' });
    }
  }
  await page.mouse.click(4, 4); await modal.waitFor({ state: 'hidden' });
  assert.equal(await trigger.evaluate(element => element === document.activeElement), true);
  assert.equal(await page.evaluate(() => location.hash), originalHash);
  if (destination === 'live') {
    const sessions = shell.locator('.qp-live-table tbody tr button');
    assert.ok(await sessions.count() >= 2);
    for (const index of [0, 1, 0]) {
      const target = sessions.nth(index); await target.focus(); await page.keyboard.press('Enter');
      const detail = shell.locator('.qp-live-dialog[open]'); await detail.waitFor();
      assert.equal(await detail.getAttribute('aria-labelledby'), 'qp-live-detail-title');
      assert.ok(await detail.locator('#qp-live-detail-title').textContent());
      assert.equal(await detail.locator('dd').first().textContent(), await target.textContent());
      await page.keyboard.press('Escape'); await detail.waitFor({ state: 'hidden' });
      assert.equal(await target.evaluate(element => element === document.activeElement), true);
    }
  }
  shellChecks.push({ page: destination, lang, theme, modal: true, backgroundExcluded: true });
}

async function checkSettingsAccess(page: Page, lang: string, theme: string) {
  const settings = page.locator('.qp-settings-grid');
  assert.equal(await settings.locator('[data-slot=card]').count(), 6);
  assert.equal(await page.getByTestId('production-settings').locator('h1').count(), 1);
  const originalLanguage = lang === 'en' ? 'English' : 'Thai';
  const alternateLanguage = lang === 'en' ? 'Thai' : 'English';
  assert.equal(await settings.getByRole('button', { name: originalLanguage, exact: true }).getAttribute('aria-pressed'), 'true');
  await settings.getByRole('button', { name: alternateLanguage, exact: true }).click();
  assert.equal(await page.evaluate(() => document.documentElement.lang), lang === 'en' ? 'th' : 'en');
  await settings.getByRole('button', { name: originalLanguage, exact: true }).click();
  await settings.getByRole('button', { name: /THB/ }).click();
  const rate = settings.locator('input[inputmode=decimal]');
  await rate.fill('40'); await rate.press('Enter');
  const preferences = await page.evaluate(() => JSON.parse(localStorage.getItem('quotapulse-prefs')!));
  assert.equal(preferences.currency, 'THB'); assert.equal(preferences.rate, 40);
  assert.equal(await settings.getByRole('button', { name: /THB/ }).getAttribute('aria-pressed'), 'true');
  await settings.getByRole('button', { name: /USD/ }).click();
  assert.equal(await rate.count(), 0);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('quotapulse-prefs')!).rate), 1);
  for (const width of [390, 900, 1280]) {
    await page.setViewportSize({ width, height: 941 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `Settings overflow: ${lang}/${theme}/${width}`);
  }
  await page.setViewportSize({ width: 1672, height: 941 });
  await page.evaluate(() => { (document.activeElement as HTMLElement)?.blur(); scrollTo(0, 0); });
  settingsChecks.push({ lang, theme, sections: 6, language: true, currency: true, rate: 40, widths: [390, 900, 1280] });
}

async function checkRuntimeGeometry(page: Page, graph: RuntimeGraph, lang: string, theme: string, state: string) {
  const copy = lang === 'th' ? th : en;
  const visible = dimensions.map(dimension => new Set(graph.nodes[dimension].slice(0, 8).map(node => node.key)));
  const expected = graph.edges.filter(edge => visible[edge.column].has(edge.from) && visible[edge.column + 1].has(edge.to)).map(edge => JSON.stringify([edge.column, edge.from, edge.to]));
  assert.ok(expected.length > 0, `Connected populated ${state} fixture has no expected visible edges`);
  assert.equal(await page.locator('.qp-runtime-legend').textContent(), copy['redesign.tokenFlow']);
  const expectedEdges = graph.edges.filter(edge => visible[edge.column].has(edge.from) && visible[edge.column + 1].has(edge.to));
  const activityView = await page.locator('.qp-runtime').evaluate(root => ({
    legend: {
      title: root.querySelector('.qp-runtime-activity-legend')?.getAttribute('title'),
      active: root.querySelector('.qp-runtime-activity-legend [data-state=active]')?.textContent,
      idle: root.querySelector('.qp-runtime-activity-legend [data-state=idle]')?.textContent,
    },
    edgeStates: Array.from(root.querySelectorAll<SVGPathElement>('.qp-map-edges>path'), path => path.dataset.activityState),
    nodes: Array.from(root.querySelectorAll<HTMLElement>('.qp-map-node'), node => ({
      dimension: node.dataset.dimension,
      key: node.dataset.key,
      state: node.dataset.activityState ?? null,
      lastActivityAt: node.dataset.lastActivityAt ?? null,
      activeSessions: node.dataset.activeSessions ?? null,
      activityLabel: node.querySelector('[data-testid=runtime-node-activity]')?.textContent ?? null,
    })),
  }));
  assert.deepEqual(activityView.legend, {
    title: copy['redesign.runtimeActivityNote'],
    active: copy['redesign.runtimeActivityActive'],
    idle: copy['redesign.runtimeActivityIdle'],
  });
  assert.equal(activityView.legend.active, lang === 'th' ? 'ล่าสุด' : 'Recent');
  assert.equal(activityView.legend.idle, lang === 'th' ? 'ก่อนหน้า' : 'Earlier');
  assert.deepEqual(activityView.edgeStates, expectedEdges.map(edge => runtimeActivityState(edge.lastActivityAt, graph.now, graph.activityWindowMs)));
  assert.deepEqual(activityView.nodes, dimensions.flatMap(dimension => graph.nodes[dimension].slice(0, 8).map(node => {
    const state = runtimeActivityState(node.lastActivityAt, graph.now, graph.activityWindowMs);
    const label = state === 'active' ? copy['redesign.runtimeActivityActive'] : state === 'idle' ? copy['redesign.runtimeActivityIdle'] : state === 'unknown' && dimension === 'provider' ? copy['redesign.runtimeActivityUnknown'] : null;
    return {
      dimension,
      key: JSON.stringify(node.key),
      state,
      lastActivityAt: node.lastActivityAt === null ? null : String(node.lastActivityAt),
      activeSessions: String(node.activeSessions),
      activityLabel: dimension === 'provider' ? label : null,
    };
  })));
  await page.waitForFunction(expected => {
    const paths = Array.from(document.querySelectorAll<SVGPathElement>('.qp-map-edges>path'));
    if (paths.length !== expected.length) return false;
    const nodes = Array.from(document.querySelectorAll<HTMLElement>('.qp-map-node'));
    const dimensions = ['project', 'harness', 'provider', 'model'];
    return paths.every((path, index) => {
      const column = Number(path.dataset.column);
      if (JSON.stringify([column, JSON.parse(path.dataset.from!), JSON.parse(path.dataset.to!)]) !== expected[index]) return false;
      const from = nodes.find(node => node.dataset.dimension === dimensions[column] && node.dataset.key === path.dataset.from)?.getBoundingClientRect();
      const to = nodes.find(node => node.dataset.dimension === dimensions[column + 1] && node.dataset.key === path.dataset.to)?.getBoundingClientRect();
      const matrix = path.getScreenCTM();
      if (!from || !to || !matrix) return false;
      const start = path.getPointAtLength(0).matrixTransform(matrix), end = path.getPointAtLength(path.getTotalLength()).matrixTransform(matrix);
      return Math.max(Math.abs(start.x - from.right), Math.abs(start.y - from.top - from.height / 2), Math.abs(end.x - to.left), Math.abs(end.y - to.top - to.height / 2)) <= 1;
    });
  }, expected, { timeout: 15_000 });
  const weightedPaths = await page.locator('.qp-map-edges>path').evaluateAll(paths => paths.map(path => ({
    column: Number((path as SVGPathElement).dataset.column),
    tokens: Number((path as SVGPathElement).dataset.tokens),
    width: Number.parseFloat(getComputedStyle(path).strokeWidth),
    fallbackWidth: Number(path.getAttribute('stroke-width')),
  })));
  assert.equal(weightedPaths.length, expected.length);
  for (const [index, path] of weightedPaths.entries()) {
    const columnTotal = graph.nodes[dimensions[path.column]!].reduce((total, node) => total + node.tokens, 0);
    const fallbackWidth = columnTotal > 0 ? Math.max(1.2, Math.min(4.4, 1.2 + path.tokens / columnTotal * 6)) : 1.2;
    assert.ok(Math.abs(path.fallbackWidth - fallbackWidth) < 0.01, `Runtime edge ${index} retains the token-share fallback width`);
    const nativeFlow = theme === 'dark' && (page.viewportSize()?.width ?? 0) >= 1536;
    const share = columnTotal > 0 ? Math.max(0, Math.min(1, path.tokens / columnTotal)) : 0;
    const expectedWidth = nativeFlow ? Number((.7 + 1.15 * Math.sqrt(share)).toFixed(3)) : fallbackWidth;
    assert.ok(Math.abs(path.width - expectedWidth) < 0.01, `Runtime edge ${index} width must encode its share of recorded token flow (${path.width} != ${expectedWidth})`);
  }
  const maxError = await page.locator('.qp-map-edges>path').evaluateAll(paths => {
    const nodes = Array.from(document.querySelectorAll<HTMLElement>('.qp-map-node'));
    const dimensions = ['project', 'harness', 'provider', 'model'];
    return Math.max(0, ...paths.map(element => {
      const path = element as SVGPathElement, column = Number(path.dataset.column), matrix = path.getScreenCTM()!;
      const from = nodes.find(node => node.dataset.dimension === dimensions[column] && node.dataset.key === path.dataset.from)!.getBoundingClientRect();
      const to = nodes.find(node => node.dataset.dimension === dimensions[column + 1] && node.dataset.key === path.dataset.to)!.getBoundingClientRect();
      const start = path.getPointAtLength(0).matrixTransform(matrix), end = path.getPointAtLength(path.getTotalLength()).matrixTransform(matrix);
      return Math.max(Math.abs(start.x - from.right), Math.abs(start.y - from.top - from.height / 2), Math.abs(end.x - to.left), Math.abs(end.y - to.top - to.height / 2));
    }));
  });
  assert.ok(maxError <= 1);
  runtimeGeometryChecks.push({ lang, theme, state, paths: expected.length, maxError });
}

async function checkRuntimeAccess(page: Page, lang: string, theme: string, pending: Set<Request>) {
  // Owned synthetic rows exist only for this check; default capture data stays fixed.
  try {
    db.prepare("INSERT INTO source(id,harness,profile,root_path,display_name,detected_at) VALUES (900,'codex','runtime-access','/synthetic/nonexistent','Runtime access fixture',?)").run(fixedNow);
    const extra = db.prepare("INSERT INTO usage_event(source_id,session_id,dedup_key,ts,model,provider,input_tokens,total_tokens,call_count,cost_usd,cost_source) VALUES (900,?,?,?,?,?,1,1,1,0,'computed')");
    for (let index = 0; index < 11; index++) {
      session.run(900 + index, 900, `runtime-${index}`, index === 9 ? null : index === 10 ? '' : `Runtime extra project ${index}`, fixedNow - 10_000);
      extra.run(900 + index, `runtime-${index}`, fixedNow - 10_000, index === 9 ? null : index === 10 ? '' : `runtime-model-${index}`, index === 9 ? null : index === 10 ? '' : 'runtime-provider');
    }
    await page.setViewportSize({ width: 1586, height: 992 });
    const response = page.waitForResponse(response => new URL(response.url()).pathname === '/api/runtime-map' && response.status() === 200);
    await page.goto('http://127.0.0.1:7804/?runtime-access=full#overview', { waitUntil: 'domcontentloaded' });
    const graph = await (await response).json() as RuntimeGraph;
    await settled(page, pending);
    assert.ok(graph.nodes.project.length > 8 && graph.nodes.model.length > 8);
    await openRuntimeMapOptions(page);
    await page.locator('.qp-runtime-project select').selectOption(''); await settled(page, pending);
    await checkRuntimeGeometry(page, graph, lang, theme, 'desktop-many-nodes');
    const modelTotal = graph.nodes.model.reduce((total, node) => total + node.tokens, 0);
    const modelCards = page.locator('.qp-map-node[data-dimension=model]');
    assert.equal(await modelCards.count(), 8);
    const shareFormat = new Intl.NumberFormat(lang === 'th' ? 'th-TH' : 'en-US', { maximumFractionDigits: 1 });
    for (let index = 0; index < 8; index++) {
      const node = graph.nodes.model[index], card = modelCards.nth(index), share = node.tokens / modelTotal * 100;
      assert.equal(await card.getAttribute('data-tokens'), String(node.tokens));
      assert.equal(await card.getAttribute('data-total'), String(modelTotal));
      assert.equal(await card.locator('.qp-node-share small').textContent(), `${shareFormat.format(share)}%`);
      const width = await card.locator('.qp-node-track>span').evaluate(element => Number.parseFloat((element as HTMLElement).style.width));
      assert.ok(Math.abs(width - share) < 0.0001);
      assert.ok((await card.getAttribute('aria-label'))?.includes(`${shareFormat.format(share)}%`));
    }
    const sessionNumber = new Intl.NumberFormat(lang === 'th' ? 'th-TH' : 'en-US');
    for (const dimension of ['project', 'harness', 'provider'] as const) {
      const visible = graph.nodes[dimension].slice(0, 8), cards = page.locator(`.qp-map-node[data-dimension=${dimension}]`);
      assert.equal(await cards.count(), visible.length);
      for (const [index, node] of visible.entries()) {
        const card = cards.nth(index);
        assert.equal(await card.getAttribute('data-sessions'), String(node.sessions));
        if (dimension !== 'provider') {
          const activeDimension = dimension === 'project' || dimension === 'harness';
          const value = activeDimension ? node.activeSessions : node.sessions;
          const label = activeDimension ? (lang === 'th' ? 'เซสชันล่าสุด' : 'recent sessions') : (lang === 'th' ? 'เซสชัน' : 'sessions');
          assert.equal(await card.locator('[data-testid=runtime-node-sessions]').textContent(), `${sessionNumber.format(value)} ${label}`);
        }
      }
    }
    assert.equal(await page.locator('.qp-map-node[data-dimension=harness][data-runtime-name=codex] .qp-node-label-main').textContent(), 'Codex CLI');
    assert.equal(await page.locator('.qp-map-node[data-dimension=provider][data-runtime-name=runtime-provider] .qp-node-label-main').textContent(), 'runtime-provider');
    assert.deepEqual(await page.locator('.qp-map-column h3').evaluateAll(elements => elements.map(element => element.textContent?.trim())), [lang === 'th' ? 'โปรเจกต์' : 'Project', lang === 'th' ? 'ฮาร์เนส' : 'Harness', lang === 'th' ? 'ผู้ให้บริการ' : 'Provider', lang === 'th' ? 'โมเดล' : 'Model']);
    if (graph.nodes.project.length === 1) assert.deepEqual(await page.locator('.qp-map-column[data-dimension=project] h3 span').evaluate(element => { const rect = element.getBoundingClientRect(); return { width: rect.width, height: rect.height }; }), { width: 1, height: 1 });
    const paths = page.locator('.qp-map-edges>path');
    assert.ok(await paths.count() > 0);
    for (const path of await paths.all()) {
      const marker = await path.getAttribute('marker-end');
      assert.ok(marker?.startsWith('url(#'));
      const arrow = await path.evaluate(element => {
        const resolved = getComputedStyle(element).markerEnd;
        const fragment = resolved.slice(resolved.lastIndexOf('#') + 1).replace(/[)'"\s]/g, '');
        const target = document.getElementById(decodeURIComponent(fragment));
        return target ? { orient: target.getAttribute('orient'), units: target.getAttribute('markerUnits'),
          width: Number(target.getAttribute('markerWidth')), height: Number(target.getAttribute('markerHeight')),
          refX: target.getAttribute('refX'), refY: target.getAttribute('refY'),
          points: target.querySelector('polyline')?.getAttribute('points'), stroke: target.querySelector('polyline')?.getAttribute('stroke') } : null;
      });
      assert.ok(arrow, 'Each rendered edge must resolve its actual computed marker');
      assert.equal(arrow.orient, 'auto'); assert.equal(arrow.refX, '8'); assert.equal(arrow.refY, '4');
      const primary = theme === 'dark' && await path.getAttribute('data-flow-priority') === 'primary';
      assert.equal(arrow.units, primary ? 'userSpaceOnUse' : 'strokeWidth');
      assert.equal(arrow.width, primary ? 12 : 5); assert.equal(arrow.height, primary ? 12 : 5);
      if (primary) { assert.equal(arrow.points, '1,1 8,4 1,7'); assert.equal(arrow.stroke, 'context-stroke'); }
    }
    // Existing aggregate paths remain visible; motion requires a newly observed actual record.
    assert.equal(await page.locator('.qp-map-flow-dot').count(), 0, 'Accepted initial snapshots must not invent idle particles');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    assert.equal(await page.locator('.qp-map-flow-dot animateMotion').count(), 0, 'Preference changes must not replay old calls');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const disclosure = page.locator('.qp-runtime-data'); const summary = disclosure.locator('summary');
    assert.equal(await disclosure.locator('table').count(), 0);
    await summary.focus(); await page.keyboard.press('Enter');
    await disclosure.locator('.qp-runtime-nodes').waitFor();
    assert.equal(await disclosure.locator('caption').count(), 2);
    assert.equal(await disclosure.locator('th[scope=col]').count(), 10);
    const number = new Intl.NumberFormat(lang === 'th' ? 'th-TH' : 'en-US');
    const expected = dimensions.flatMap(dimension => graph.nodes[dimension].map(node => ({ identity: JSON.stringify([dimension, node.key]), tokens: String(node.tokens), records: String(node.records), sessions: String(node.sessions), values: [node.tokens, node.records, node.sessions].map(value => number.format(value)) })));
    const rows = await disclosure.locator('.qp-runtime-nodes tbody tr').evaluateAll(elements => elements.map(element => ({ identity: element.getAttribute('data-identity'), tokens: element.getAttribute('data-tokens'), records: element.getAttribute('data-records'), sessions: element.getAttribute('data-sessions'), values: Array.from(element.querySelectorAll('td')).slice(2).map(cell => cell.textContent) })));
    assert.deepEqual(rows, expected);
    const edges = await disclosure.locator('.qp-runtime-edges tbody tr').evaluateAll(elements => elements.map(element => ({ identity: element.getAttribute('data-identity'), tokens: element.getAttribute('data-tokens'), value: element.querySelector('td:last-child')?.textContent })));
    assert.deepEqual(edges, graph.edges.map(edge => ({ identity: JSON.stringify([edge.column, edge.from, edge.to]), tokens: String(edge.tokens), value: number.format(edge.tokens) })));
    for (const column of [0, 1, 2]) assert.equal(graph.edges.filter(edge => edge.column === column).reduce((sum, edge) => sum + edge.tokens, 0), graph.totals.tokens);
    let inspected = 0;
    for (const [dimension, key] of [['model', 'runtime-model-8'], ['project', null], ['project', ''], ['model', null], ['model', '']] as const) {
      const button = disclosure.locator('.qp-runtime-nodes tbody tr').filter({ has: page.locator('button') });
      const index = expected.findIndex(node => node.identity === JSON.stringify([dimension, key]));
      const target = button.nth(index).locator('button');
      await target.focus(); await page.keyboard.press('Enter');
      const dialog = page.locator('.qp-dialog[open]'); await dialog.waitFor();
      assert.equal(await dialog.locator('h2').textContent(), await target.textContent());
      const node = graph.nodes[dimension].find(node => node.key === key)!;
      assert.deepEqual(await dialog.locator('.qp-detail-grid strong').allTextContents(), [node.tokens, node.sessions, node.callRecords, node.aggregateRecords].map(value => number.format(value)));
      await page.keyboard.press('Escape'); await dialog.waitFor({ state: 'hidden' });
      assert.equal(await target.evaluate(element => element === document.activeElement), true);
      inspected++;
    }
    await page.screenshot({ path: resolve(output, `runtime-expanded-${lang}-${theme}.png`), animations: 'disabled', fullPage: true });
    for (const width of [390, 900, 1280]) {
      await page.setViewportSize({ width, height: 992 });
      const overflow = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, viewport: innerWidth,
        layout: Array.from(document.querySelectorAll<HTMLElement>('.qp-runtime-options,.qp-runtime-options-panel,.qp-runtime-heading-main,.qp-map-scroll,.qp-map')).map(element => {
          const rect = element.getBoundingClientRect();
          return { className: element.className, left: Math.round(rect.left), right: Math.round(rect.right), width: Math.round(rect.width), scrollWidth: element.scrollWidth };
        }),
        elements: Array.from(document.querySelectorAll<HTMLElement>('*')).flatMap(element => {
          const rect = element.getBoundingClientRect();
          return rect.width && (rect.left < -1 || rect.right > innerWidth + 1)
            ? [{ tag: element.tagName, className: String(element.className), left: Math.round(rect.left), right: Math.round(rect.right), width: Math.round(rect.width) }]
            : [];
        }).sort((a, b) => b.right - a.right).slice(0, 8) }));
      assert.equal(overflow.scrollWidth <= overflow.viewport, true, `Runtime overflow at ${width}: ${JSON.stringify(overflow)}`);
      await checkRuntimeGeometry(page, graph, lang, theme, `resize-${width}`);
      await page.locator('.qp-map-scroll').evaluate(element => { element.scrollLeft = element.scrollWidth; element.scrollTop = element.scrollHeight; });
      assert.ok(await page.locator('.qp-map-scroll').evaluate(element => element.scrollLeft > 0 || element.scrollTop > 0), `Runtime scroll did not move at ${width}`);
      await checkRuntimeGeometry(page, graph, lang, theme, `scroll-${width}`);
      await page.locator('.qp-map-scroll').evaluate(element => { element.scrollLeft = 0; element.scrollTop = 0; });
    }
    await summary.focus(); await page.keyboard.press('Enter');
    await disclosure.locator('table').first().waitFor({ state: 'detached' });
    runtimeChecks.push({ lang, theme, nodes: rows.length, edges: edges.length, inspected, modelShares: 8, directionArrows: true, nativeMotion: true });
  } finally {
    db.transaction(() => { db.prepare('DELETE FROM usage_event WHERE source_id=900').run(); db.prepare('DELETE FROM session WHERE source_id=900').run(); db.prepare('DELETE FROM source WHERE id=900').run(); })();
    assert.equal((db.prepare('SELECT COUNT(*) AS count FROM usage_event').get() as { count: number }).count, 43);
  }
}

async function checkSingleProjectRuntime(page: Page, lang: string, theme: string, pending: Set<Request>) {
  const saved = db.prepare('SELECT id,project FROM session ORDER BY id').all() as Array<{ id: number; project: string | null }>;
  try {
    db.prepare('UPDATE session SET project=?').run('Single project fixture');
    await page.setViewportSize({ width: 1586, height: 992 });
    const response = page.waitForResponse(response => new URL(response.url()).pathname === '/api/runtime-map' && response.status() === 200);
    await page.goto('http://127.0.0.1:7804/?runtime-layout=single#overview', { waitUntil: 'domcontentloaded' });
    const graph = await (await response).json() as RuntimeGraph;
    await settled(page, pending);
    assert.equal(graph.nodes.project.length, 1);
    assert.equal(await page.locator('.qp-map').getAttribute('data-single-project'), 'true');
    const project = page.locator('.qp-map-node[data-dimension=project]');
    assert.equal((await project.boundingBox())!.height, 80);
    const projectLabel = await project.evaluate(element => element.getAttribute('aria-label'));
    const projectActiveSessionLabel = new Intl.NumberFormat(lang === 'th' ? 'th-TH' : 'en-US').format(graph.nodes.project[0].activeSessions);
    assert.ok(projectLabel?.includes(projectActiveSessionLabel), `Single-project node aria-label omits its active-session count (${projectLabel})`);
    await checkRuntimeGeometry(page, graph, lang, theme, 'single-project');
    await project.focus(); await page.keyboard.press('Enter');
    const detail = page.locator('.qp-dialog'); await detail.waitFor({ state: 'visible', timeout: 10_000 });
    assert.equal(await detail.getAttribute('open'), '');
    assert.equal(await detail.getAttribute('aria-labelledby'), 'qp-detail-title');
    assert.equal(await page.locator('#qp-detail-title').textContent(), 'Single project fixture');
    await page.keyboard.press('Escape'); await detail.waitFor({ state: 'hidden', timeout: 10_000 });
    assert.equal(await project.evaluate(element => element === document.activeElement), true);
    await page.screenshot({ path: resolve(output, `runtime-single-${lang}-${theme}.png`), animations: 'disabled' });
    // Replace the visible graph on the same React page, exercising observer cleanup.
    const updateRoute = (hash: string) => page.evaluate(hash => { location.hash = hash; }, hash);
    await updateRoute('#overview?range=custom&from=1&to=2'); await settled(page, pending);
    await page.waitForFunction(() => document.querySelector('.qp-runtime') && !document.querySelector('.qp-map'));
    assert.equal(await page.locator('.qp-map-edges>path').count(), 0);
    runtimeGeometryChecks.push({ lang, theme, state: 'empty-replacement', paths: 0, maxError: 0 });
    await updateRoute('#overview?range=today'); await settled(page, pending);
    await checkRuntimeGeometry(page, graph, lang, theme, 'single-restored');
  } finally {
    db.transaction(() => { const restore = db.prepare('UPDATE session SET project=? WHERE id=?'); for (const row of saved) restore.run(row.project, row.id); })();
  }
}

async function checkRuntimeProjectIdentities(page: Page, lang: string, theme: string, pending: Set<Request>) {
  const saved = db.prepare('SELECT id,project FROM session ORDER BY id').all() as Array<{ id: number; project: string | null }>;
  const identities = ['', 'auto', 'null', '"quoted"', ' ไทย / & ', null];
  try {
    const update = db.prepare('UPDATE session SET project=? WHERE id=?');
    saved.forEach((row, index) => update.run(identities[index % identities.length], row.id));
    await page.goto('http://127.0.0.1:7804/?runtime-identities#overview?range=all', { waitUntil: 'domcontentloaded' });
    await page.locator('.qp-pulse-art').waitFor(); await settled(page, pending);
    await openRuntimeMapOptions(page);
    const select = page.locator('.qp-runtime-project select');
    const allResponse = await daemon.inject({ method: 'GET', url: `/api/runtime-map?from=0&to=${fixedNow}`, headers: { 'x-quotapulse-token': 'stable-capture-test' } });
    assert.equal(allResponse.statusCode, 200);
    const allKeys = allResponse.json<RuntimeGraph>().nodes.project.map(node => node.key);
    assert.deepEqual(new Set(allKeys), new Set(identities), 'Fixture must include empty, sentinel-like, quoted, Unicode and missing identities');
    for (const project of [...identities.filter((name): name is string => name !== null), null, '']) {
      await select.selectOption(project === null ? '' : JSON.stringify(project)); await settled(page, pending);
      const expected = project === null ? allKeys : [project];
      await page.waitForFunction(expected => JSON.stringify(Array.from(document.querySelectorAll('.qp-map-node[data-dimension=project]'), node => JSON.parse(node.getAttribute('data-key')!))) === JSON.stringify(expected), expected, { timeout: 5_000 });
      assert.equal(await select.inputValue(), project === null ? '' : JSON.stringify(project));
      if (project === '') assert.equal(await select.locator('option:checked').textContent(), (lang === 'th' ? th : en)['redesign.emptyIdentity']);
    }
    runtimeProjectIdentityChecks.push({ lang, theme, identities, transitions: 7 });
  } finally {
    db.transaction(() => { const restore = db.prepare('UPDATE session SET project=? WHERE id=?'); for (const row of saved) restore.run(row.project, row.id); })();
  }
}

async function waitForRuntimeProject(page: Page, project: string) {
  // Network idle alone does not assert the asynchronous React scope commit.
  await page.waitForFunction(project => {
    const nodes = [...document.querySelectorAll('.qp-runtime .qp-map-node[data-dimension=project]')];
    return nodes.length === 1 && nodes[0].getAttribute('data-key') === JSON.stringify(project);
  }, project, { timeout: 5_000 });
}

async function checkTopModelNavigation(page: Page, target: ReturnType<Page['locator']>, model: string | null, pending: Set<Request>) {
  const overviewUrl = page.url();
  const originalScope = new URLSearchParams(new URL(overviewUrl).hash.split('?')[1] ?? '');
  assert.equal(await target.evaluate(element => element.tagName), 'A', 'Top Models uses a native link');
  const href = await target.getAttribute('href'); assert.ok(href?.startsWith('#models?'));
  const query = new URLSearchParams(href.slice('#models?'.length));
  assert.equal(query.get('range'), originalScope.get('range') ?? 'today');
  for (const key of ['from', 'to', 'source', 'bucket']) assert.equal(query.get(key), originalScope.get(key), `Model drill-down preserves ${key}`);
  if (model === null) assert.equal(query.get('model_missing'), '1'); else assert.equal(query.get('model'), model);
  assert.equal(query.has('project'), false, 'Selected runtime project must not narrow a global top model');
  const response = page.waitForResponse(reply => {
    const url = new URL(reply.url());
    return url.pathname === '/api/model-detail' && reply.status() === 200 && (model === null ? url.searchParams.get('model_missing') === '1' : model === '' ? url.searchParams.get('model_empty') === '1' : url.searchParams.get('model') === model);
  });
  await target.focus(); await page.keyboard.press('Enter');
  await page.getByTestId('production-models').waitFor(); await settled(page, pending);
  const detailReply = await response; const requestScope = new URL(detailReply.url()).searchParams;
  if (originalScope.get('range') === 'custom') {
    assert.equal(requestScope.get('from'), originalScope.get('from'));
    assert.equal(requestScope.get('to'), originalScope.get('to'));
  }
  assert.equal(requestScope.get('source_id'), originalScope.get('source'));
  assert.equal(await page.getByRole('dialog').count(), 0, 'Top Models must not open the map-project detail dialog');
  if (model !== null && model !== '') assert.equal(await page.locator('.qp-model-table-wrap tr[data-selected=true] .qp-model-name').textContent(), model);
  const result = await detailReply.json() as ModelDetailResponse;
  await page.goto(overviewUrl, { waitUntil: 'domcontentloaded' });
  await page.getByTestId('production-overview').locator('.qp-pulse-art').waitFor(); await settled(page, pending);
  await page.evaluate(() => document.fonts.ready);
  return result;
}

async function checkTopModelProjectScope(page: Page, lang: string, theme: string, pending: Set<Request>) {
  const row = db.prepare('SELECT u.* FROM usage_event u JOIN session s ON s.id=u.session_id WHERE s.project=? ORDER BY u.id LIMIT 1').get(referenceProjects[1]) as Record<string, unknown> & { id: number; source_id: number };
  assert.ok(row);
  const model = 'Outside project & β / model';
  const values: Record<string, unknown> = { model, ts: fixedNow - 15_000, input_tokens: 150_000_000, cached_input_tokens: 0, output_tokens: 50_000_000, total_tokens: 200_000_000, cost_source: 'unknown', cost_usd: null, cost_input_usd: null, cost_cached_input_usd: null, cost_cache_write_usd: null, cost_output_usd: null, cost_cache_saving_usd: null, price_provider: null };
  const keys = Object.keys(values); const update = db.prepare(`UPDATE usage_event SET ${keys.map(key => `${key}=?`).join(',')} WHERE id=?`);
  const originalUrl = page.url(); const day = new Date(fixedNow); day.setHours(0, 0, 0, 0);
  try {
    update.run(...keys.map(key => values[key]) as any[], row.id);
    for (const source of [null, row.source_id]) {
      const params = new URLSearchParams({ range: 'custom', from: String(day.getTime()), to: String(fixedNow + 1), bucket: 'hour' });
      if (source !== null) params.set('source', String(source));
      await page.goto(`http://127.0.0.1:7804/?model-drilldown-scope=foreign#overview?${params}`, { waitUntil: 'domcontentloaded' });
      await page.getByTestId('production-overview').locator('.qp-pulse-art').waitFor(); await settled(page, pending);
      await openRuntimeMapOptions(page); await page.locator('.qp-runtime-project select').selectOption(JSON.stringify(referenceProjects[0])); await settled(page, pending); await waitForRuntimeProject(page, referenceProjects[0]);
      const foreignInMap = await page.locator('.qp-map-node[data-dimension=model]').evaluateAll(elements => elements.some(element => element.getAttribute('data-key') === JSON.stringify('Outside project & β / model')));
      assert.equal(foreignInMap, false, 'Regression fixture must keep the global model outside the selected map project');
      const target = page.locator('.qp-model-row').filter({ hasText: model }); assert.equal(await target.count(), 1);
      const detail = await checkTopModelNavigation(page, target, model, pending);
      assert.equal(detail.points.reduce((sum, point) => sum + point.tokens, 0), 200_000_000, 'Drill-down must expose the real global model total, not map-project fallback zero');
      assert.equal(detail.scope.from, day.getTime()); assert.equal(detail.scope.to, fixedNow + 1);
      assert.equal(detail.scope.sourceId ?? null, source);
      topModelScopeChecks.push({ lang, theme, model, source, tokens: 200_000_000, runtimeProject: referenceProjects[0], customBoundsPreserved: true });
    }
  } finally {
    update.run(...keys.map(key => row[key]) as any[], row.id);
    await page.goto(originalUrl, { waitUntil: 'domcontentloaded' }); await settled(page, pending);
  }
}

async function checkModelMarks(page: Page, lang: string, theme: string, pending: Set<Request>) {
  const saved = db.prepare('SELECT id,model FROM usage_event ORDER BY id').all() as Array<{ id: number; model: string | null }>;
  const replacements = [
    ['DeepSeek V4.1', 'deepseek-v4-fixture', 'deepseek'],
    ['GPT-5.x', 'openai/gpt-5-fixture', 'openai'],
    ['Claude 3.7', 'claude-3.7-fixture', 'anthropic'],
    ['Claude 3.5', 'claude-3.5-fixture', 'anthropic'],
  ] as const;
  const day = new Date(fixedNow); day.setHours(0, 0, 0, 0);
  const url = `/api/runtime-map?from=${day.getTime()}&to=${fixedNow + 1}`;
  const headers = { 'x-quotapulse-token': 'stable-capture-test' };
  const baseline = (await daemon.inject({ url, headers })).json<RuntimeGraph>();
  const pattern = '**/api/runtime-map?*';
  let routed = false;
  try {
    db.transaction(() => {
      const update = db.prepare('UPDATE usage_event SET model=? WHERE model=?');
      for (const [prior, name] of replacements) update.run(name, prior);
    })();
    const graph = (await daemon.inject({ url, headers })).json<RuntimeGraph>();
    assert.deepEqual(graph.totals, baseline.totals, 'Maker metadata must not alter usage totals');
    for (const [, name, vendor] of replacements) assert.equal(graph.nodes.model.find(node => node.key === name)?.vendor, vendor);
    assert.equal(graph.nodes.model.filter(node => !node.vendor).length, 1);
    for (const column of [0, 1, 2]) assert.equal(graph.edges.filter(edge => edge.column === column).reduce((sum, edge) => sum + edge.tokens, 0), graph.totals.tokens);
    await page.setViewportSize({ width: 1586, height: 992 });
    await page.goto('http://127.0.0.1:7804/?model-marks=known#overview', { waitUntil: 'domcontentloaded' });
    await settled(page, pending);
    await openRuntimeMapOptions(page);
    await page.locator('.qp-runtime-project select').selectOption(''); await settled(page, pending);
    const hero = page.locator('.qp-model-row'), runtime = page.locator('.qp-map-node[data-dimension=model]');
    const displayedModels = graph.nodes.model.slice(0, 5);
    assert.equal(await hero.count(), displayedModels.length);
    assert.equal(await runtime.count(), graph.nodes.model.length);
    for (const [index, node] of graph.nodes.model.entries()) {
      assert.equal(await runtime.nth(index).getAttribute('data-key'), JSON.stringify(node.key));
      assert.equal(await runtime.nth(index).getAttribute('data-tokens'), String(node.tokens));
      const icons = [[runtime.nth(index).locator('.qp-node-icon'), 15]] as const;
      for (const [icon, size] of index < displayedModels.length
        ? [[hero.nth(index).locator('.qp-model-identity i'), 18] as const, ...icons]
        : icons) {
        assert.equal(await icon.getAttribute('data-model-vendor'), node.vendor ?? null);
        assert.equal(await icon.getAttribute('aria-hidden'), 'true');
        if (!node.vendor) { assert.equal(await icon.locator('svg.lucide-box').count(), 1); continue; }
        assert.equal(await icon.locator('svg.lucide-box').count(), 0);
        const mark = icon.locator('.qp-model-mark');
        const box = (await mark.boundingBox())!;
        assert.equal(box.width, size); assert.equal(box.height, size);
        const vectors = await mark.locator('svg').evaluateAll(elements => elements.filter(element => element.getBoundingClientRect().width > 0).map(element => {
          const rect = element.getBoundingClientRect();
          return { x: rect.x, y: rect.y, width: rect.width, height: rect.height, hidden: element.getAttribute('aria-hidden'), focusable: element.getAttribute('focusable'), paths: element.querySelectorAll('path').length };
        }));
        assert.equal(vectors.length, 1); assert.ok(vectors[0].paths > 0);
        assert.equal(vectors[0].hidden, 'true'); assert.equal(vectors[0].focusable, 'false');
        assert.ok(vectors[0].x >= box.x - .1 && vectors[0].y >= box.y - .1 && vectors[0].x + vectors[0].width <= box.x + size + .1 && vectors[0].y + vectors[0].height <= box.y + size + .1, `${node.vendor} maker artwork exceeds its frame`);
      }
    }
    await checkRuntimeGeometry(page, graph, lang, theme, 'known-model-makers');
    await page.screenshot({ path: resolve(output, `model-marks-${lang}-${theme}.png`), animations: 'disabled' });
    const selected = displayedModels.findIndex(node => node.vendor === 'openai');
    const target = hero.nth(selected);
    await checkTopModelNavigation(page, target, graph.nodes.model[selected].key, pending);
    // An older daemon may omit the additive maker field. Keep its real totals and names.
    const legacy = { ...graph, nodes: { ...graph.nodes, model: graph.nodes.model.map(({ vendor: _vendor, ...node }) => node) } };
    await page.route(pattern, route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(legacy) })); routed = true;
    await page.goto('http://127.0.0.1:7804/?model-marks=legacy#overview', { waitUntil: 'domcontentloaded' }); await settled(page, pending);
    assert.equal(await page.locator('.qp-model-identity i[data-model-vendor],.qp-map-node[data-dimension=model] .qp-node-icon[data-model-vendor]').count(), 0);
    assert.equal(await page.locator('.qp-model-identity i svg.lucide-box').count(), displayedModels.length);
    assert.equal(await page.locator('.qp-map-node[data-dimension=model] .qp-node-icon svg.lucide-box').count(), graph.nodes.model.length);
    assert.deepEqual(await page.locator('.qp-map-node[data-dimension=model]').evaluateAll(elements => elements.map(element => ({ key: element.getAttribute('data-key'), tokens: element.getAttribute('data-tokens') }))), graph.nodes.model.map(node => ({ key: JSON.stringify(node.key), tokens: String(node.tokens) })));
    modelMarkChecks.push({ lang, theme, vendors: replacements.map(([, , vendor]) => vendor), unknown: 1, tokens: graph.totals.tokens, legacyFallback: true, keyboardDrilldown: true, framedMarkContained: true });
  } finally {
    if (routed) await page.unroute(pattern);
    db.transaction(() => { const restore = db.prepare('UPDATE usage_event SET model=? WHERE id=?'); for (const row of saved) restore.run(row.model, row.id); })();
  }
}

async function checkPulseCore(page: Page, lang: string, theme: string, pending: Set<Request>) {
  const copy = lang === 'th' ? th : en;
  const home = 'http://127.0.0.1:7804/?pulse-core=asset#overview';
  await page.goto(home, { waitUntil: 'domcontentloaded' });
  await page.locator('.qp-quota').first().waitFor(); await settled(page, pending);
  const image = page.getByTestId('pulse-earth');
  const assetUrl = new URL((await image.getAttribute('href'))!, home).href;
  const response = await page.request.get(assetUrl);
  assert.equal(response.status(), 200);
  assert.ok(response.headers()['content-type']?.startsWith('image/png'));
  const assetSha256 = sha(readFileSync(resolve(root, 'packages/web/public/redesign/pulse-earth-v4.png')));
  assert.equal(sha(await response.body()), assetSha256, 'Served Earth asset differs from the retained source');
  const imageWidth = await page.evaluate(url => new Promise<number>((resolve, reject) => {
    const image = new Image(); image.onload = () => resolve(image.naturalWidth);
    image.onerror = () => reject(new Error('Earth asset failed to decode')); image.src = url;
  }), assetUrl);
  assert.equal(imageWidth, 1254);
  assert.equal(await image.locator('..').getAttribute('aria-hidden'), 'true', 'Decorative Earth must not replace the readable quota label');
  const ambient = await page.locator('.qp-pulse-ambient').evaluate(element => {
    const field = element.getBoundingClientRect(), pulse = element.closest('.qp-pulse')!.getBoundingClientRect();
    return { width: field.width, height: field.height, pulseWidth: pulse.width,
      centerError: Math.abs(field.left + field.width * 375 / 760 - pulse.left - pulse.width / 2),
      decorative: element.getAttribute('aria-hidden') === 'true' && getComputedStyle(element).pointerEvents === 'none',
      staticArtwork: element.getAnimations({ subtree: true }).length === 0 };
  });
  assert.ok(ambient.width >= ambient.pulseWidth * 2, 'Reference decoration must extend beyond the globe');
  assert.ok(ambient.centerError < 1);
  assert.equal(ambient.decorative, true); assert.equal(ambient.staticArtwork, true);
  pulseAmbientChecks.push({ lang, theme, width: ambient.width, height: ambient.height, centerError: ambient.centerError, decorative: ambient.decorative, staticArtwork: ambient.staticArtwork });
  const data = (await daemon.inject({ method: 'GET', url: '/api/overview', headers: { 'x-quotapulse-token': 'stable-capture-test' } })).json<Overview>();
  const selectedUsed: number[] = [];
  const quotas = page.locator('.qp-quota');
  for (let index = 0; index < await quotas.count(); index++) {
    const button = quotas.nth(index);
    const owner = await button.getAttribute('data-owner');
    const window = await button.getAttribute('data-window');
    const reading = data.limits.filter(limit => (limit.subscription_display_name ?? limit.account_display_name ?? limit.display_name) === owner && limit.window_kind === window).sort((a, b) => b.last_seen_at - a.last_seen_at)[0];
    assert.ok(reading && reading.used_percent !== null);
    const used = reading.used_percent!;
    await button.click();
    await page.waitForFunction(value => document.querySelector('.qp-pulse-label strong')?.textContent === `${value}%`, used);
    assert.equal(await page.getByTestId('pulse-progress').getAttribute('stroke-dasharray'), `${Math.min(100, used)} 100`);
    const meter = page.locator('.qp-metric-meter');
    assert.equal(await meter.getAttribute('data-value'), String(used), 'Metric rail meter must follow the selected quota');
    const selectedWindowLabel = await button.locator('.qp-quota-heading').evaluate(element => element.firstElementChild?.firstChild?.textContent?.trim() ?? '');
    assert.equal(await meter.locator('.qp-metric-meter-context').textContent(), selectedWindowLabel, 'Metric rail meter must identify the selected quota window');
    assert.equal(await meter.locator('small strong').textContent(), `${Math.round(used)}%`);
    assert.equal(await page.locator('.qp-pulse-state').textContent(), window === 'monthly'
      ? lang === 'th' ? 'ใช้โควตารายเดือน' : 'Monthly used'
      : lang === 'th' ? 'โควตาที่ใช้ไป' : 'Quota used');
    const pill = page.getByTestId('pulse-runway');
    assert.equal(await pill.getAttribute('data-reset-at'), String(reading.resets_at));
    const projectedAt = reading.forecast?.status === 'ready' && reading.forecast.projectedFullAt! > fixedNow ? reading.forecast.projectedFullAt : null;
    assert.equal(await pill.getAttribute('data-projected-at'), projectedAt === null ? null : String(projectedAt));
    const runwayConsequence = page.getByTestId('quota-runway-consequence');
    if (projectedAt === null) {
      const forecastKey = reading.forecast?.status === 'flat' ? 'redesign.forecastFlat'
        : reading.forecast?.status === 'reset' ? 'redesign.forecastReset' : 'redesign.forecastInsufficient';
      assert.equal(await runwayConsequence.textContent(), copy[forecastKey]);
    } else if (projectedAt < reading.resets_at!) {
      const beforeReset = reading.resets_at! - projectedAt;
      const durationBeforeReset = beforeReset < 60_000 ? '<1m' : countdown(fixedNow + beforeReset, fixedNow);
      assert.equal(await runwayConsequence.textContent(), `${copy['redesign.runwayHitLimitLead']} ${durationBeforeReset} ${copy['redesign.beforeReset']}${lang === 'th' ? '' : '.'}`);
    } else assert.equal(await runwayConsequence.textContent(), copy['redesign.runwayAfterReset']);
    const projection = page.getByTestId('pulse-projection');
    if (projectedAt === null) assert.equal(await projection.count(), 0, 'Do not state a projection without a valid forecast');
    else if (projectedAt < reading.resets_at!) {
      const expectedDuration = projectedAt - fixedNow < 60_000 ? '<1m' : countdown(projectedAt, fixedNow);
      assert.equal(await projection.textContent(), lang === 'th'
        ? `ด้วยอัตราปัจจุบัน คาดว่าโควตาจะเต็มในอีก ${expectedDuration} ก่อนรีเซ็ต`
        : `At the current pace, quota is projected to fill in ${expectedDuration} before reset.`);
    } else assert.equal(await projection.textContent(), lang === 'th'
      ? 'ด้วยอัตราปัจจุบัน คาดว่าจะยังใช้โควตาไม่เต็มก่อนรีเซ็ต'
      : 'At the current pace, the quota is projected to remain within its limit until reset.');
    const track = page.locator('.qp-runway-track');
    assert.equal(await track.getAttribute('data-now'), String(fixedNow));
    assert.equal(await track.getAttribute('data-reset-at'), String(reading.resets_at));
    assert.equal(await track.getAttribute('data-projected-at'), projectedAt === null ? null : String(projectedAt));
    const expectedMarker = projectedAt !== null && projectedAt < reading.resets_at! ? (projectedAt - fixedNow) / (reading.resets_at! - fixedNow) * 100 : null;
    assert.equal(await track.locator('.qp-runway-marker').count(), expectedMarker === null ? 0 : 1);
    if (expectedMarker !== null) {
      const percent = await track.locator('.qp-runway-marker').evaluate(element => parseFloat((element as HTMLElement).style.left));
      // CSSOM serializes the inline percentage to four decimal places.
      assert.ok(Math.abs(percent - expectedMarker) < 0.00005, `Runway marker must reflect forecast/reset timestamps (${percent} != ${expectedMarker}; projected=${projectedAt}; reset=${reading.resets_at}; owner=${owner}; window=${window})`);
    }
    assert.equal(await page.locator('.qp-runway-labels time').last().getAttribute('datetime'), new Date(reading.resets_at!).toISOString());
    if (projectedAt === null) assert.equal(await pill.locator('strong').first().textContent(), lang === 'th' ? 'ไม่ทราบ' : 'Unknown');
    const reducedSeconds = await page.getByTestId('pulse-progress').evaluate(element => parseFloat(getComputedStyle(element).transitionDuration));
    assert.ok(reducedSeconds <= 0.001, `Reduced motion must suppress the quota transition, observed ${reducedSeconds}s`);
    selectedUsed.push(used);
  }
  const pattern = '**/api/overview*';
  for (const used of [100, 0, 125, 83.123456789, 99.99999999999999, 0.0000001, null]) {
    await page.route(pattern, route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ...data, limits: data.limits.map(limit => ({ ...limit, used_percent: used })) }) }));
    try {
      await page.goto(`http://127.0.0.1:7804/?pulse-core=${used ?? 'unknown'}#overview`, { waitUntil: 'domcontentloaded' });
      await page.locator('.qp-core-grid').waitFor(); await settled(page, pending);
      assert.equal(await page.locator('.qp-pulse-label strong').textContent(), used === null ? '—' : `${used}%`);
      const originalViewport = page.viewportSize()!;
      const widths = used !== null && !Number.isInteger(used) ? [390, 900, 1280, originalViewport.width] : [originalViewport.width];
      for (const width of widths) {
        await page.setViewportSize({ width, height: originalViewport.height });
        const labelGeometry = await page.locator('.qp-pulse').evaluate(element => {
          const art = element.querySelector('.qp-pulse-art')!.getBoundingClientRect();
          const value = element.querySelector('.qp-pulse-label strong')!;
          const number = value.getBoundingClientRect();
          const caption = element.querySelector('.qp-pulse-state')!.getBoundingClientRect();
          return { left: number.left, right: number.right, bottom: number.bottom, captionTop: caption.top,
            globeLeft: art.left + art.width * 66 / 360, globeRight: art.left + art.width * 294 / 360,
            fontStyle: getComputedStyle(value).fontStyle, pageOverflow: document.documentElement.scrollWidth > innerWidth };
        });
        assert.ok(labelGeometry.left >= labelGeometry.globeLeft && labelGeometry.right <= labelGeometry.globeRight,
          `Quota label must fit the globe at ${lang}/${theme}/${width}/${used}: ${JSON.stringify(labelGeometry)}`);
        assert.ok(labelGeometry.bottom <= labelGeometry.captionTop + 0.5, `Quota label overlaps its caption at ${lang}/${theme}/${width}/${used}`);
        assert.equal(labelGeometry.pageOverflow, false, `Quota label causes page overflow at ${lang}/${theme}/${width}/${used}`);
        if (theme === 'dark' && width >= 1536) assert.equal(labelGeometry.fontStyle, 'normal');
      }
      await page.setViewportSize(originalViewport);
      const progress = page.getByTestId('pulse-progress');
      if (used === null) {
        assert.equal(await progress.count(), 0, 'Unknown quota must not render an invented progress arc');
        assert.equal(await page.getByTestId('pulse-projection').count(), 0, 'Unknown quota must not render a projected fill sentence');
        assert.equal(await page.getByTestId('pulse-runway').getAttribute('data-projected-at'), null);
        assert.equal(await page.getByTestId('pulse-runway').getAttribute('data-reset-at'), null);
        assert.equal(await page.locator('.qp-runway-track').count(), 0, 'Unknown quota must not invent a runway timeline');
      }
      else {
        assert.equal(await progress.getAttribute('stroke-dasharray'), `${Math.min(100, used)} 100`);
        if (used === 0) assert.equal(await progress.getAttribute('stroke-linecap'), 'butt', 'Zero progress must not show a rounded minimum dot');
      }
    } finally { await page.unroute(pattern); }
  }
  await page.goto(home, { waitUntil: 'domcontentloaded' });
  await page.locator('.qp-quota').first().waitFor(); await settled(page, pending);
  for (const state of ['imminent', 'after-reset', 'flat', 'stale', 'expired'] as const) {
    const fixture = { ...data, limits: data.limits.map(limit => ({ ...limit,
      last_seen_at: state === 'stale' ? fixedNow - 7_200_000 : fixedNow,
      resets_at: state === 'expired' ? fixedNow - 1 : limit.resets_at,
      forecast: { ...limit.forecast, status: state === 'flat' ? 'flat' : 'ready', projectedFullAt: state === 'flat' ? null : state === 'after-reset' ? limit.resets_at! + 60_000 : fixedNow + 30_000 },
    })) };
    await page.route(pattern, route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fixture) }));
    try {
      await page.goto(`http://127.0.0.1:7804/?runway-state=${state}#overview`, { waitUntil: 'domcontentloaded' });
      await page.getByTestId('quota-runway').waitFor(); await settled(page, pending);
      const track = page.locator('.qp-runway-track');
      if (state === 'stale' || state === 'expired') {
        assert.equal(await track.count(), 0, `${state} quota must not display a live timeline`);
        assert.equal(await page.locator('.qp-runway-message').isVisible(), true);
        assert.equal(await page.getByTestId('quota-runway-consequence').count(), 0, `${state} quota must not display a runway consequence`);
        assert.equal(await page.getByTestId('pulse-projection').count(), 0, `${state} quota must not display a projected fill sentence`);
      } else {
        assert.equal(await track.locator('.qp-runway-marker').count(), state === 'imminent' ? 1 : 0);
        assert.equal(await track.locator('.qp-runway-risk').count(), state === 'imminent' ? 1 : 0);
        const reset = Number(await track.getAttribute('data-reset-at'));
        const projected = state === 'flat' ? null : state === 'after-reset' ? reset + 60_000 : fixedNow + 30_000;
        assert.equal(await track.getAttribute('data-projected-at'), projected === null ? null : String(projected));
        if (state === 'imminent') {
          const beforeReset = reset - projected!;
          const durationBeforeReset = beforeReset < 60_000 ? '<1m' : countdown(fixedNow + beforeReset, fixedNow);
          assert.equal(await page.getByTestId('quota-runway-consequence').textContent(), `${copy['redesign.runwayHitLimitLead']} ${durationBeforeReset} ${copy['redesign.beforeReset']}${lang === 'th' ? '' : '.'}`);
        }
        if (state === 'after-reset') assert.equal(await page.getByTestId('quota-runway-consequence').textContent(), copy['redesign.runwayAfterReset']);
        if (state === 'flat') assert.equal(await page.getByTestId('quota-runway-consequence').textContent(), copy['redesign.forecastFlat']);
        if (state === 'imminent') {
          assert.ok((await page.locator('.qp-runway-outcome>strong').first().textContent())!.startsWith('<1m'));
          const marker = await track.locator('.qp-runway-marker').evaluate(element => parseFloat((element as HTMLElement).style.left));
          assert.ok(Math.abs(marker - 30_000 / (reset - fixedNow) * 100) < 0.00001);
        }
        if (state === 'flat') {
          assert.equal(await page.locator('.qp-runway-labels small').textContent(), lang === 'th' ? 'ไม่ทราบ' : 'Unknown');
          assert.equal(await page.getByTestId('pulse-projection').count(), 0, 'Flat usage must not claim a fill date');
        }
        if (state === 'imminent') {
          const expected = lang === 'th'
            ? 'ด้วยอัตราปัจจุบัน คาดว่าโควตาจะเต็มในอีก <1m ก่อนรีเซ็ต'
            : 'At the current pace, quota is projected to fill in <1m before reset.';
          assert.equal(await page.getByTestId('pulse-projection').textContent(), expected);
        }
        if (state === 'after-reset') assert.equal(await page.getByTestId('pulse-projection').textContent(), lang === 'th'
          ? 'ด้วยอัตราปัจจุบัน คาดว่าจะยังใช้โควตาไม่เต็มก่อนรีเซ็ต'
          : 'At the current pace, the quota is projected to remain within its limit until reset.');
      }
    } finally { await page.unroute(pattern); }
  }
  await page.goto(home, { waitUntil: 'domcontentloaded' }); await page.locator('.qp-overview-period select').waitFor(); await settled(page, pending);
  pulseCoreChecks.push({ lang, theme, assetSha256, imageWidth, selectedUsed, boundaries: [0, 100, 125, 83.123456789, 99.99999999999999, 0.0000001], unknown: true, reducedMotion: true });
}

async function checkRecentActivity(page: Page, lang: string, theme: string, pending: Set<Request>) {
  const home = 'http://127.0.0.1:7804/?recent-activity=actual#overview';
  const response = page.waitForResponse(response => new URL(response.url()).pathname === '/api/usage-events' && response.status() === 200);
  const activityRequests: URL[] = [];
  const collectActivityRequest = (request: Request) => {
    const url = new URL(request.url());
    if (url.pathname === '/api/usage-events') activityRequests.push(url);
  };
  page.on('request', collectActivityRequest);
  await page.goto(home, { waitUntil: 'domcontentloaded' });
  const url = new URL((await response).url());
  const firstHarnessData = (await daemon.inject({ method: 'GET', url: url.pathname + url.search, headers: { 'x-quotapulse-token': 'stable-capture-test' } })).json<UsageEventsResponse>();
  const globalScope = { ...firstHarnessData.scope };
  delete globalScope.harness;
  const data = (await daemon.inject({ method: 'GET', url: `/api/usage-events?${usageEventParams(globalScope)}&limit=500&offset=0`, headers: { 'x-quotapulse-token': 'stable-capture-test' } })).json<UsageEventsResponse>();
  await settled(page, pending);
  page.off('request', collectActivityRequest);
  const cards = page.locator('.qp-activity-item');
  const expectedRows = latestActivityByHarness(data.rows);
  assert.equal(expectedRows.length, 4, 'Reference Overview fixture must expose all four recorded harnesses');
  assert.equal(await cards.count(), expectedRows.length);
  const perHarnessRequests = activityRequests.filter(request => request.searchParams.get('limit') === '1' && request.searchParams.has('harness'));
  const perHarnessLatestQueries = new Set(perHarnessRequests.map(request => request.searchParams.get('harness'))).size >= 4;
  assert.ok(perHarnessLatestQueries,
    'Recent activity must query the newest row per harness so a high-volume harness cannot starve others');
  assert.equal(new Set(expectedRows.map(record => record.harness.toLowerCase())).size, expectedRows.length, 'Activity cards must use distinct harnesses');
  const locale = lang === 'th' ? 'th-TH' : 'en-US';
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
  const compact = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 });
  for (const [index, record] of expectedRows.entries()) {
    const card = cards.nth(index);
    assert.equal(await card.getAttribute('data-record-id'), String(record.event_id));
    assert.equal(await card.getAttribute('data-grain'), record.grain);
    assert.equal(await card.locator('.qp-activity-meta time').getAttribute('datetime'), new Date(record.timestamp_ms).toISOString());
    const expectedHarness = ({ codex: 'Codex CLI', hermes: 'Hermes Agent', 'claude-code': 'Claude Code', opencode: 'OpenCode' } as Record<string, string>)[record.harness] ?? record.harness;
    assert.equal(await card.locator('.qp-activity-identity b').textContent(), expectedHarness);
    assert.equal(await card.getAttribute('href'), record.session_key === null ? '#history?range=today' : `#history?range=all&session_id=${record.session_key}`);
    const trendScope = activityTrendScope(globalScope, record, data.now);
    assert.equal(trendScope !== null, record.grain === 'call' && record.model !== null && record.provider !== null);
    const minute = trendScope ? (await daemon.inject({ method: 'GET', url: `/api/trend?bucket=minute&group_by=none&${usageEventParams(trendScope)}`, headers: { 'x-quotapulse-token': 'stable-capture-test' } })).json<MinuteTrendResponse>() : null;
    const rate = activityTokensPerMinute(minute);
    const rateValue = card.locator('.qp-activity-value strong');
    assert.equal(await rateValue.getAttribute('data-rate-value'), rate === null ? null : String(rate));
    const expectedState = record.grain === 'session_aggregate' ? 'aggregate' : rate === null ? 'unavailable' : 'measured';
    const expectedValue = record.grain === 'session_aggregate' ? compact.format(record.total_tokens) : rate === null ? '—' : compact.format(rate);
    assert.equal(await card.locator('.qp-activity-value').getAttribute('data-rate-state'), expectedState);
    assert.equal(await rateValue.textContent(), expectedValue);
    const sparklineLocator = card.locator('canvas.qp-activity-sparkline');
    const hasSparkline = await sparklineLocator.count() === 1;
    const expectedSparkline = Boolean(minute?.coverage.includedRecords && record.grain === 'call' && record.model && record.provider);
    assert.equal(hasSparkline, expectedSparkline, 'Only recorded minute data for an individual call may draw a waveform');
    const sparkline = hasSparkline ? await sparklineLocator.boundingBox() : null;
    if (hasSparkline) assert.ok(sparkline && Math.abs(sparkline.height - ACTIVITY_SPARKLINE_HEIGHT) < .1, 'Recorded call waveform must use the reference-sized chart row');
    assert.equal(await card.locator('.qp-activity-value small').textContent(), record.grain === 'session_aggregate' ? (lang === 'th' ? 'โทเค็นที่ตรวจพบ' : 'tokens observed') : (lang === 'th' ? 'โทเค็น/นาที' : 'tokens/min'));
    const points = await card.locator('[data-at][data-value]').evaluateAll(elements => elements.map(element => ({ at: Number(element.getAttribute('data-at')), value: Number(element.getAttribute('data-value')) })));
    if (minute?.coverage.includedRecords) {
      const firstBucket = Math.floor(minute.from / 60_000) * 60_000;
      const expected = Array.from({ length: Math.ceil(minute.to / 60_000) - firstBucket / 60_000 }, (_, offset) => {
        const at = firstBucket + offset * 60_000;
        return { at, value: minute.rows.filter(row => row.bucket_ts === at).reduce((sum, row) => sum + row.total_tokens, 0) };
      });
      assert.deepEqual(points, expected);
      const canvas = card.locator('canvas.qp-activity-sparkline');
      const bitmap = await canvas.evaluate(async (element: HTMLCanvasElement, input: { expected: Array<{ at: number; value: number }>; chartHeight: number }) => {
        const { expected, chartHeight } = input;
        const rect = element.getBoundingClientRect(), context = element.getContext('2d')!;
        const pixels = context.getImageData(0, 0, element.width, element.height).data;
        const maximum = Math.max(...expected.map(point => point.value));
        // Independent endpoint checks use API buckets, not canvas fallback metadata.
        const margin = Math.max(1, rect.width * .008), first = expected[0].at, last = expected.at(-1)!.at;
        const covered = expected.every(point => {
          const x = (last > first ? margin + (rect.width - 2 * margin) * (point.at - first) / (last - first) : rect.width / 2) * element.width / rect.width;
          const y = (chartHeight - 1 - (chartHeight - 2) * point.value / (maximum || 1)) * element.height / chartHeight;
          for (let py = Math.max(0, Math.floor(y) - 1); py <= Math.min(element.height - 1, Math.ceil(y) + 1); py++)
            for (let px = Math.max(0, Math.floor(x) - 1); px <= Math.min(element.width - 1, Math.ceil(x) + 1); px++)
              if (pixels[(py * element.width + px) * 4 + 3] > 64) return true;
          return false;
        });
        const digest = await crypto.subtle.digest('SHA-256', pixels.buffer);
        return { width: element.width, height: element.height, cssWidth: rect.width, dpr: devicePixelRatio, covered,
          paintedPixels: pixels.filter((value, index) => index % 4 === 3 && value > 0).length,
          sha256: [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2, '0')).join('') };
      }, { expected, chartHeight: ACTIVITY_SPARKLINE_HEIGHT });
      assert.equal(bitmap.width, Math.round(bitmap.cssWidth * bitmap.dpr));
      assert.equal(bitmap.height, Math.round(ACTIVITY_SPARKLINE_HEIGHT * bitmap.dpr));
      assert.equal(bitmap.covered, true, 'Canvas must paint the independent API bucket positions');
      assert.ok(bitmap.paintedPixels > 0);
      activityBitmapChecks.push({ lang, theme, recordId: record.event_id, points: expected.length, width: bitmap.width, height: bitmap.height, paintedPixels: bitmap.paintedPixels, sha256: bitmap.sha256 });
    } else assert.equal(points.length, 0);
  }
  const allTrend = (await daemon.inject({ method: 'GET', url: `/api/trend?bucket=minute&group_by=none&${new URLSearchParams({ from: String(globalScope.from), to: String(globalScope.to), ...(globalScope.sourceId === undefined ? {} : { source_id: String(globalScope.sourceId) }), grain: 'call' })}`, headers: { 'x-quotapulse-token': 'stable-capture-test' } })).json<MinuteTrendResponse>();
  const totalRate = activityTokensPerMinute(allTrend);
  assert.equal(await page.locator('.qp-activity-total').getAttribute('data-rate-state'), totalRate === null ? 'unavailable' : 'measured');
  assert.equal(await page.locator('[data-activity-total]').textContent(), `${totalRate === null ? '—' : compact.format(totalRate)} ${lang === 'th' ? 'โทเค็น/นาที' : 'tokens/min'}`);
  const rendererRecord = expectedRows.find(record => record.grain === 'call' && record.model !== null && record.provider !== null);
  assert.ok(rendererRecord, 'Activity renderer test requires a recorded call with a known model and provider');
  await checkActivityRenderer(page, lang, theme, pending, rendererRecord.timestamp_ms);
  const first = cards.first(), href = await first.getAttribute('href');
  await first.focus(); await page.keyboard.press('Enter'); await page.waitForURL(url => url.hash === href);
  await page.getByTestId('usage-history').waitFor({ timeout: 15000 });
  await page.locator('.qp-history-records[aria-busy="false"]').waitFor({ timeout: 15000 });
  await settled(page, pending);
  assert.equal(await page.locator('.qp-history-records table').isVisible(), true, 'Keyboard History destination did not load its actual records');
  const payload = structuredClone(data);
  payload.rows = payload.rows.slice(0, 1).map(record => ({ ...record, total_tokens: 123456789012345, grain: 'unknown', session_key: null, model: null, provider: null, harness: 'Very long recorded harness identity for overflow checking' }));
  const pattern = (candidate: URL) => candidate.origin === url.origin && candidate.pathname === '/api/usage-events';
  let diagnosticReads = 0;
  const handler = async (route: Route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    diagnosticReads++;
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(payload) });
  };
  await page.route(pattern, handler);
  try {
    await page.goto('http://127.0.0.1:7804/?recent-activity=unknown#overview', { waitUntil: 'domcontentloaded' }); await settled(page, pending);
    assert.ok(diagnosticReads > 0, 'Scoped Overview diagnostic GET was not reached');
    assert.equal(await cards.count(), 1);
    assert.equal(await cards.locator('.qp-activity-value strong').textContent(), '—');
    assert.equal(await cards.locator('.qp-activity-value').getAttribute('data-rate-state'), 'unavailable');
    assert.ok((await cards.getAttribute('title'))?.includes(number.format(123456789012345)));
    assert.equal(await cards.locator('.qp-activity-meta small').textContent(), lang === 'th' ? 'ไม่ทราบ' : 'Unknown');
    assert.equal(await cards.getAttribute('href'), '#history?range=today');
    assert.equal(await cards.locator('[data-at][data-value]').count(), 0);
    for (const width of [390, 900, 1280]) {
      await page.setViewportSize({ width, height: 992 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `Recent activity overflow ${lang}/${theme}/${width}`);
      const containment = await cards.evaluate(element => {
        const bounds = element.getBoundingClientRect();
        return [...element.querySelectorAll('.qp-activity-value,.qp-activity-meta')].every(child => { const rect = child.getBoundingClientRect(); return rect.right <= bounds.right + 1 && rect.bottom <= bounds.bottom + 1; });
      });
      assert.equal(containment, true);
    }
  } finally { await page.unroute(pattern, handler); }
  const futureFrom = data.now + 60_000, futureTo = futureFrom + 60_000;
  const futureRequests: URL[] = [];
  const collectFutureActivity = (request: Request) => {
    const candidate = new URL(request.url());
    if (candidate.pathname === '/api/usage-events') futureRequests.push(candidate);
  };
  page.on('request', collectFutureActivity);
  await page.goto(`http://127.0.0.1:7804/#overview?range=custom&from=${futureFrom}&to=${futureTo}`, { waitUntil: 'domcontentloaded' });
  await page.getByTestId('production-overview').locator('.qp-pulse-art').waitFor({ timeout: 15000 });
  await settled(page, pending);
  page.off('request', collectFutureActivity);
  assert.equal(futureRequests.length, 0, 'A future-only custom range must skip the empty activity query');
  assert.equal(await page.locator('.qp-activity-item').count(), 0);
  assert.equal(await page.locator('.qp-activity-total').getAttribute('data-rate-state'), 'unavailable');
  assert.equal(await page.locator('p[role="status"][class*="bg-warn/10"]').count(), 0, 'A future-only Overview should load without a stale-snapshot error');
  recentActivityChecks.push({ lang, theme, records: expectedRows.length, keyboardHistory: true, unknownGrain: true, largeTokens: true,
    perHarnessLatestQueries, futureRangeEmpty: futureRequests.length === 0 });
  await page.setViewportSize({ width: 1586, height: 992 });
  await page.goto(home, { waitUntil: 'domcontentloaded' }); await settled(page, pending);
}

async function checkActivityRenderer(page: Page, lang: string, theme: string, pending: Set<Request>, recentAt: number) {
  const chart = page.locator('canvas.qp-activity-sparkline').first();
  const snapshot = () => chart.evaluate(element => {
    const canvas = element as HTMLCanvasElement;
    const data = document.getElementById(canvas.getAttribute('aria-describedby')!)!;
    return { pixels: canvas.toDataURL(), width: canvas.width, height: canvas.height, cssWidth: canvas.getBoundingClientRect().width,
      points: [...data.querySelectorAll('li')].map(point => ({ at: Number(point.getAttribute('data-at')), value: Number(point.getAttribute('data-value')) })) };
  });
  const before = await snapshot();
  assert.ok(before.points.length > 1);
  const cdp = await page.context().newCDPSession(page);
  try {
    const document = await cdp.send('DOM.getDocument');
    const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: document.root.nodeId, selector: 'canvas.qp-activity-sparkline' });
    const tree = await cdp.send('Accessibility.getPartialAXTree', { nodeId });
    const image = tree.nodes.find(node => !node.ignored && node.role?.value === 'image');
    assert.ok(image?.description?.value?.includes(new Date(before.points[0].at).toLocaleString(lang === 'th' ? 'th-TH' : 'en-US')), 'Minute values must be exposed through the image accessibility description');
  } finally { await cdp.detach(); }
  const themeButton = page.locator('.qp-tools button').first();
  await themeButton.click();
  await page.waitForFunction(prior => (document.querySelector('canvas.qp-activity-sparkline') as HTMLCanvasElement).toDataURL() !== prior, before.pixels);
  assert.deepEqual((await snapshot()).points, before.points);
  await themeButton.click();
  await page.waitForFunction(prior => (document.querySelector('canvas.qp-activity-sparkline') as HTMLCanvasElement).toDataURL() === prior, before.pixels);
  await page.setViewportSize({ width: 390, height: 992 });
  // A responsive activity chart paints its latest bitmap when scrolled into view.
  await chart.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => {
    const canvas = document.querySelector('canvas.qp-activity-sparkline') as HTMLCanvasElement;
    return canvas.width === Math.round(canvas.getBoundingClientRect().width * devicePixelRatio);
  });
  const narrow = await snapshot();
  assert.notEqual(narrow.width, before.width); assert.equal(narrow.height, ACTIVITY_SPARKLINE_HEIGHT);
  assert.deepEqual(narrow.points, before.points);
  await page.setViewportSize({ width: 1586, height: 992 });
  const home = 'http://127.0.0.1:7804/?activity-renderer=fixture#overview';
  const from = Math.floor(recentAt / 60_000) * 60_000, to = from + 60_000;
  await page.goto(`${home}?range=custom&from=${from}&to=${to}`, { waitUntil: 'domcontentloaded' }); await settled(page, pending);
  const chartCount = await chart.count();
  assert.ok(chartCount, `Activity renderer chart missing at ${page.url()} (quotaCount=${await page.locator('.qp-quota').count()}, heading=${await page.locator('h1').textContent()})`);
  const one = await snapshot();
  assert.equal(one.points.length, 1);
  const onePeak = await chart.evaluate(element => {
    const canvas = element as HTMLCanvasElement, context = canvas.getContext('2d')!;
    const data = context.getImageData(Math.floor(canvas.width / 2) - 1, 0, 3, 3).data;
    return data.some((value, index) => index % 4 === 3 && value > 64);
  });
  assert.equal(onePeak, true, 'Single positive bucket must paint the center peak');
  const saved = db.prepare('SELECT id,input_tokens,cached_input_tokens,output_tokens,total_tokens FROM usage_event').all() as Array<{ id: number; input_tokens: number; cached_input_tokens: number; output_tokens: number; total_tokens: number }>;
  try {
    db.exec('UPDATE usage_event SET input_tokens=0,cached_input_tokens=0,output_tokens=0,total_tokens=0');
    await page.goto(home, { waitUntil: 'domcontentloaded' }); await settled(page, pending);
    const zero = await snapshot();
    assert.ok(zero.points.length > 1); assert.ok(zero.points.every(point => point.value === 0));
    const ink = await chart.evaluate(element => {
      const canvas = element as HTMLCanvasElement, pixels = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
      return { upper: pixels.slice(0, 4 * canvas.width * 4).some((value, index) => index % 4 === 3 && value > 0),
        baseline: pixels.slice(10 * canvas.width * 4).some((value, index) => index % 4 === 3 && value > 0) };
    });
    assert.equal(ink.upper, false, 'All-zero buckets must not paint a false upper peak');
    assert.equal(ink.baseline, true);
  } finally {
    db.transaction(() => { const restore = db.prepare('UPDATE usage_event SET input_tokens=?,cached_input_tokens=?,output_tokens=?,total_tokens=? WHERE id=?'); for (const row of saved) restore.run(row.input_tokens,row.cached_input_tokens,row.output_tokens,row.total_tokens,row.id); })();
    await page.goto(home, { waitUntil: 'domcontentloaded' }); await settled(page, pending);
  }
  activityRendererChecks.push({ lang, theme, accessibleValues: true, themeRedraw: true, resized: true, singlePoint: true, zeroBaseline: true });
}

async function checkQuotaGroups(page: Page, lang: string, theme: string, pending: Set<Request>) {
  const original = (await daemon.inject({ method: 'GET', url: '/api/overview', headers: { 'x-quotapulse-token': 'stable-capture-test' } })).json<Overview>();
  const names = db.prepare('SELECT id,account_display_name FROM source WHERE id IN (1,2) ORDER BY id').all() as Array<{ id: number; account_display_name: string }>;
  const before = (db.prepare('SELECT COUNT(*) AS count FROM limit_sample').get() as { count: number }).count;
  const insert = db.prepare('INSERT INTO limit_sample(source_id,window_kind,used_percent,resets_at,observed_at,last_seen_at,source_fetched_at,origin) VALUES (?,?,?,?,?,?,?,?)');
  try {
    for (const source of [1, 2]) for (const [index, window] of ['weekly', 'monthly', 'weekly_opus'].entries()) {
      const at = fixedNow - 60_000;
      insert.run(source, window, 20 + source * 7 + index * 9, fixedNow + (window === 'monthly' ? 31 : 7) * 86_400_000, at - 120_000, at, at, 'quota-group-fixture');
    }
    const old = fixedNow - 3 * 3_600_000;
    insert.run(1, 'weekly', 99, fixedNow + 7 * 86_400_000, old, old, old, 'quota-group-superseded');
    await page.goto('http://127.0.0.1:7804/?quota-groups=multiple#overview', { waitUntil: 'domcontentloaded' });
    await page.locator('.qp-quota-group').first().waitFor(); await settled(page, pending);
    assert.equal(await page.locator('.qp-quota-group').count(), 2); assert.equal(await page.locator('.qp-quota').count(), 8);
    const data = (await daemon.inject({ method: 'GET', url: '/api/overview', headers: { 'x-quotapulse-token': 'stable-capture-test' } })).json<Overview>();
    for (let index = 0; index < 2; index++) {
      const group = page.locator('.qp-quota-group').nth(index), key = await group.getAttribute('data-owner-key');
      assert.equal(await group.locator('.qp-quota').count(), 4);
      const expectedState = data.subscriptions.find(subscription => subscription.subscription_key === key)?.state
        ?? data.sourceStatus.find(source => source.account_key === null && `source:${source.source_id}` === key)?.account_state
        ?? 'unknown';
      const status = group.locator('.qp-quota-group-status');
      assert.equal(await group.getAttribute('data-state'), expectedState);
      assert.equal(await status.getAttribute('data-state'), expectedState);
      assert.ok((await status.innerText()).trim().length > 0, 'Quota owner must show a localized API-backed status');
      assert.equal(await group.locator('.qp-quota-group-heading>.qp-chip').count(), 0, 'Quota owner header must not show a window count');
      const owner = data.limits.find(limit => (limit.subscription_key ?? limit.account_key) === key)!;
      const ownerName = owner.subscription_display_name ?? owner.account_display_name ?? owner.display_name;
      const visibleOwnerName = ownerName.replace(/\s+(Subscription)$/i, ' ($1)');
      assert.equal(await group.locator('h3').innerText(), visibleOwnerName);
      assert.equal(await group.locator('h3').getAttribute('aria-label'), ownerName, 'Quota owner heading keeps the full API label for assistive technology');
      const expectedWindows = [...new Set(data.limits.filter(limit => (limit.subscription_key ?? limit.account_key) === key).map(limit => limit.window_kind))];
      assert.equal(expectedWindows.length, 4);
      for (const window of expectedWindows) {
        const row = group.locator(`.qp-quota[data-window="${window}"]`);
        const actual = data.limits.filter(limit => (limit.subscription_key ?? limit.account_key) === key && limit.window_kind === window).sort((a, b) => b.last_seen_at - a.last_seen_at)[0];
        if (actual.origin === 'quota-group-fixture') assert.notEqual(actual.last_seen_at, actual.observed_at);
        assert.equal(await row.locator('.qp-quota-number strong').textContent(), `${actual.used_percent}%`);
        assert.equal(await row.locator('.qp-bar>span').evaluate(element => (element as HTMLElement).style.width), `${Math.min(100, actual.used_percent!)}%`);
        assert.ok((await row.getAttribute('aria-label'))!.includes(lang === 'th' ? 'โควตาที่ใช้ไป' : 'Quota used'));
        const dictionary = lang === 'th' ? th : en;
        const confirmation = row.locator('.qp-quota-number time');
        assert.equal(await confirmation.getAttribute('datetime'), new Date(actual.last_seen_at).toISOString());
        assert.equal(await confirmation.textContent(), dictionary['redesign.quotaConfirmationAge'].replace('{age}', age((data.now - actual.last_seen_at) / 1000)));
        const locale = lang === 'th' ? 'th-TH' : 'en-US';
        const confirmed = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' }).format(actual.last_seen_at);
        const description = `${dictionary['redesign.providerLatestConfirmed']} · ${confirmed}`;
        assert.equal(await row.getAttribute('title'), description);
        assert.equal(await row.getAttribute('aria-description'), description);
      }
    }
    const rail = page.locator('.qp-quota-groups'); await rail.focus(); await page.keyboard.press('End'); await page.waitForTimeout(150);
    assert.ok(await rail.evaluate(element => element.scrollTop > 0), 'All grouped windows must remain keyboard-scrollable');
    const last = page.locator('.qp-quota').last(), key = (await last.locator('..').getAttribute('data-owner-key'))!, window = (await last.getAttribute('data-window'))!;
    const reading = data.limits.filter(limit => (limit.subscription_key ?? limit.account_key) === key && limit.window_kind === window).sort((a, b) => b.last_seen_at - a.last_seen_at)[0]!;
    const responsePromise = page.waitForResponse(response => { const url = new URL(response.url()); return url.pathname === '/api/quota-history' && url.searchParams.get('subscription_key') === key && url.searchParams.get('window_kind') === window && response.status() === 200; });
    await last.focus(); await page.keyboard.press('Enter');
    const response = await responsePromise, history = await response.json() as QuotaHistoryResponse;
    assert.equal(history.subscriptionKey, key); assert.equal(history.windowKind, window); assert.equal(history.reader?.origin, reading.origin);
    assert.equal(history.reader?.sourceId, reading.source_id);
    await page.waitForFunction(value => document.querySelector('.qp-pulse-label strong')?.textContent === `${value}%`, reading.used_percent);
    const outer = page.getByTestId('quota-history'); await outer.locator('summary').first().focus(); await page.keyboard.press('Enter');
    await outer.locator('.qp-quota-point').first().waitFor();
    assert.equal(await outer.locator('.qp-quota-point').first().getAttribute('data-value'), String(reading.used_percent));
    await outer.locator('summary').first().focus(); await page.keyboard.press('Enter');
    db.prepare("UPDATE source SET account_display_name='Shared fixture label' WHERE id IN (1,2)").run();
    await page.goto('http://127.0.0.1:7804/?quota-groups=same-name#overview', { waitUntil: 'domcontentloaded' });
    await page.locator('.qp-quota-group').first().waitFor(); await settled(page, pending);
    assert.equal(await page.locator('.qp-quota-group').count(), 2); assert.equal(await page.locator('.qp-quota').count(), 8);
    const keys = await page.locator('.qp-quota-group').evaluateAll(elements => elements.map(element => element.getAttribute('data-owner-key')));
    assert.equal(new Set(keys).size, 2);
    assert.deepEqual(await page.locator('.qp-quota-group h3').allInnerTexts(), ['Shared fixture label', 'Shared fixture label']);
    for (const width of [390, 900, 1280]) {
      await page.setViewportSize({ width, height: 992 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `Grouped quota overflow: ${lang}/${theme}/${width}`);
    }
    await page.setViewportSize({ width: 1586, height: 992 });
    quotaGroupChecks.push({ lang, theme, owners: 2, windows: 8, sameNameSeparate: true, keyboardScrolled: true, historyIdentity: true, readerConfirmation: true });
  } finally {
    db.prepare('DELETE FROM limit_sample WHERE origin IN (?,?)').run('quota-group-fixture', 'quota-group-superseded');
    for (const source of names) db.prepare('UPDATE source SET account_display_name=? WHERE id=?').run(source.account_display_name, source.id);
    assert.equal((db.prepare('SELECT COUNT(*) AS count FROM limit_sample').get() as { count: number }).count, before);
  }
  await page.goto('http://127.0.0.1:7804/?quota-groups=restored#overview', { waitUntil: 'domcontentloaded' });
  await page.locator('.qp-quota').first().waitFor(); await settled(page, pending);
  assert.equal(await page.locator('.qp-quota').count(), original.limits.length);
}

async function checkOverviewInsights(page: Page, lang: string, theme: string, pending: Set<Request>) {
  const home = 'http://127.0.0.1:7804/?overview-insights=default#overview';
  const responsePromise = page.waitForResponse(response => new URL(response.url()).pathname === '/api/runtime-map' && response.status() === 200);
  await page.goto(home, { waitUntil: 'domcontentloaded' });
  const response = await responsePromise, url = new URL(response.url());
  const graph = (await daemon.inject({ method: 'GET', url: url.pathname + url.search, headers: { 'x-quotapulse-token': 'stable-capture-test' } })).json<RuntimeGraph>();
  await page.locator('.qp-insight-card').first().waitFor(); await settled(page, pending);
  const panel = page.getByTestId('usage-insights'), number = new Intl.NumberFormat(lang === 'th' ? 'th-TH' : 'en-US', { maximumFractionDigits: 0 });
  const money = new Intl.NumberFormat(lang === 'th' ? 'th-TH' : 'en-US', { style: 'currency', currency: 'USD' });
  const locale = lang === 'th' ? 'th-TH' : 'en-US';
  const range = await page.locator('.qp-overview-period select').inputValue();
  const metricUsage = (await daemon.inject({ method: 'GET', url: `/api/usage?${new URLSearchParams({ range, bucket: 'auto' })}`, headers: { 'x-quotapulse-token': 'stable-capture-test' } })).json<UsageResponse>();
  const span = metricUsage.range.to - metricUsage.range.from;
  const previousFrom = metricUsage.range.from - span;
  const comparisonResponse = previousFrom >= 0
    ? await daemon.inject({ method: 'GET', url: `/api/compare?from=${metricUsage.range.from}&to=${metricUsage.range.to}&previous_from=${previousFrom}&previous_to=${metricUsage.range.from}&group_by=none`, headers: { 'x-quotapulse-token': 'stable-capture-test' } })
    : null;
  assert.equal(comparisonResponse?.statusCode, 200, 'Previous-period comparison must be available for the fixture range');
  const comparison = comparisonResponse?.statusCode === 200 ? comparisonResponse.json<CompareResult>() : null;
  assert.equal(await panel.locator('.qp-insights-subtitle').innerText(), lang === 'th' ? 'สัญญาณการใช้งานและราคา' : 'Usage and pricing signals');
  async function values(expected: RuntimeGraph['totals']) {
    const input = expected.inputTokens + expected.cachedInputTokens + expected.cacheWriteTokens;
    const tokenChange = comparison ? relativeChangePercent(comparison.current.total_tokens, comparison.previous.total_tokens) : null;
    const tokenCard = panel.locator('[data-insight=burn]');
    assert.equal(await tokenCard.getAttribute('data-value'), tokenChange === null ? null : String(tokenChange));
    const signed = tokenChange === null ? '—' : `${new Intl.NumberFormat(locale, { maximumFractionDigits: 0, signDisplay: 'always' }).format(tokenChange)}%`;
    assert.equal(await tokenCard.locator('strong').textContent(), signed);
    const cacheShare = input ? expected.cachedInputTokens / input * 100 : null;
    assert.equal(await panel.locator('[data-insight=cache] strong').textContent(), cacheShare === null ? '—' : `${number.format(cacheShare)}%`);
    assert.equal(await panel.locator('[data-insight=cache]').getAttribute('data-state'), input ? 'measured' : 'unavailable');
    const previousCacheShare = comparison ? cacheSharePercent(comparison.previous) : null;
    const cacheDelta = percentagePointChange(cacheShare, previousCacheShare);
    const cacheDeltaLabel = cacheDelta === null ? null : `${cacheDelta > 0 ? '↑' : cacheDelta < 0 ? '↓' : '→'}${number.format(Math.abs(cacheDelta))} pp`;
    const cacheDeltaLocator = panel.locator('[data-insight=cache] .qp-insight-delta');
    assert.equal(await cacheDeltaLocator.count() ? await cacheDeltaLocator.textContent() : null, cacheDeltaLabel);
    const cacheSupport = await panel.locator('[data-insight=cache] p').textContent();
    if (expected.cacheSavingKnownCalls > 0) {
      assert.ok(cacheSupport?.includes(money.format(expected.cacheSavingKnownUsd)));
      assert.ok(cacheSupport?.includes(number.format(expected.cacheSavingKnownCalls)));
    }
    const priced = expected.nativeCalls + expected.computedCalls + expected.estimatedCalls, calls = priced + expected.unknownCalls;
    const recommendation = panel.locator('[data-insight=recommendation]');
    assert.ok(['fresh-reading','reduce-load','slow-down','use-cache','check-pricing','monitor'].includes((await recommendation.getAttribute('data-state')) ?? ''));
    assert.equal(await recommendation.getAttribute('data-pricing-state'), calls === 0 ? 'unavailable' : priced === calls ? 'complete' : 'partial');
    const recommendationDetail = recommendation.locator('.qp-insight-detail');
    if (await recommendation.getAttribute('data-state') === 'check-pricing') {
      assert.ok((await recommendationDetail.textContent())?.includes(number.format(expected.unknownCostRecords)));
    } else assert.equal(await recommendationDetail.count(), 0, 'Pricing coverage details only belong with a pricing recommendation');
    const paceComparison = panel.locator('[data-insight=pace-comparison]');
    assert.ok(['unknown','above-safe','within-safe'].includes((await paceComparison.getAttribute('data-state')) ?? ''));
    if (await paceComparison.getAttribute('data-state') === 'unknown') assert.equal(await paceComparison.locator('strong').textContent(), '—');
  }
  await values(graph.totals);
  const boxes = await panel.locator('.qp-insight-card').evaluateAll(elements => elements.map(element => { const box = element.getBoundingClientRect(); return { x: box.x, y: box.y, right: box.right, bottom: box.bottom }; }));
  assert.equal(boxes.length, 4); assert.equal(boxes[0].y, boxes[1].y); assert.equal(boxes[2].y, boxes[3].y);
  assert.ok(boxes[1].x > boxes[0].right && boxes[2].y > boxes[0].bottom, 'Insights must form the source two-column/two-row card arrangement');
  const pattern = '**/api/runtime-map?**', states = ['zero-cache-price', 'large-known-price', 'dense-cache-support', 'empty'];
  for (const state of states) {
    const totals = state === 'empty' ? Object.fromEntries(Object.keys(graph.totals).map(key => [key, 0])) as RuntimeGraph['totals'] : { ...graph.totals, cacheSavingKnownCalls: 3, cacheSavingKnownUsd: state === 'zero-cache-price' ? 0 : 1_234_567.89,
      ...(state === 'zero-cache-price' ? { inputTokens: graph.totals.inputTokens + graph.totals.cachedInputTokens + graph.totals.cacheWriteTokens, cachedInputTokens: 0, cacheWriteTokens: 0 } : state === 'dense-cache-support' ? { inputTokens: 271_900_000, cachedInputTokens: 196_800_000, cacheWriteTokens: 0, cacheSavingKnownCalls: 70, cacheSavingKnownUsd: 8.83, nativeCalls: 0, computedCalls: 70, estimatedCalls: 0, unknownCalls: 0, unknownCostRecords: 0 } : { unknownCostRecords: 2 }) };
    const fixture = { ...graph, totals, ...(state === 'empty' ? { nodes: Object.fromEntries(dimensions.map(dimension => [dimension, []])), edges: [] } : {}) };
    await page.route(pattern, route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fixture) }));
    try {
      await page.goto(`http://127.0.0.1:7804/?overview-insights=${state}#overview`, { waitUntil: 'domcontentloaded' });
      await panel.locator('.qp-insight-card').first().waitFor(); await settled(page, pending); await values(totals);
      if (state === 'dense-cache-support' && lang === 'en') {
        const support = panel.locator('[data-insight=cache] p');
        assert.equal(await support.textContent(), '196.8M / 468.7M · $8.83 · 70 cache-priced calls');
        const geometry = await support.evaluate(element => ({ height: element.getBoundingClientRect().height, lineHeight: Number.parseFloat(getComputedStyle(element).lineHeight) }));
        assert.ok(geometry.height <= geometry.lineHeight + 0.5, `Cache support should fit one line at the reference viewport: ${JSON.stringify(geometry)}`);
      }
      const cacheMetric = page.locator('.qp-metric-rail[data-metric=cache]');
      const expectedSavings = totals.cacheSavingKnownCalls > 0 ? totals.cacheSavingKnownUsd : null;
      assert.equal(await cacheMetric.getAttribute('data-value'), expectedSavings === null ? null : String(expectedSavings), 'Cache savings remain unavailable without priced cache components, while a known zero remains measurable');
      const cacheMetricSupport = await cacheMetric.locator('.qp-metric-rail-support').first().getAttribute('title');
      const cacheMetricLines = await cacheMetric.locator('.qp-metric-rail-support').allTextContents();
      const pricingCalls = totals.nativeCalls + totals.computedCalls + totals.estimatedCalls + totals.unknownCalls;
      const inputTotal = totals.inputTokens + totals.cachedInputTokens + totals.cacheWriteTokens;
      const cacheSharePercent = inputTotal > 0 ? totals.cachedInputTokens / inputTotal * 100 : null;
      assert.equal(cacheMetricLines[0], cacheSharePercent === null ? (lang === 'th' ? th['redesign.noInput'] : en['redesign.noInput']) : `${new Intl.NumberFormat(lang === 'th' ? 'th-TH' : 'en-US', { maximumFractionDigits: 0 }).format(cacheSharePercent)}% ${lang === 'th' ? th['redesign.cacheReadsShort'] : en['redesign.cacheReadsShort']}`);
      assert.equal(cacheMetricLines[1], pricingCalls > 0
        ? `${new Intl.NumberFormat(lang === 'th' ? 'th-TH' : 'en-US').format(totals.cacheSavingKnownCalls)} / ${new Intl.NumberFormat(lang === 'th' ? 'th-TH' : 'en-US').format(pricingCalls)} ${lang === 'th' ? th['redesign.cachePriceShort'] : en['redesign.cachePriceShort']}`
        : (lang === 'th' ? th['redesign.noCachePrice'] : en['redesign.noCachePrice']));
      if (pricingCalls > 0) assert.ok(cacheMetricSupport?.includes(`${new Intl.NumberFormat(lang === 'th' ? 'th-TH' : 'en-US').format(totals.cacheSavingKnownCalls)} / ${new Intl.NumberFormat(lang === 'th' ? 'th-TH' : 'en-US').format(pricingCalls)}`));
      else assert.ok(cacheMetricSupport?.includes(lang === 'th' ? th['redesign.noCachePrice'] : en['redesign.noCachePrice']));
      if (state === 'empty') {
        const recommendation = panel.locator('[data-insight=recommendation]');
        assert.equal(await recommendation.getAttribute('data-pricing-state'), 'unavailable');
        assert.notEqual(await recommendation.getAttribute('data-state'), 'check-pricing', 'No calls must not be described as a pricing issue');
      }
      for (const width of [390, 900, 1280]) {
        await page.setViewportSize({ width, height: 992 });
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `Insight card overflow: ${state}/${lang}/${theme}/${width}`);
        assert.equal(await panel.locator('.qp-insight-card').count(), 4);
        const bounds = await panel.boundingBox(); assert.ok(bounds);
        const textBoxes = await panel.locator('h3,strong,p').evaluateAll(elements => elements.map(element => { const box = element.getBoundingClientRect(); return { x: box.x, right: box.right }; }));
        assert.ok(textBoxes.every(box => box.x >= bounds.x && box.right <= bounds.x + bounds.width), 'Insight contents must stay inside their panel');
      }
      await page.setViewportSize({ width: 1586, height: 992 });
    } finally { await page.unroute(pattern); }
  }
  await page.goto(home, { waitUntil: 'domcontentloaded' }); await panel.locator('.qp-insight-card').first().waitFor(); await settled(page, pending);
  const total = graph.totals, input = total.inputTokens + total.cachedInputTokens + total.cacheWriteTokens, priced = total.nativeCalls + total.computedCalls + total.estimatedCalls;
  overviewInsightChecks.push({ lang, theme, cards: 4, cacheShare: input ? total.cachedInputTokens / input * 100 : null, pricedCalls: priced, totalCalls: priced + total.unknownCalls, states });
}

async function checkOverviewPeriod(page: Page, lang: string, theme: string, pending: Set<Request>) {
  const home = 'http://127.0.0.1:7804/?overview-period=presets#overview';
  await page.goto(home, { waitUntil: 'domcontentloaded' });
  await page.locator('.qp-quota').first().waitFor(); await settled(page, pending);
  await page.locator('.qp-quota').first().click();
  const selectedOwner = await page.locator('.qp-quota[aria-pressed=true]').getAttribute('data-owner');
  const starts = { today: Date.parse('2025-05-16T17:00:00Z'), week: Date.parse('2025-05-11T17:00:00Z'), month: Date.parse('2025-04-30T17:00:00Z'), all: 0 };
  const tokensByRange: Record<string, number> = {};
  for (const range of ['week', 'month', 'all', 'today'] as const) {
    const graphResponse = page.waitForResponse(response => new URL(response.url()).pathname === '/api/runtime-map' && response.status() === 200);
    const usageResponse = page.waitForResponse(response => new URL(response.url()).pathname === '/api/usage-events' && response.status() === 200);
    const metricResponse = page.waitForResponse(response => new URL(response.url()).pathname === '/api/usage' && response.status() === 200);
    await page.locator('.qp-overview-period select').selectOption(range);
    const response = await graphResponse;
    const query = new URL(response.url()).searchParams;
    assert.equal(query.get('from'), String(starts[range])); assert.equal(query.get('to'), String(fixedNow + 1));
    const usageQuery = new URL((await usageResponse).url()).searchParams;
    const activityTo = Math.min(Number(query.get('to')), fixedNow + 1);
    const activityFrom = Math.max(Number(query.get('from')), activityTo - 30 * 60_000);
    assert.equal(usageQuery.get('from'), String(activityFrom)); assert.equal(usageQuery.get('to'), String(activityTo));
    assert.equal(usageQuery.get('grain'), null, 'Live Activity keeps the latest observed record grain for each harness');
    const metricQuery = new URL((await metricResponse).url()).searchParams;
    assert.equal(metricQuery.get('range'), range);
    assert.equal(metricQuery.get('from'), query.get('from')); assert.equal(metricQuery.get('to'), query.get('to'));
    assert.equal(metricQuery.get('source_id'), query.get('source_id'));
    await page.locator('.qp-metrics').waitFor(); await settled(page, pending);
    const expected = (await daemon.inject({ method: 'GET', url: `/api/runtime-map?from=${starts[range]}&to=${fixedNow + 1}`, headers: { 'x-quotapulse-token': 'stable-capture-test' } })).json<RuntimeGraph>();
    assert.equal(await page.locator('.qp-metrics .qp-metric-rail strong').first().textContent(), new Intl.NumberFormat(lang === 'th' ? 'th-TH' : 'en-US', {
      notation: 'compact',
      maximumFractionDigits: 1,
    }).format(expected.totals.tokens));
    assert.equal(new URLSearchParams(new URL(page.url()).hash.split('?')[1]).get('range'), range);
    assert.equal(await page.locator('.qp-quota[aria-pressed=true]').getAttribute('data-owner'), selectedOwner);
    assert.equal(await page.locator('.qp-overview-period select').evaluate(element => element === document.activeElement), true);
    const link = await page.locator('.qp-activity-actions>a').getAttribute('href');
    assert.equal(new URLSearchParams(link!.split('?')[1]).get('range'), range);
    tokensByRange[range] = expected.totals.tokens;
  }
  assert.ok(tokensByRange.month > tokensByRange.today, 'Period fixture must contain genuinely different totals');
  const from = starts.today, to = fixedNow + 1;
  await page.goto(`http://127.0.0.1:7804/?overview-period=custom#overview?range=custom&from=${from}&to=${to}&source=1&bucket=hour`, { waitUntil: 'domcontentloaded' });
  await page.locator('.qp-overview-period select').waitFor(); await settled(page, pending);
  assert.equal(await page.locator('.qp-overview-period select').inputValue(), 'custom');
  assert.ok((await page.locator('.qp-overview-period .qp-chip').textContent())!.includes('#1'));
  for (const width of [390, 900, 1280]) {
    await page.setViewportSize({ width, height: 992 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `Custom/source period control overflow: ${lang}/${theme}/${width}`);
  }
  await page.setViewportSize({ width: 1586, height: 992 });
  const scopedResponse = page.waitForResponse(response => new URL(response.url()).pathname === '/api/runtime-map' && response.status() === 200);
  await page.locator('.qp-overview-period select').selectOption('week');
  const query = new URL((await scopedResponse).url()).searchParams;
  assert.equal(query.get('source_id'), '1'); assert.equal(query.get('from'), String(starts.week));
  await page.locator('.qp-overview-period select').waitFor(); await settled(page, pending);
  const params = new URLSearchParams(new URL(page.url()).hash.split('?')[1]);
  assert.equal(params.get('source'), '1'); assert.equal(params.get('bucket'), 'hour');
  assert.equal(params.has('from'), false); assert.equal(params.has('to'), false);
  await page.reload({ waitUntil: 'domcontentloaded' }); await page.locator('.qp-overview-period select').waitFor(); await settled(page, pending);
  assert.equal(await page.locator('.qp-overview-period select').inputValue(), 'week');
  assert.ok((await page.locator('.qp-overview-period .qp-chip').textContent())!.includes('#1'));
  await page.goto(home, { waitUntil: 'domcontentloaded' }); await page.locator('.qp-overview-period select').waitFor(); await settled(page, pending);
  overviewPeriodChecks.push({ lang, theme, tokensByRange, selectedQuotaPreserved: true, customSourcePreserved: true, focusRestored: true });
}

async function checkQuotaAccess(page: Page, destination: 'overview' | 'alerts', lang: string, theme: string, pending: Set<Request>) {
  await page.setViewportSize({ width: 1672, height: 941 });
  await page.goto(`http://127.0.0.1:7804/?quota-access=${destination}#${destination}${destination === 'alerts' ? '?owner=openai%3Asubscription&window=5h' : ''}`, { waitUntil: 'domcontentloaded' });
  if (destination === 'overview') {
    const outer = page.getByTestId('quota-history');
    await outer.waitFor(); await settled(page, pending);
    assert.equal(await outer.locator('.qp-quota-chart').count(), 0, 'Collapsed Overview must not mount the full quota plot');
    await outer.locator('summary').first().focus(); await page.keyboard.press('Enter');
    assert.equal(await outer.getAttribute('open'), '');
  }
  await page.locator('.qp-quota-point').first().waitFor(); await settled(page, pending);
  const result = await daemon.inject({ method: 'GET', url: '/api/quota-history?subscription_key=openai%3Asubscription&window_kind=5h', headers: { 'x-quotapulse-token': 'stable-capture-test' } });
  assert.equal(result.statusCode, 200);
  const history = result.json<QuotaHistoryResponse>();
  const samples = history.segments.flatMap(segment => segment.samples);
  assert.ok(history.segments.length > 3 && history.segments.some(segment => segment.samples.length > 8), 'Complete-history fixture missing');
  assert.ok(samples.some(sample => sample.usedPercent === null) && samples.some(sample => sample.usedPercent === 0) && samples.some(sample => sample.usedPercent === 0.5));
  const chart = page.locator('.qp-quota-chart');
  assert.equal(await chart.locator('svg>g[data-reset]').count(), history.segments.length);
  const disclosure = chart.locator('.qp-quota-samples'); const summary = disclosure.locator('summary');
  assert.equal(await disclosure.locator('table').count(), 0, 'Collapsed quota samples must not mount all rows');
  await summary.focus(); await page.keyboard.press('Enter'); assert.equal(await disclosure.getAttribute('open'), '');
  await disclosure.locator('table').waitFor();
  assert.equal(await disclosure.locator('caption').isVisible(), true);
  assert.equal(await disclosure.locator('th[scope=col]').count(), 3);
  const expected = history.segments.flatMap(segment => segment.samples.map(sample => ({ at: sample.observedAt, value: sample.usedPercent, reset: segment.resetAt })));
  const rows = await disclosure.locator('tbody tr').evaluateAll(elements => elements.map(element => ({ at: Number(element.getAttribute('data-at')), value: element.getAttribute('data-value'), reset: element.getAttribute('data-reset'), cells: Array.from(element.querySelectorAll('td')).map(cell => cell.textContent), iso: Array.from(element.querySelectorAll('time')).map(time => time.getAttribute('datetime')) })));
  assert.equal(rows.length, expected.length);
  const locale = lang === 'th' ? 'th-TH' : 'en-US'; const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 20 });
  const unknown = lang === 'th' ? 'ไม่ทราบ' : 'Unknown';
  rows.forEach((row, index) => {
    const sample = expected[index];
    assert.equal(row.at, sample.at); assert.equal(row.value, String(sample.value ?? 'unknown')); assert.equal(row.reset, String(sample.reset ?? 'unknown'));
    assert.deepEqual(row.cells, [new Date(sample.at).toLocaleString(locale), sample.value === null ? unknown : `${number.format(sample.value)}%`, sample.reset === null ? unknown : new Date(sample.reset).toLocaleString(locale)]);
    assert.deepEqual(row.iso, [new Date(sample.at).toISOString(), ...(sample.reset === null ? [] : [new Date(sample.reset).toISOString()])]);
  });
  const points = await chart.locator('.qp-quota-point').evaluateAll(elements => elements.map(element => ({ at: Number(element.getAttribute('data-at')), value: Number(element.getAttribute('data-value')), x: Number(element.getAttribute('cx')), y: Number(element.getAttribute('cy')) })));
  const known = samples.filter(sample => sample.usedPercent !== null);
  assert.equal(points.length, known.length);
  const viewBox = (await chart.locator('svg').getAttribute('viewBox'))!.split(' ').map(Number);
  const first = Math.min(...samples.map(sample => sample.observedAt)); const last = Math.max(...samples.map(sample => sample.observedAt));
  const showsLegend = destination === 'alerts' && viewBox[2] >= 600;
  const plotLeft = showsLegend ? 44 : 34;
  const plotRight = viewBox[2] - (showsLegend ? 160 : 6);
  const pointX = (at: number) => first === last ? (plotLeft + plotRight) / 2 : plotLeft + (at - first) / (last - first) * (plotRight - plotLeft);
  const thresholdGuides = chart.locator('.qp-quota-threshold[data-threshold]');
  assert.equal(await chart.locator('.qp-quota-legend').count(), showsLegend ? 1 : 0);
  if (destination === 'alerts') {
    assert.deepEqual(await thresholdGuides.evaluateAll(lines => lines.map(line => ({
      value: Number(line.getAttribute('data-threshold')),
      level: line.getAttribute('data-level'),
      right: Number(line.getAttribute('x2')),
      y: Number(line.getAttribute('y1')),
    }))), [50, 80, 95].map((value, index) => ({ value, level: ['info', 'warning', 'critical'][index],
      right: plotRight, y: 6 + (100 - value) / 100 * 98 })));
    assert.match((await chart.locator('svg').getAttribute('aria-label'))!, /50%.*80%.*95%/);
    if (showsLegend) {
      assert.ok(await chart.locator('.qp-quota-legend').evaluate(element =>
        element.getBoundingClientRect().right <= element.closest('svg')!.getBoundingClientRect().right + 1));
    }
  } else assert.equal(await thresholdGuides.count(), 0);
  const guides = await chart.locator('.qp-quota-time-grid').evaluateAll(elements => elements.map(element => ({ at: Number(element.getAttribute('data-at')), x: Number(element.getAttribute('x1')), endX: Number(element.getAttribute('x2')), hidden: element.getAttribute('aria-hidden') })));
  assert.equal(guides.length, first === last ? 1 : 5);
  guides.forEach((guide, index) => {
    const expectedTime = first === last ? first : first + (last - first) * index / 4;
    const expectedX = pointX(expectedTime);
    assert.equal(guide.at, expectedTime); assert.ok(Math.abs(guide.x - expectedX) < .0001); assert.equal(guide.x, guide.endX); assert.equal(guide.hidden, 'true');
  });
  points.forEach((point, index) => {
    const sample = known[index]; assert.equal(point.at, sample.observedAt); assert.equal(point.value, sample.usedPercent);
    assert.ok(Math.abs(point.y - (6 + (100 - sample.usedPercent!) / 100 * 98)) < 0.0001, 'Incorrect percentage ordinate');
    assert.ok(Math.abs(point.x - pointX(sample.observedAt)) < 0.0001, 'Incorrect timestamp abscissa');
  });
  const expectedLines = history.segments.reduce((total, segment) => total + segment.samples.filter((sample, index) => index > 0 && sample.usedPercent !== null && segment.samples[index - 1].usedPercent !== null).length, 0);
  assert.equal(await chart.locator('.qp-quota-series').count(), expectedLines, 'Unknown/reset intervals must break the series');
  const expectedAreas = history.segments.flatMap(segment => {
    const runs: Array<Array<{ observedAt: number; usedPercent: number }>> = [];
    let run: Array<{ observedAt: number; usedPercent: number }> = [];
    const finish = () => { if (run.length > 1) runs.push(run); run = []; };
    for (const sample of segment.samples) {
      if (sample.usedPercent === null) finish();
      else run.push({ observedAt: sample.observedAt, usedPercent: sample.usedPercent });
    }
    finish();
    return runs.map(samples => ({ samples, reset: String(segment.resetAt ?? 'unknown') }));
  });
  const areas = await chart.locator('.qp-quota-area').evaluateAll(elements => elements.map(element => {
    const coordinates = (element.getAttribute('d')!.match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi) ?? []).map(Number);
    return { from: Number(element.getAttribute('data-from')), to: Number(element.getAttribute('data-to')), count: Number(element.getAttribute('data-count')), reset: element.parentElement!.getAttribute('data-reset'), hidden: element.getAttribute('aria-hidden'), points: Array.from({length: coordinates.length / 2}, (_, index) => coordinates.slice(index * 2, index * 2 + 2)) };
  }));
  assert.equal(areas.length, expectedAreas.length, 'Area must not bridge unknown samples, resets or isolated points');
  areas.forEach((area, index) => {
    const expected = expectedAreas[index];
    const firstSample = expected.samples[0], lastSample = expected.samples[expected.samples.length - 1];
    assert.equal(area.from, firstSample.observedAt); assert.equal(area.to, lastSample.observedAt); assert.equal(area.count, expected.samples.length); assert.equal(area.reset, expected.reset); assert.equal(area.hidden, 'true');
    const pointY = (pct: number) => 6 + (100 - Math.min(100, Math.max(0, pct))) / 100 * 98;
    const expectedPoints = [[pointX(firstSample.observedAt),104],...expected.samples.map(sample => [pointX(sample.observedAt),pointY(sample.usedPercent)]),[pointX(lastSample.observedAt),104]];
    assert.equal(area.points.length, expectedPoints.length);
    area.points.forEach((point, pointIndex) => point.forEach((value, axis) => assert.ok(Math.abs(value - expectedPoints[pointIndex][axis]) < .0001, 'Area vertex must align with real samples and the zero baseline')));
  });
  await page.screenshot({ path: resolve(output, `quota-expanded-${destination}-${lang}-${theme}.png`), animations: 'disabled' });
  for (const width of [390, 900, 1280]) {
    await page.setViewportSize({ width, height: 941 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${destination}: quota table overflow at ${width}`);
    if (destination === 'alerts' && width === 390) {
      await chart.locator('.qp-quota-legend').waitFor({ state: 'detached' });
      assert.equal(await thresholdGuides.count(), 3);
    }
  }
  await summary.focus(); await page.keyboard.press('Enter'); assert.equal(await disclosure.getAttribute('open'), null);
  await disclosure.locator('table').waitFor({ state: 'detached' });
  if (destination === 'overview') { const outer = page.getByTestId('quota-history'); await outer.locator('summary').first().focus(); await page.keyboard.press('Enter'); assert.equal(await outer.getAttribute('open'), null); await outer.locator('.qp-quota-chart').waitFor({ state: 'detached' }); }
  quotaChecks.push({ page: destination, lang, theme, segments: history.segments.length, samples: samples.length, unknown: samples.filter(sample => sample.usedPercent === null).length });
  if (destination === 'overview') {
    const pattern = '**/api/quota-history?**';
    for (const state of ['unknown', 'empty', 'single', 'recovered']) {
      if (state !== 'recovered') await page.route(pattern, route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ...history, segments: state === 'empty' ? [{ resetAt: history.reader!.resetAt, samples: [] }] : state === 'single' ? [{ resetAt: history.reader!.resetAt, samples: [known[0]] }] : history.segments.map(segment => ({ ...segment, samples: segment.samples.map(sample => ({ ...sample, usedPercent: null })) })) }) }));
      try {
        await page.goto(`http://127.0.0.1:7804/?quota-state=${state}#overview`, { waitUntil: 'domcontentloaded' });
        const outer = page.getByTestId('quota-history');
        try { await outer.waitFor(); } catch (error) {
          console.log('Quota history wait diagnostics', { state, lang, theme, url: page.url(), text: (await page.locator('body').innerText()).slice(0, 2200), pending: [...pending].map(request => new URL(request.url()).pathname), errors });
          throw error;
        }
        await settled(page, pending);
        await outer.locator('summary').first().focus(); await page.keyboard.press('Enter');
        if (state === 'empty') {
          await outer.getByRole('status').waitFor();
          assert.equal(await outer.locator('svg.qp-alert-segments').count(), 0, 'Empty history must not create an invalid time axis');
        } else {
          await outer.locator('.qp-quota-samples').waitFor();
          assert.equal(await outer.locator('.qp-quota-point').count(), state === 'unknown' ? 0 : state === 'single' ? 1 : known.length);
          if (state === 'single') {
            assert.equal(await outer.locator('.qp-quota-area').count(), 0);
            const guide = outer.locator('.qp-quota-time-grid'); assert.equal(await guide.count(), 1);
            const dimensions = await outer.locator('svg.qp-alert-segments').getAttribute('viewBox');
            const chartWidth = Number(dimensions!.split(' ')[2]);
            assert.ok(Math.abs(Number(await guide.getAttribute('x1')) - (34 + chartWidth - 6) / 2) < .0001);
          }
          if (state === 'unknown') {
            assert.equal(await outer.locator('.qp-quota-series').count(), 0);
            assert.equal(await outer.locator('.qp-quota-area').count(), 0, 'Unknown readings must not create a filled area');
            await outer.locator('.qp-quota-samples summary').focus(); await page.keyboard.press('Enter');
            await outer.locator('table').waitFor();
            assert.equal(await outer.locator('tr[data-value=unknown]').count(), samples.length);
          }
        }
      } finally { if (state !== 'recovered') await page.unroute(pattern); }
    }
  }
}

try {
  await daemon.listen({ host: '127.0.0.1', port: 7804 });
  assert.equal((await daemon.inject({ method: 'GET', url: '/api/overview', headers: { 'x-quotapulse-token': 'stable-capture-test' } })).json().now, fixedNow);
  const fixtureState = () => JSON.stringify(['source', 'session', 'usage_event', 'limit_sample'].map(table => db.prepare(`SELECT * FROM ${table} ORDER BY id`).all()));
  const originalFixture = fixtureState();
  for (const pass of [0, 1]) {
    for (const lang of captureLanguages) for (const theme of captureThemes) {
      // Each language/theme set starts a new renderer process in both passes.
      browser = await chromium.launch({ channel: 'chrome', headless: true, args: rendererArgs });
      const page = await browser.newPage({ viewport: { width: 1672, height: 941 }, reducedMotion: 'reduce', deviceScaleFactor: 1, timezoneId: 'Asia/Bangkok' });
      const pending = new Set<Request>();
      const isData = (url: string) => new URL(url).pathname.startsWith('/api/') && !url.includes('/api/events/stream');
      try {
        page.on('pageerror', error => errors.push(error.message));
        page.on('request', request => {
          if (isData(request.url())) {
            pending.add(request);
            requestOrigins.set(request, { route: new URL(page.url()).hash.split('?')[0], started: performance.now() });
          }
        });
        page.on('requestfinished', request => pending.delete(request));
        page.on('requestfailed', request => pending.delete(request));
        await page.route('**/*', route => {
          const request = route.request(); const url = new URL(request.url());
          if (url.origin !== 'http://127.0.0.1:7804' || (url.pathname.startsWith('/api/') && request.method() !== 'GET')) { forbidden.push(`${request.method()} ${url.origin}${url.pathname}`); return route.abort(); }
          return route.continue();
        });
        await page.addInitScript(({ lang, theme }) => {
          (window as unknown as { __QUOTAPULSE_TOKEN__: string }).__QUOTAPULSE_TOKEN__ = 'stable-capture-test';
          localStorage.setItem('quotapulse-prefs', JSON.stringify({ lang, currency: 'USD', rate: 1, hiddenSubscriptions: [] }));
          localStorage.setItem('quotapulse-theme', theme);
        }, { lang, theme });
        await installBrowserFixedDate(page, fixedNow);
        for (const [destination, ready] of pages) {
          await page.setViewportSize(destination === 'overview' ? { width: 1586, height: 992 } : { width: 1672, height: 941 });
          // A distinct document URL avoids carrying hash-navigation paint caches
          // and asynchronous state from the preceding route into this capture.
          await page.goto(`http://127.0.0.1:7804/?capture=${destination}#${destination}${destination === 'cost' ? '?range=month' : ''}`, { waitUntil: 'domcontentloaded' });
          try {
            await page.getByTestId(`production-${destination}`).locator(ready).first().waitFor();
          } catch (error) {
            const diagnostic = { destination, ready, pass, lang, theme, url: page.url(), errors, forbidden,
              pending: [...pending].map(request => new URL(request.url()).pathname + new URL(request.url()).search),
              body: (await page.locator('body').innerText()).slice(0, 12000) };
            writeFileSync(resolve(output, `ready-failure-${destination}-${lang}-${theme}-${pass}.json`), JSON.stringify(diagnostic, null, 2));
            await page.screenshot({ path: resolve(output, `ready-failure-${destination}-${lang}-${theme}-${pass}.png`), animations: 'disabled' });
            throw error;
          }
          await page.locator('.qp-daemon-badge[data-state=live]').waitFor();
          await page.waitForFunction(() => /^\d[\d,]*$/.test(document.querySelector('[data-stat=models]')?.textContent ?? ''));
          await settled(page, pending);
          if (destination === 'overview') {
            const monthlyQuota = page.locator('.qp-quota[data-owner="OpenAI Subscription"][data-window="monthly"]');
            assert.equal(await monthlyQuota.count(), 1, 'Reference capture must offer the monthly OpenAI quota');
            await monthlyQuota.click(); await settled(page, pending);
            assert.equal(await monthlyQuota.getAttribute('aria-pressed'), 'true');
            await page.locator('.qp-overview-period select').selectOption('month'); await settled(page, pending);
            assert.equal(await page.locator('.qp-overview-period select').inputValue(), 'month');
          }
          // Native select text can retain a renderer font cache. Warm and inspect
          // fonts in the same order in both independent capture passes.
          await checkFontAccess(page, destination, lang, theme);
          assert.equal(await page.evaluate(() => Date.now()), fixedNow);
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
          const contrastEvidence = await semanticContrast(page);
          if (pass === 0 && ['live', 'projects', 'models', 'cost', 'alerts'].includes(destination)) {
            const heading = page.locator('.qp-page-heading'), mark = heading.locator('.qp-page-heading-icon');
            const size = destination === 'cost' ? 32 : destination === 'live' || destination === 'models' ? 30 : 46;
            const rect = (await mark.boundingBox())!;
            assert.equal(rect.width, size); assert.equal(rect.height, size);
            assert.equal(await heading.locator('h1').count(), 1);
            assert.equal(await mark.getAttribute('aria-hidden'), 'true');
            assert.equal(await mark.locator('[tabindex="0"],a,button').count(), 0);
            pageHeadingChecks.push({ page: destination, lang, theme, tileSize: size, headings: 1, decorative: true });
          }
          if (destination === 'cost') {
            const unitAmount = page.locator('.qp-cost-summary article:last-child strong');
            const amountLayout = await unitAmount.evaluate(node => ({ height: node.getBoundingClientRect().height, lineHeight: parseFloat(getComputedStyle(node).lineHeight) }));
            assert.ok(amountLayout.height <= amountLayout.lineHeight + 1, `${lang}/${theme}: Cost unit amount splits across lines: ${JSON.stringify(amountLayout)}`);
            {
              const originalText = await unitAmount.innerText();
              // Localized currency amounts must fit at native breakpoints,
              // without dropping precision, clipping or widening the summary card.
              for (const width of [1500, 1536, 1586, 1920]) {
                await page.setViewportSize({ width, height: 941 });
                const fit = await unitAmount.evaluate(node => {
                  const rect = node.getBoundingClientRect();
                  return { height: rect.height, lineHeight: parseFloat(getComputedStyle(node).lineHeight),
                    width: rect.width, scrollWidth: node.scrollWidth, clientWidth: node.clientWidth };
                });
                assert.equal(await unitAmount.innerText(), originalText, 'Responsive unit amount must retain full precision');
                assert.ok(fit.height <= fit.lineHeight + 1, `${lang}/${theme}/${width}: Cost unit amount wraps: ${JSON.stringify(fit)}`);
                assert.ok(fit.scrollWidth <= fit.clientWidth + 1, `${lang}/${theme}/${width}: Cost unit amount is clipped`);
                assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
              }
              await page.setViewportSize({ width: 1672, height: 941 });
            }
            const regions = await page.evaluate(() => Object.fromEntries(['.qp-cost-overview', '.qp-cost-summary article:first-child', '.qp-cost-providers', '.qp-cost-donut', '.qp-cost-providers ol', '.qp-cost-providers li:first-child', '.qp-cost-trend', '.qp-cost-models', '.qp-cost-lower'].map(selector => {
              const box = document.querySelector(selector)!.getBoundingClientRect();
              return [selector, { x: box.x, y: box.y, width: box.width, height: box.height, bottom: box.bottom }];
            })));
            // Direct region estimates from refs/cost.png, not whole-image SSIM.
            const targets: Record<string, Partial<{ x: number; y: number; width: number; height: number }>> = {
              '.qp-cost-overview': { x: 238, y: 72, width: 960, height: 258 },
              '.qp-cost-summary article:first-child': { x: 250, y: 131, height: 187 },
              '.qp-cost-providers': { x: 1206, y: 72, width: 454, height: 258 },
              '.qp-cost-donut': { width: 184, height: 184 },
              '.qp-cost-trend': { y: 341, height: 302 },
              '.qp-cost-models': { x: 1035, y: 341, height: 302 },
            };
            const headingGeometry = await page.locator('.qp-cost-top,.qp-cost-header,.qp-cost-heading,.qp-cost-heading .qp-page-heading-copy,.qp-cost-heading h1,.qp-cost-heading p,.qp-cost-toolbar').evaluateAll(nodes => nodes.map(node => {
              const box = node.getBoundingClientRect(), style = getComputedStyle(node);
              return { className: node.className, text: node.matches('h1,p') ? node.textContent : undefined, x: box.x, y: box.y, width: box.width, height: box.height, display: style.display, flexBasis: style.flexBasis, flexWrap: style.flexWrap, alignItems: style.alignItems, fontSize: style.fontSize };
            }));
            for (const [selector, expected] of Object.entries(targets)) for (const [dimension, value] of Object.entries(expected)) {
              assert.ok(Math.abs(regions[selector][dimension as keyof typeof regions[string]] - value) <= 3, `${lang}/${theme}: Cost reference region ${selector}.${dimension} target ${value}: ${JSON.stringify({ regions, headingGeometry })}`);
            }
            assert.ok(regions['.qp-cost-lower'].bottom < 941, 'Cost lower panels leave the concept viewport');
            costReferenceRegions.push({ lang, theme, pass: pass + 1, regions });
          }
          if (pass === 0 && (destination === 'live' || destination === 'models')) {
            const header = await page.locator(destination === 'live' ? '.qp-live-top' : '.qp-model-header').boundingBox();
            const summary = await page.locator(destination === 'live' ? '.qp-live-metrics' : '.qp-model-summary').boundingBox();
            const rail = await page.locator(destination === 'live' ? '.qp-live-rail' : '.qp-model-detail').boundingBox();
            assert.ok(header && summary && rail);
            if (destination === 'live') {
              const innerHeader = await page.locator('.qp-live-header').boundingBox();
              assert.ok(innerHeader && innerHeader.y >= header.y && innerHeader.y + innerHeader.height <= header.y + header.height);
              assert.ok(summary.y >= header.y && summary.y + summary.height <= header.y + header.height, 'Live metrics must stay inside the heading enclosure');
            }
            assert.ok(Math.abs(header.y - rail.y) <= 1, `${destination}: reference rail must start beside the header`);
            assert.ok(rail.x > summary.x + summary.width, `${destination}: summary must stay in the main column`);
            referenceColumnChecks.push({ page: destination, lang, theme, headerTop: header.y, railTop: rail.y, summaryRight: summary.x + summary.width, railLeft: rail.x });
          }
          if (destination === 'overview') {
            const activityHeading = await page.locator('.qp-activity h2 .qp-activity-heading-title').innerText();
            const labels = await Promise.all([
              page.locator('.qp-quotas-heading h2').innerText(),
              page.locator('.qp-top-models h3').innerText(),
              page.locator('.qp-runway-heading h2').innerText(),
              page.locator('.qp-insights-heading h2').innerText(),
            ]);
            labels.push(activityHeading);
            const expectedLabels = lang === 'th'
              ? ['การสมัครและโควตา', 'โมเดลยอดนิยม (ตามจำนวนโทเค็น)', 'ระยะโควตา', 'ข้อมูลเชิงลึก Pulse', 'กิจกรรมสด']
              : ['Subscriptions & Quotas', 'Top Models (by tokens)', 'Quota Runway', 'Pulse Insights', 'Live Activity'];
            assert.deepEqual(labels, expectedLabels, 'Overview section labels must follow the original concept reference');
            const modelRailLabel = await page.locator('.qp-top-models').getAttribute('aria-label');
            assert.equal(modelRailLabel, expectedLabels[1]);
            overviewReferenceLabelChecks.push({ lang, theme, labels, modelRailLabel });
            const conceptData = await page.evaluate(() => ({
              modelRows: Array.from(document.querySelectorAll<HTMLElement>('.qp-model-row')).map(row => ({
                name: row.querySelector('.qp-model-identity>span:last-child')?.textContent?.trim() ?? '',
                share: Number(row.querySelector('strong')?.textContent?.replace('%', '') ?? NaN),
              })),
              quotaGroups: Array.from(document.querySelectorAll<HTMLElement>('.qp-quota-group')).map(group => ({
                owner: group.querySelector('h3')?.textContent?.trim() ?? '',
                accessibleOwner: group.querySelector('h3')?.getAttribute('aria-label') ?? '',
                windows: Array.from(group.querySelectorAll<HTMLElement>('.qp-quota')).map(row => row.dataset.window ?? '').sort(),
                labels: Array.from(group.querySelectorAll<HTMLElement>('.qp-quota-heading>span:first-child')).map(label => label.textContent?.trim() ?? ''),
              })),
              quotaGroupStates: Array.from(document.querySelectorAll<HTMLElement>('.qp-quota-group')).map(group => ({
                ownerKey: group.dataset.ownerKey ?? '', state: group.dataset.state ?? '',
                label: group.querySelector('.qp-quota-group-status')?.textContent?.trim() ?? '',
                statusState: group.querySelector<HTMLElement>('.qp-quota-group-status')?.dataset.state ?? '',
              })),
              quotaGroupRects: Array.from(document.querySelectorAll<HTMLElement>('.qp-quota-group')).map(group => {
                const rect = group.getBoundingClientRect(); return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
              }),
              quotaBoxMetrics: ['.qp-quotas', '.qp-quotas-heading', '.qp-quota-groups', '.qp-quota-group'].map(selector => {
                const element = document.querySelector<HTMLElement>(selector); if (!element) return { selector, missing: true };
                const rect = element.getBoundingClientRect(), style = getComputedStyle(element);
                return { selector, x: rect.x, y: rect.y, width: rect.width, height: rect.height, clientWidth: element.clientWidth, scrollWidth: element.scrollWidth, columnWidth: style.gridTemplateColumns, overflowX: style.overflowX, scrollbarGutter: style.scrollbarGutter, padding: style.padding };
              }),              quotaManageHref: document.querySelector<HTMLAnchorElement>('.qp-quota-manage')?.getAttribute('href') ?? null,
              quotaManageLabel: document.querySelector('.qp-quota-manage')?.textContent?.trim() ?? '',
              quotaWindowCountBadges: document.querySelectorAll('.qp-quota-group-heading>.qp-chip').length,
              runwaySubtitle: document.querySelector('.qp-runway-subtitle')?.textContent?.trim() ?? '',
              runwayOwner: document.querySelector('.qp-runway-owner')?.textContent?.trim() ?? '',
              insightsSubtitle: document.querySelector('.qp-insights-subtitle')?.textContent?.trim() ?? '',
              quotaContentHeight: document.querySelector<HTMLElement>('.qp-quota-groups')?.scrollHeight ?? 0,
              quotaViewportHeight: document.querySelector<HTMLElement>('.qp-quota-groups')?.clientHeight ?? 0,
              selectedWindow: document.querySelector<HTMLElement>('.qp-quota[aria-pressed="true"]')?.dataset.window ?? null,
              pulsePercent: Number(document.querySelector('.qp-pulse-label>strong')?.textContent?.replace('%', '') ?? NaN),
              pulseLabel: document.querySelector('.qp-pulse-state')?.textContent?.trim() ?? null,
              pulseDetail: document.querySelector('.qp-pulse-label>span:last-child')?.textContent?.trim() ?? null,
              cacheShare: Number(document.querySelector('[data-insight="cache"] header strong')?.textContent?.replace('%', '') ?? NaN),
              metricRail: Array.from(document.querySelectorAll<HTMLElement>('.qp-metric-rail')).map(item => ({
                metric: item.dataset.metric ?? '', value: item.dataset.value === undefined ? null : Number(item.dataset.value),
                label: item.querySelector('.qp-metric-rail-label')?.textContent?.trim() ?? '',
                meter: item.querySelector('.qp-metric-meter')?.getAttribute('data-value') ?? null,
                support: item.querySelector('.qp-metric-rail-support')?.getAttribute('title') ?? '',
                supportLines: Array.from(item.querySelectorAll('.qp-metric-rail-support'), line => line.textContent?.trim() ?? ''),
                traces: Array.from(item.querySelectorAll<SVGElement>('.qp-metric-trace'), trace => trace.dataset.values ?? ''),
              })),
              periodRange: (document.querySelector('.qp-overview-period select') as HTMLSelectElement | null)?.value ?? '',
            }));
            const modelNames = ['DeepSeek V4.1', 'GPT-5.x', 'Claude 3.7', 'Claude 3.5', 'Others'];
            const modelShares = [38, 24, 18, 11, 9];
            assert.deepEqual(conceptData.modelRows.map(row => row.name), modelNames);
            assert.deepEqual(conceptData.modelRows.map(row => row.share), modelShares);
            const overviewAccounts = (await daemon.inject({ method: 'GET', url: '/api/overview', headers: { 'x-quotapulse-token': 'stable-capture-test' } })).json<Overview>();
            const accountStates = new Map(overviewAccounts.subscriptions.map(subscription => [subscription.subscription_key, subscription.state] as const));
            for (const source of overviewAccounts.sourceStatus) if (source.account_key === null) accountStates.set(`source:${source.source_id}`, source.account_state);
            for (const group of conceptData.quotaGroupStates) {
              assert.equal(group.state, accountStates.get(group.ownerKey) ?? 'unknown', `Quota group state must match API owner state for ${group.ownerKey}`);
              assert.equal(group.statusState, group.state);
              assert.ok(group.label.length > 0, 'Quota owner state badge must be localized and visible');
            }
            assert.equal(conceptData.quotaManageHref, '#providers');
            assert.equal(conceptData.quotaManageLabel, lang === 'th' ? 'จัดการ' : 'Manage');
            assert.equal(conceptData.quotaWindowCountBadges, 0, 'Reference status pills must show account state, not a window count');
            const quotaReferenceRects = [{ x: 1229, y: 110, width: 324, height: 201 }, { x: 1229, y: 322, width: 324, height: 140 }];
            for (const [index, rect] of conceptData.quotaGroupRects.entries()) {
              const reference = quotaReferenceRects[index]; assert.ok(reference, 'Overview has only the two reference subscription cards');
              assert.ok(Math.abs(rect.x - reference.x) <= 10 && Math.abs(rect.y - reference.y) <= 12 && Math.abs(rect.width - reference.width) <= 12 && Math.abs(rect.height - reference.height) <= 20, `Quota card ${index + 1} differs from source bounds: ${JSON.stringify({ rect, boxes: conceptData.quotaBoxMetrics, allRects: conceptData.quotaGroupRects })}`);
            }
            const [openAiQuota, openCodeQuota] = conceptData.quotaGroups;
            assert.deepEqual(openAiQuota, { owner: 'OpenAI (Subscription)', accessibleOwner: 'OpenAI Subscription', windows: ['5h', 'monthly', 'weekly'], labels: lang === 'th' ? ['โควตา 5 ชม.', 'โควตารายสัปดาห์', 'โควตารายเดือน'] : ['5h quota', 'Weekly quota', 'Monthly quota'] });
            assert.deepEqual(openCodeQuota, { owner: 'OpenCode Go (Subscription)', accessibleOwner: 'OpenCode Go Subscription', windows: ['daily', 'monthly'], labels: lang === 'th' ? ['โควตารายเดือน', 'โควตารายวัน'] : ['Monthly quota', 'Daily quota'] });
            assert.ok(conceptData.quotaContentHeight <= conceptData.quotaViewportHeight, `Reference quota rows are clipped: content ${conceptData.quotaContentHeight}px in ${conceptData.quotaViewportHeight}px`);
            assert.equal(conceptData.selectedWindow, 'monthly');
            assert.equal(conceptData.pulsePercent, 72);
            assert.equal(conceptData.pulseLabel, lang === 'th' ? 'ใช้โควตารายเดือน' : 'Monthly used');
            assert.equal(conceptData.runwaySubtitle, lang === 'th' ? 'แนวโน้มปัจจุบันและการคาดการณ์' : 'Current trajectory and projection');
            assert.ok(conceptData.runwayOwner.length > 0, 'Quota Runway must identify the selected quota owner/window');
            assert.equal(conceptData.insightsSubtitle, lang === 'th' ? 'สัญญาณการใช้งานและราคา' : 'Usage and pricing signals');
            assert.equal(conceptData.cacheShare, 42);
            const expectedMetricLabels = lang === 'th'
              ? [th['redesign.tokenUsage'], th['redesign.averageTokenPace'], th['redesign.knownCost'], th['redesign.cacheSaving']]
              : ['Token Usage', 'Burn Rate', 'Known cost', en['redesign.cacheSaving']];
            assert.deepEqual(conceptData.metricRail.map(metric => metric.metric), ['tokens', 'pace', 'cost', 'cache']);
            assert.deepEqual(conceptData.metricRail.map(metric => metric.label), expectedMetricLabels);
            assert.equal(await page.locator('[data-metric=cache] .qp-metric-rail-label').getAttribute('title'), lang === 'th' ? th['redesign.cacheValueNote'] : en['redesign.cacheValueNote']);
            assert.equal(conceptData.metricRail[0]?.meter, '72');
            assert.equal(conceptData.periodRange, 'month');
            const monthFrom = new Date(fixedNow); monthFrom.setDate(1); monthFrom.setHours(0, 0, 0, 0);
            const monthGraph = (await daemon.inject({ method: 'GET', url: `/api/runtime-map?from=${monthFrom.getTime()}&to=${fixedNow + 1}`, headers: { 'x-quotapulse-token': 'stable-capture-test' } })).json<RuntimeGraph>();
            const metricUsage = (await daemon.inject({ method: 'GET', url: '/api/usage?range=month&bucket=auto', headers: { 'x-quotapulse-token': 'stable-capture-test' } })).json<UsageResponse>();
            const metrics = Object.fromEntries(conceptData.metricRail.map(metric => [metric.metric, metric]));
            assert.equal(metrics.tokens?.value, monthGraph.totals.tokens);
            assert.equal(metrics.pace?.value, averageDailyTokenPace(metricUsage.totals.total_tokens, metricUsage.range.from, metricUsage.range.to));
            assert.ok(Math.abs(metricUsage.totals.total_tokens - monthGraph.totals.tokens) < 0.001, 'Metric timeline total must match Runtime Map total');
            assert.equal(metrics.cost?.value, monthGraph.totals.reportedCost + monthGraph.totals.apiValue);
            const cacheDenominator = monthGraph.totals.inputTokens + monthGraph.totals.cachedInputTokens + monthGraph.totals.cacheWriteTokens;
            const expectedCacheShare = cacheDenominator > 0 ? monthGraph.totals.cachedInputTokens / cacheDenominator * 100 : null;
            const expectedCacheSavings = monthGraph.totals.cacheSavingKnownCalls > 0 ? monthGraph.totals.cacheSavingKnownUsd : null;
            assert.equal(metrics.cache?.value, expectedCacheSavings, 'The concept Value Created slot uses only known priced cache savings');
            assert.ok(metrics.cache?.support?.includes(`${new Intl.NumberFormat(lang === 'th' ? 'th-TH' : 'en-US').format(monthGraph.totals.cacheSavingKnownCalls)} / ${new Intl.NumberFormat(lang === 'th' ? 'th-TH' : 'en-US').format(monthGraph.totals.nativeCalls + monthGraph.totals.computedCalls + monthGraph.totals.estimatedCalls + monthGraph.totals.unknownCalls)}`), 'The cache metric discloses cache-pricing coverage');
            assert.equal(Math.round(expectedCacheShare ?? 0), conceptData.cacheShare);
            const traceValues = (metric: string) => {
              const raw = metrics[metric]?.traces[0];
              return raw === undefined ? [] : raw.split(',').map(value => value === '' ? null : Number(value));
            };
            assert.deepEqual(traceValues('pace'), metricTrendSeries(metricUsage.timeline, metricUsage.range, 'total_tokens'));
            assert.deepEqual(traceValues('cost'), metricTrendSeries(metricUsage.timeline, metricUsage.range, 'cost_usd'));
            assert.deepEqual(traceValues('cache'), cacheShareTrendSeries(metricUsage.timeline, metricUsage.range));
            const expectedPulseTokens = new Intl.NumberFormat(lang === 'th' ? 'th-TH' : 'en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(monthGraph.totals.tokens);
            assert.ok(conceptData.pulseDetail?.startsWith(expectedPulseTokens), 'Pulse Core token detail must match the selected range API total');
            assert.equal(await page.locator('.qp-hero>.qp-section-heading .qp-status').count(), 0, 'Pulse Core must not repeat the selected quota risk badge');
            const runtimeProjectSelect = page.locator('.qp-runtime-project select');
            assert.equal(await runtimeProjectSelect.inputValue(), JSON.stringify('QuotaPulse'), 'Runtime Map should default to the most active project in this range');
            assert.equal(await page.locator('.qp-runtime-options>summary').getAttribute('aria-label'), lang === 'th' ? th['redesign.mapOptions'] : en['redesign.mapOptions']);
            assert.equal(await page.locator('.qp-runtime-heading-main>.qp-runtime-project select').count(), 0, 'Project filtering stays out of the visible title breadcrumb');
            assert.equal(await page.locator('.qp-runtime-controls .qp-runtime-project').count(), 0, 'The concept-aligned legend stays clear of project controls');
            await openRuntimeMapOptions(page);
            const projectQuery = new URLSearchParams({ from: String(monthFrom.getTime()), to: String(fixedNow + 1), project: 'QuotaPulse' });
            const focusedGraph = (await daemon.inject({ method: 'GET', url: `/api/runtime-map?${projectQuery}`, headers: { 'x-quotapulse-token': 'stable-capture-test' } })).json<RuntimeGraph>();
            const mapHarnessSessions = Object.fromEntries(focusedGraph.nodes.harness.filter(node => node.key !== null).map(node => [node.key!, node.activeSessions]));
            assert.deepEqual(mapHarnessSessions, { codex: 4, 'claude-code': 2, hermes: 6, opencode: 0 }, 'The synthetic reference project should retain the concept active-session distribution');
            const openCodeRoute = focusedGraph.edges.find(edge => edge.column === 1 && edge.from === 'opencode' && edge.to === 'deepseek');
            assert.ok(openCodeRoute && openCodeRoute.activeSessions === 0, 'The fixture OpenCode to DeepSeek route must be based on a recorded idle event');
            const openCodeCard = page.locator('.qp-runtime .qp-map-node[data-dimension=harness][data-runtime-name=opencode]');
            assert.equal(await openCodeCard.getAttribute('data-sessions'), '1');
            assert.equal(await openCodeCard.getAttribute('data-active-sessions'), '0');
            assert.equal(await openCodeCard.locator('[data-testid=runtime-node-sessions]').textContent(), `${new Intl.NumberFormat(lang === 'th' ? 'th-TH' : 'en-US').format(0)} ${lang === 'th' ? 'เซสชันล่าสุด' : 'recent sessions'}`);
            const visibleProjectNodes = page.locator('.qp-runtime .qp-map-node[data-dimension=project]');
            assert.equal(await visibleProjectNodes.count(), 1);
            assert.equal(await visibleProjectNodes.first().getAttribute('data-key'), JSON.stringify('QuotaPulse'));
            assert.equal(Number(await visibleProjectNodes.first().getAttribute('data-tokens')), focusedGraph.nodes.project[0]?.tokens);
            assert.equal(focusedGraph.nodes.project[0]?.activeSessions, 12, 'The reference project node shows sessions with recorded use in the last five minutes');
            assert.equal(await visibleProjectNodes.first().getAttribute('data-active-sessions'), '12');
            const runtimeDataSummary = page.locator('.qp-runtime-data summary');
            assert.equal(await runtimeDataSummary.getAttribute('data-record-count'), String(focusedGraph.totals.records));
            assert.ok((await runtimeDataSummary.getAttribute('aria-label'))?.includes(new Intl.NumberFormat(lang === 'th' ? 'th-TH' : 'en-US').format(focusedGraph.totals.records)), 'Record count stays available in the graph data control name');
            const runtimeNodeSessions = await visibleProjectNodes.first().getAttribute('aria-label');
            assert.ok(runtimeNodeSessions?.includes(new Intl.NumberFormat(lang === 'th' ? 'th-TH' : 'en-US').format(12)), 'Focused Runtime Map must retain the active project session total');
            await runtimeProjectSelect.selectOption(JSON.stringify('Research Lab')); await settled(page, pending);
            const zeroHarness = page.locator('.qp-runtime .qp-map-node[data-dimension=harness][data-runtime-name=opencode]');
            assert.equal(await zeroHarness.count(), 1, 'Enabled harnesses with no records in the selected project remain visible at zero');
            assert.equal(await zeroHarness.getAttribute('data-tokens'), '0');
            assert.equal(await zeroHarness.getAttribute('data-active-sessions'), '0');
            assert.equal(await page.locator('.qp-map-edges>path').evaluateAll(paths => paths.some(path => [path.getAttribute('data-from'), path.getAttribute('data-to')].some(value => value?.toLowerCase().includes('opencode')))), false, 'An enabled source without project events must not acquire a fabricated route');
            await runtimeProjectSelect.selectOption(''); await settled(page, pending);
            assert.equal(await page.locator('.qp-runtime .qp-map-node[data-dimension=project]').count(), monthGraph.nodes.project.length, 'All-project scope must restore every project node');
            await runtimeProjectSelect.selectOption(JSON.stringify('QuotaPulse')); await settled(page, pending); await waitForRuntimeProject(page, 'QuotaPulse');
            assert.equal(await page.locator('.qp-runtime .qp-map-node[data-dimension=project]').count(), 1, 'Selecting a project must filter the runtime graph through the API');
            await closeRuntimeMapOptions(page);
            overviewConceptDataChecks.push({ lang, theme, periodRange: conceptData.periodRange, modelNames, modelShares, quotaGroups: conceptData.quotaGroups, quotaContentHeight: conceptData.quotaContentHeight, quotaViewportHeight: conceptData.quotaViewportHeight, selectedWindow: conceptData.selectedWindow, pulsePercent: conceptData.pulsePercent, pulseLabel: conceptData.pulseLabel, pulseDetail: conceptData.pulseDetail, cacheShare: conceptData.cacheShare, cacheSavingsUsd: expectedCacheSavings, cacheSavingsKnownCalls: monthGraph.totals.cacheSavingKnownCalls, mapProject: 'QuotaPulse', mapProjects: focusedGraph.nodes.project.length, mapRecords: focusedGraph.totals.records, mapSessions: focusedGraph.totals.sessions, mapActiveSessions: focusedGraph.nodes.project[0]?.activeSessions, mapHarnessSessions });
            const hero = await page.locator('.qp-hero').boundingBox();
            const activity = await page.locator('.qp-activity-item').first().boundingBox();
            const rail = page.locator('.qp-top-models');
            const box = await rail.boundingBox();
            const quickStats = await page.locator('.qp-quick-stats').boundingBox();
            const pulse = await page.locator('.qp-pulse').boundingBox();
            const pulseArt = await page.locator('.qp-pulse-art').boundingBox();
            const pulseFocal = await page.locator('.qp-core-track').evaluate(element => {
              const circle = element as SVGCircleElement;
              const point = new DOMPoint(circle.cx.baseVal.value, circle.cy.baseVal.value).matrixTransform(circle.getScreenCTM()!);
              return { x: point.x, y: point.y };
            });
            const quotaGroups = await page.locator('.qp-quota-group').evaluateAll(elements => elements.map(element => {
              const rect = element.getBoundingClientRect(); return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
            }));
            assert.ok(hero && activity && box && quickStats && pulse && pulseArt);
            if (overviewOnly) {
              assert.ok(Math.abs(pulseFocal.x - 734) <= 2 && Math.abs(pulseFocal.y - 243) <= 2, `Globe focal point differs from reference: ${JSON.stringify(pulseFocal)}`);
              assert.ok(Math.abs(hero.x - 228) <= 2 && Math.abs(hero.y - 68) <= 2 && Math.abs(hero.width - 977) <= 2 && Math.abs(hero.height - 394) <= 2,
                `Pulse Core bounds differ from the measured reference by more than 2px: ${JSON.stringify(hero)}`);
            }
            assert.ok(Math.abs(quickStats.y - 522) <= 8 && Math.abs(quickStats.height - 288) <= 12,
              `Quick Stats sidebar card differs from the current nine-link layout: y=${quickStats.y}, height=${quickStats.height}`);
            const modelBar = await rail.locator('.qp-model-row .qp-bar>span').first().evaluate(element => getComputedStyle(element).backgroundImage);
            assert.match(modelBar, /rgb\(89, 108, 255\).*rgb\(154, 103, 237\)/, 'Top model token share uses the reference violet ramp');
            if (activity.y + activity.height > 992) console.log('Overview header geometry', await page.locator('.qp-topbar,.qp-brand,.qp-brand>svg,.qp-brand>span,.qp-brand small,.qp-topbar-body,.qp-daemon-status').evaluateAll(elements => elements.map(element => { const rect = element.getBoundingClientRect(), style = getComputedStyle(element); return { className: element.className, x: rect.x, y: rect.y, width: rect.width, height: rect.height, font: style.font, lineHeight: style.lineHeight }; })));
            if (overviewOnly && pass === 0) {
              await page.screenshot({ path: resolve(output, `layout-${lang}-${theme}.png`), animations: 'disabled' });
              writeFileSync(resolve(output, `layout-${lang}-${theme}.json`), JSON.stringify({ hero, activity, quickStats, rail: box, pulse, pulseArt, pulseFocal, quotaGroups, runtime: await page.locator('.qp-runtime').boundingBox(), bottom: await page.locator('.qp-bottom-grid').boundingBox() }, null, 2));
            }
            assert.ok(box.height <= 270.1, `Model rail exceeds its desktop height: ${box.height}`);
            assert.ok(activity.y + activity.height <= 992, `Overview activity is outside concept viewport: ${activity.y + activity.height}`);
            assert.equal(await rail.locator('.qp-model-row').count(), 5);
            assert.ok(await rail.evaluate(element => element.scrollHeight <= element.clientHeight), 'The five reference top models should fit without a clipped or scroll-only row');
            // Prime the same real model drill-down and paint state in both captures.
            // The canonical/repeat images must have identical preparation.
            {
              const last = rail.locator('.qp-model-row').last();
              await checkTopModelNavigation(page, last, 'Others', pending);
              await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(300);
              const composition = await page.evaluate(() => {
                const viewport = document.querySelector('.qp-runtime .qp-map-scroll')!.getBoundingClientRect();
                const nodes = Array.from(document.querySelectorAll<HTMLElement>('.qp-runtime .qp-map-node'));
                const runtimeProvidersVisible = nodes.filter(node => node.dataset.dimension === 'provider').filter(node => {
                  const rect = node.getBoundingClientRect(); return rect.top >= viewport.top && rect.bottom <= viewport.bottom;
                }).length;
                const dimensions = ['project', 'harness', 'provider', 'model'];
                let edgeMaxError = 0;
                for (const path of document.querySelectorAll<SVGPathElement>('.qp-runtime .qp-map-edges path')) {
                  const column = Number(path.dataset.column);
                  const from = nodes.find(node => node.dataset.dimension === dimensions[column] && node.dataset.key === path.dataset.from)!;
                  const to = nodes.find(node => node.dataset.dimension === dimensions[column + 1] && node.dataset.key === path.dataset.to)!;
                  const start = path.getPointAtLength(0).matrixTransform(path.getScreenCTM()!);
                  const end = path.getPointAtLength(path.getTotalLength()).matrixTransform(path.getScreenCTM()!);
                  const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
                  edgeMaxError = Math.max(edgeMaxError, Math.abs(start.x - a.right), Math.abs(start.y - (a.top + a.height / 2)), Math.abs(end.x - b.left), Math.abs(end.y - (b.top + b.height / 2)));
                }
                const pulse = document.querySelector('.qp-pulse')!.getBoundingClientRect();
                const title = document.querySelector('.qp-top-models h3')!.getBoundingClientRect();
                const list = document.querySelector('.qp-top-model-list')!.getBoundingClientRect();
                const runtimeCards = dimensions.map(dimension => {
                  const rect = nodes.find(node => node.dataset.dimension === dimension)!.getBoundingClientRect();
                  return { dimension, x: rect.x, y: rect.y, width: rect.width, height: rect.height };
                });
                return { runtimeProvidersVisible, edgeMaxError, runtimeCards, pulseCenter: { x: pulse.x + pulse.width / 2, y: pulse.y + pulse.height / 2 }, modelTitleOutside: title.bottom <= list.top };
              });
              assert.equal(composition.runtimeProvidersVisible, 4, 'All four recorded provider rows must be fully visible');
              assert.ok(composition.edgeMaxError <= 1, `Runtime connector endpoints miss their nodes by ${composition.edgeMaxError}px`);
              const sourceCardEstimates = [{ x: 282, width: 208 }, { x: 633, width: 153 }, { x: 953, width: 160 }, { x: 1245, width: 298 }];
              for (const [index, card] of composition.runtimeCards.entries()) {
                assert.ok(Math.abs(card.x - sourceCardEstimates[index].x) <= 2 && Math.abs(card.width - sourceCardEstimates[index].width) <= 2, `${card.dimension} card differs from source bounds by more than 2px: ${JSON.stringify(card)}`);
              }
              assert.equal(composition.modelTitleOutside, true, 'Model caption must sit above the bordered list');
              if (pass === 0) {
                overviewLayouts.push({ lang, theme, heroBottom: hero.y + hero.height, activityBottom: activity.y + activity.height, models: 5, railHeight: box.height, ...composition });
                const layoutFilename = `layout-${lang}-${theme}.json`;
                const localLayoutPath = resolve(output, layoutFilename);
                const layoutPath = existsSync(localLayoutPath) ? localLayoutPath : resolve(root, 'screens/overview-layout', layoutFilename);
                const layout = JSON.parse(readFileSync(layoutPath, 'utf8'));
                writeFileSync(layoutPath, JSON.stringify({ ...layout, runtimeCards: composition.runtimeCards, runtimeEdgeMaxError: composition.edgeMaxError, pulseCenter: composition.pulseCenter }, null, 2));
              }
            }
          }
          const filename = `${destination}-${lang}-${theme}.png`;
          if (destination === 'overview') {
            assert.equal(fixtureState(), originalFixture, 'Overview fixture must be fully restored before each canonical capture');
            const monthStart = new Date(fixedNow); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
            const graph = (await daemon.inject({ method: 'GET', url: `/api/runtime-map?from=${monthStart.getTime()}&to=${fixedNow + 1}&project=QuotaPulse`, headers: { 'x-quotapulse-token': 'stable-capture-test' } })).json<RuntimeGraph>();
            await checkRuntimeGeometry(page, graph, lang, theme, `canonical-pass-${pass + 1}`);
            // Flush nested SVG viewport layout after scroll/dialog restoration.
            // Verify the actual visible icon geometry across independent renderers.
            const geometry = await page.locator('.qp-map-node svg').evaluateAll(elements => elements.flatMap(element => {
              const rect = element.getBoundingClientRect();
              if (rect.width === 0 || rect.height === 0) return [];
              const node = element.closest('.qp-map-node');
              return [{ key: node?.getAttribute('data-key'), dimension: node?.getAttribute('data-dimension'), x: rect.x, y: rect.y, width: rect.width, height: rect.height }];
            }));
            assert.ok(geometry.length > 0);
            const key = `${lang}/${theme}`;
            if (pass === 0) iconViewports.set(key, geometry);
            else assert.deepEqual(geometry, iconViewports.get(key), 'Runtime icon viewports changed between captures');
            const vectors = await page.locator('.qp-map-edges,.qp-activity-sparkline,.qp-pulse-ambient').evaluateAll(async elements => Promise.all(elements.map(async element => {
              const rect = element.getBoundingClientRect();
              let bitmap: { width: number; height: number; sha256: string } | null = null;
              if (element instanceof HTMLCanvasElement) {
                const pixels = element.getContext('2d')!.getImageData(0, 0, element.width, element.height).data;
                const digest = await crypto.subtle.digest('SHA-256', pixels.buffer);
                bitmap = { width: element.width, height: element.height, sha256: [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2, '0')).join('') };
              }
              return { className: element.getAttribute('class'), x: rect.x, y: rect.y, width: rect.width, height: rect.height,
                viewBox: element.getAttribute('viewBox'), bitmap,
                paths: [...(element instanceof HTMLCanvasElement ? element.closest('.qp-activity-trend')! : element).querySelectorAll('path,polyline,circle,ellipse,li[data-at][data-value]')].map(path => ({ tag: path.tagName, d: path.getAttribute('d'), points: path.getAttribute('points'), cx: path.getAttribute('cx'), cy: path.getAttribute('cy'), rx: path.getAttribute('rx'), ry: path.getAttribute('ry'), at: path.getAttribute('data-at'), value: path.getAttribute('data-value') })) };
            })));
            if (pass === 0) overviewVectors.set(key, vectors);
            else assert.deepEqual(vectors, overviewVectors.get(key), 'Overview SVG paths or Activity canvas bitmap/data/viewport changed between captures');
            await page.waitForTimeout(100);
          }
          // Prior page interactions can leave the shared browser pointer over a
          // control or focused; normalize both before capture so hover/focus
          // paint cannot leak into the next canonical screenshot.
          if (destination === 'overview') assert.equal(await page.locator('.qp-runtime-options').getAttribute('open'), null, 'Overview capture must show the map with its optional controls collapsed');
          await page.evaluate(() => { const focused = document.activeElement; if (focused instanceof HTMLElement) focused.blur(); });
          await page.mouse.move(0, 0);
          await page.waitForTimeout(200);
          await page.addStyleTag({ content: '*,*::before,*::after{transition:none!important;caret-color:transparent!important}' });
          await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
          // Retain DOM paint inputs independently of the unmasked pixel gate.
          // This diagnoses rounded-edge raster differences without relaxing them.
          const sidebarState = await page.locator('.qp-nav-count,.qp-sidebar .qp-nav-active,.qp-quick-stats,.qp-sidebar-brand').evaluateAll(elements => elements.map(element => {
            const rect = element.getBoundingClientRect(); const style = getComputedStyle(element);
            return { className: element.className, text: element.textContent, x: rect.x, y: rect.y, width: rect.width, height: rect.height,
              radius: style.borderRadius, background: style.background, border: style.border, transform: style.transform,
              font: style.font, lineHeight: style.lineHeight, dpr: devicePixelRatio };
          }));
          sidebarRasterEvidence.push({ filename, pass: pass + 1, state: sidebarState });
          writeFileSync(resolve(output, 'sidebar-raster-state.json'), JSON.stringify(sidebarRasterEvidence, null, 2));
          if (pass === 0) sidebarRasterStates.set(filename, sidebarState);
          else assert.deepEqual(sidebarState, sidebarRasterStates.get(filename), `${filename}: sidebar DOM paint inputs changed between captures`);
          if (destination === 'models') {
            const ringPaint = await page.locator('.qp-model-donut').evaluateAll(elements => elements.map(element => {
              const style = getComputedStyle(element); const after = getComputedStyle(element, '::after');
              return { rect: element.getBoundingClientRect().toJSON(), background: style.backgroundImage,
                radius: style.borderRadius, shadow: style.boxShadow, outline: style.outline, transform: style.transform,
                pseudo: { border: after.border, inset: after.inset, radius: after.borderRadius }, text: element.textContent };
            }));
            writeFileSync(resolve(output, `${pass === 0 ? '' : 'repeat-'}${filename}.ring.json`), JSON.stringify(ringPaint, null, 2));
            if (pass === 1) assert.deepEqual(ringPaint, JSON.parse(readFileSync(resolve(output, `${filename}.ring.json`), 'utf8')), 'Models ring geometry and computed paint inputs changed between captures');
          }
          const screenshot = await page.screenshot({ path: resolve(output, pass === 0 ? filename : `repeat-${filename}`), animations: 'disabled' });
          if (pass === 0) cases.push({ page: destination, lang, theme, filename, sha256: sha(screenshot), ...contrastEvidence });
          else await recordRepeatCapture(page, filename, screenshot);
          if (destination === 'history') await checkHistoryDetails(page, lang, theme, pass, pending);
          if (pass === 0 && destination === 'history') await checkHistoryDensity(page, lang, theme);
          if (pass === 0 && ['live', 'cost', 'providers', 'models'].includes(destination)) sectionMarkChecks.push(await checkSectionMarks(page, destination, lang, theme));
          if (pass === 0) await checkShellAccess(page, destination, lang, theme);
          if (pass === 0 && destination === 'settings') await checkSettingsAccess(page, lang, theme);
          if (pass === 0 && destination === 'alerts') await checkAlerts(page, lang, theme, pending);
          if (pass === 0 && destination === 'projects') await checkProjectCards(page, lang, theme, pending);
          if (pass === 0 && destination === 'providers') await checkProviders(page, lang, theme, pending);
          if (pass === 0 && destination === 'models') await checkModelComparison(page, lang, theme, pending);
          if (pass === 0 && destination === 'live') await checkLiveDensity(page, lang, theme, pending);
          if (pass === 0 && (destination === 'live' || destination === 'projects')) await checkChartAccess(page, destination, lang, theme, pending);
          if (pass === 0 && (destination === 'models' || destination === 'cost')) await checkModelCostAccess(page, destination, lang, theme, pending);
          if (pass === 0 && destination === 'models') await checkModelMakerFooter(page, lang, theme, pending);
          if (pass === 0 && destination === 'overview') { await checkRuntimeAccess(page, lang, theme, pending); await checkSingleProjectRuntime(page, lang, theme, pending); await checkRuntimeProjectIdentities(page, lang, theme, pending); }
          if (pass === 0 && !runtimeLayoutOnly && destination === 'overview') { await checkModelMarks(page, lang, theme, pending); await checkTopModelProjectScope(page, lang, theme, pending); }
          if (pass === 0 && !runtimeLayoutOnly && (destination === 'overview' || destination === 'alerts')) await checkQuotaAccess(page, destination, lang, theme, pending);
          if (pass === 0 && !runtimeLayoutOnly && destination === 'overview') await checkPulseCore(page, lang, theme, pending);
          if (pass === 0 && !runtimeLayoutOnly && destination === 'overview') await checkOverviewPeriod(page, lang, theme, pending);
          if (pass === 0 && !runtimeLayoutOnly && destination === 'overview') await checkOverviewInsights(page, lang, theme, pending);
          if (pass === 0 && !runtimeLayoutOnly && destination === 'overview') await checkQuotaGroups(page, lang, theme, pending);
          if (pass === 0 && !runtimeLayoutOnly && destination === 'overview') await checkRecentActivity(page, lang, theme, pending);
          if (pass === 0 && destination === 'history') {
            await checkHistoryTimeline(page, async scope => {
              const response = await daemon.inject({ method: 'GET', url: `/api/history-summary?${usageEventParams(scope)}`, headers: { 'x-quotapulse-token': 'stable-capture-test' } });
              assert.equal(response.statusCode, 200); return response.json();
            });
            await settled(page, pending);
          }
        }
        if (pass === 0 && !pages.some(([destination]) => destination === 'settings')) {
          await page.goto('http://127.0.0.1:7804/?shell-access=settings#settings', { waitUntil: 'domcontentloaded' });
          await page.getByTestId('production-settings').waitFor(); await settled(page, pending);
          await checkFontAccess(page, 'settings', lang, theme);
          await checkShellAccess(page, 'settings', lang, theme);
        }
      } finally { await page.close(); await browser.close(); }
      console.log(`Stable capture pass ${pass + 1}: ${lang}/${theme}, ${pages.length} pages`);
    }
  }
  assert.deepEqual(errors, []); assert.deepEqual(forbidden, []);
  if (rasterFailures.length) {
    writeFileSync(resolve(output, 'raster-failures.json'), JSON.stringify({
      status: 'failed',
      productionIndexSha256: sha(readFileSync(resolve(root, 'packages/web/dist/index.html'))),
      browser: browser.version(),
      languages: captureLanguages,
      themes: captureThemes,
      tolerance: rasterTolerance,
      failures: rasterFailures,
      cases,
    }, null, 2));
    assert.fail(`${rasterFailures.length} of ${cases.length} capture pairs exceeded raster tolerance. See raster-failures.json.`);
  }
  if (referenceDetailRegions.length) writeFileSync(resolve(output, 'reference-detail-regions.json'), JSON.stringify({ evidence: 'measured application regions for source review; not whole-image similarity or acceptance', captures: referenceDetailRegions }, null, 2));
  if (costReferenceRegions.length) writeFileSync(resolve(output, 'cost-reference-layout.json'), JSON.stringify({ source: 'quotapulse_build_blueprint/refs/cost.png', evidence: 'region estimates within 3px, not whole-image similarity or visual acceptance', captures: costReferenceRegions }, null, 2));
  writeFileSync(resolve(output, 'verification.json'), JSON.stringify({ status: 'repeatable within recorded raster tolerance; review candidates, not approved visual baselines', scope: runtimeLayoutOnly ? 'runtime-layout' : liveOnly ? 'live' : compositionOnly ? 'composition' : overviewOnly ? 'overview' : projectsOnly ? 'projects' : providersOnly ? 'providers' : modelsOnly ? 'models' : costOnly ? 'cost' : historyOnly ? 'history' : alertsOnly ? 'alerts' : settingsOnly ? 'settings' : 'all', captureMatrix: { languages: captureLanguages, themes: captureThemes, complete: captureLanguages.length === 2 && captureThemes.length === 2 }, clock: fixedNow, isoClock: new realDate(fixedNow).toISOString(), browser: browser.version(), rendererArgs, timezone: 'Asia/Bangkok', dpr: 1, reducedMotion: true, tolerance: rasterTolerance, captureNormalization: ['CSS transitions disabled and caret hidden before screenshot only', 'Playwright animations disabled during screenshot'], productionIndexSha256: sha(readFileSync(resolve(root, 'packages/web/dist/index.html'))), fixture: { database: 'in-memory synthetic', sessions: 12, runtimeMapProject: 'QuotaPulse', runtimeMapSessions: 12, runtimeMapRecords: 39, allRangeProjects: 5, allRangeRecords: 43, namedProjects: referenceProjects.length, projectNames: referenceProjects, models: referenceModels.length, modelNames: referenceModels.map(model => model.name), modelShares: referenceModels.map(model => model.share), providers: 4, records: 39, quotaOwners: ['OpenAI Subscription', 'OpenCode Go Subscription'], cacheSharePercent: 42, monthlySelection: 'OpenAI Subscription · monthly' }, checks: ['frozen daemon and browser Date', 'source-matched date on the screenshot clock', 'reference-matched Overview section labels and model rail accessible name', 'reference-matched synthetic project/model names, model shares, quota owners/windows and monthly runway selection', `${cases.length * 2} screenshots / ${cases.length} pairs within raster tolerance`, 'independent browser process per language/theme set', 'fresh document per route', 'production web without Vite', 'fonts ready and API settled', 'no page overflow', 'no external or write requests', 'no browser errors', ...(runtimeLayoutOnly ? ['Nonempty API edge identities/count on both canonical passes', 'Independent screen-space endpoints after resize and actual internal scrolling', 'Single-project keyboard detail/focus and same-document empty/restore', 'Four source-estimated card x/width boxes within 2px; not whole-image similarity'] : settingsOnly ? ['Settings local language/currency/rate controls, six preserved sections and 390/900/1280 overflow', 'No daemon writes or pricing-refresh requests'] : alertsOnly ? ['Alerts occupied panels, API-matched thresholds, show-more scope, complete 60-event keyboard scrolling and empty history', 'Complete quota sample table, null/reset gaps and 390/900/1280 overflow'] : historyOnly ? ['History recorded metadata matches API, nonmodal detail rail, background focus, selected row, Escape restoration and 390/900/1280 overflow'] : providersOnly ? ['Provider comparison API values, keyboard selection, 390/900/1280 overflow, unknown/expired/tiny/zero readings'] : overviewOnly ? ['Overview model rail geometry and keyboard navigation to Models with the same period/source', 'complete Runtime Map table and quota-history access, most-active project selector/API filtering, keyboard and 390/900/1280 overflow'] : ['API-matched complete chart tables, keyboard and 390/900/1280 overflow', 'proportional one-token and zero bars/line points'])], referenceColumnChecks, liveDensityChecks, liveMinuteChecks, liveRefreshChecks, overviewLayouts, overviewReferenceLabelChecks, overviewConceptDataChecks, projectCardChecks, providerChecks, modelComparisonChecks, modelMakerChecks, costAxisChecks, historyChecks, historyRailChecks, pageHeadingChecks, sectionMarkChecks, historyDensityChecks, alertChecks, chartChecks, modelCostChecks, trendInspectionChecks, quotaChecks, pulseCoreChecks, pulseAmbientChecks, modelMarkChecks, topModelScopeChecks, overviewPeriodChecks, overviewInsightChecks, quotaGroupChecks, recentActivityChecks, activityBitmapChecks, activityRendererChecks, runtimeChecks, runtimeProjectIdentityChecks, runtimeGeometryChecks, shellChecks, headerChecks, workspaceChecks, fontProvenance, fontChecks, settingsChecks, cases }, null, 2));
  console.log(`Stable captures passed: ${cases.length} pairs, ${cases.filter(item => item.sha256 === item.repeatSha256).length} byte-identical, remaining pairs within recorded raster tolerance; no masks.`);
} finally {
  await browser?.close(); await daemon.close(); db.close(); globalThis.Date = realDate;
  if (priorTimezone === undefined) delete process.env.TZ; else process.env.TZ = priorTimezone;
}
