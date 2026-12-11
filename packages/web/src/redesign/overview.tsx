import { dashboardHidden, onDashboardVisibilityChange } from '../lib/dashboard-visibility';
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Activity, ArrowRight, ArrowUpRight, Box, CircleGauge, Coins, Database, Flame, Folder, GitBranch, History, Layers, Lightbulb, SlidersHorizontal, Sparkles, Star, TrendingUp, X } from 'lucide-react';
import { VendorIcon } from '@/components/vendor-icon';
import { ProviderMark } from './provider-mark';
import { DashboardHarnessIcon as HarnessIcon, SubscriptionMark } from './dashboard-marks';
import { age, countdown } from '@/format';
import type { AccountState, CompareResult, MinuteTrendResponse, QuotaHistoryResponse, UsageResponse } from '@/api';
import { CostValue, recordCostCoverage } from './cost-value';
import { defaultQuota, dimensions, groupUsage, quotaState, RUNTIME_ACTIVITY_WINDOW_MS, runtimeActivityState, runtimeEdges, runwayState, summarize, type Dimension, type QuotaWindow, type RuntimeGraph, type UsageNode, type UsageRecord } from './model';
import { averageDailyTokenPace, cacheShareTrendSeries, metricTrendSeries } from './metric-series';
import { cacheSharePercent, paceAboveSafePercent, percentagePointChange, recommendationKind, relativeChangePercent, supportedForecastPace } from './insight-model';
import { RedesignShell, type RedesignTranslate } from './shell';
import { OverviewPendingRegions, type OverviewInitialState } from './overview-pending';
import { InitialRegion } from './initial-region';
import { QuotaChart } from './quota-chart';
import { RuntimeData } from './runtime-data';
import { ActivitySparkline } from './activity-sparkline';
import { modelDrilldownHref } from './model-drilldown';
import { useRuntimeActivity } from './use-runtime-activity';
import { useRuntimeMotion } from './use-runtime-motion';
import type { RuntimeMotionBatch, RuntimeMotionEligibility } from './runtime-motion';
import { runtimeInspectorKey, runtimeInspectorContext, currentRuntimeInspection, restoreRuntimeInspectorFocus, type RuntimeInspectorSelection } from './runtime-inspector-motion';
import { useRuntimeInspectorMotion } from './use-runtime-inspector-motion';
import { PulseAmbient } from './pulse-ambient';
import { useRunwayMotion } from './use-runway-motion';
import type { UsageEventScope } from '@/lib/usage-events';
import { activityMinutePoints, activityTokensPerMinute } from './activity-trend';
import './runtime-flow-reference.css';
import './overview-metric-reference.css';

type Translate = RedesignTranslate;
function beginObservedMotion(element: SVGAnimateMotionElement | null) {
  element?.beginElement();
}
function ModelMark({ node, size }: { node: Pick<UsageNode, 'key' | 'vendor'>; size: number }) {
  return node.key && node.vendor && node.vendor !== 'unknown'
    ? <span className="qp-model-mark" style={{ fontSize: size }}><VendorIcon vendor={node.vendor}/></span>
    : <Box size={size}/>;
}
function OverviewHeadingReferenceMark({ kind }: { kind: 'core' | 'runtime' }) {
  return <span className={`qp-overview-reference-mark qp-overview-reference-mark--${kind}`} aria-hidden="true">
    <svg viewBox="0 0 18 18" focusable="false">
      {kind === 'core' ? <>
        <path d="M3 13.35H5.7 M4.1 13.35V10.2L5.2 9.7 6.3 8.1 7.6 7.5 8.5 6.4 10.1 5.9 11.1 5.4 11.9 5.4 12.5 4.6 13.2 4.6 13.7 5.1V6.7L13 8.2V10.6 M8.3 7.3 9.2 8 9.3 10.2"/>
      </> : <>
        <path d="M3.1 8.8 5.2 5.5 9.1 4l3.4.8 2.7 3 .6 3.6-2.1 3.4-3.4 1.3-3.1-.6-2.8-2.5-.8-2.7"/>
        <circle cx="5.2" cy="5.5" r="1.1"/><circle cx="12.5" cy="4.8" r="1.25"/>
        <circle cx="15.4" cy="11.4" r="1.35"/><circle cx="4.4" cy="12.8" r="1.1"/>
      </>}
    </svg>
  </span>;
}

// Decorative native marks traced from the supplied Overview concept. Metric copy,
// values and trends remain owned by MetricRailItem and the real usage data.
function OverviewMetricReferenceMark({ metric }: { metric: string }) {
  if (!['tokens', 'pace', 'cost', 'cache'].includes(metric)) return null;
  return <svg className="qp-overview-metric-reference" viewBox="0 0 24 24" focusable="false" aria-hidden="true">
    {metric === 'tokens' ? <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" stroke="#409dff" strokeWidth="1.6"/>
      <path d="M12 2.2v3.4M12 18.6v3.2M3.8 8l2.5 1.5M17.8 14.5l2.4 1.4" stroke="#2d8cff" strokeWidth="1.2"/>
      <path d="m12 8.3 3 3.5-3 4.1-3-4.1Z" fill="#12376b" stroke="#70c3ff" strokeWidth="1.3"/>
      <path d="M12 5.7v2.6M12 16v2.4" stroke="#68bbff" strokeWidth="1.2"/>
    </g> : metric === 'pace' ? <>
      <path d="M13.2 2.2c1.1 4-2.1 5.2-1 8.2 1.5-.8 2.4-2.6 2.2-4.4 2.7 2.6 5.3 5.9 5.3 9.2a7.5 7.5 0 0 1-15 0c0-3.2 2-6.4 4.5-9.2-.3 3.1-.2 4.7 1.1 5.9-.1-3.4 3.1-5.5 2.9-9.7Z" fill="#ef644c"/>
      <path d="M11.7 12.4c.2 2-2.5 3.5-2.5 5.2a3.1 3.1 0 0 0 6.2 0c0-1.6-1-2.7-1.8-3.8.1 1.7-.7 2.3-1.3 2.5.3-1.7-.3-2.8-.6-3.9Z" fill="#1b1924"/>
    </> : metric === 'cost' ? <g strokeWidth="1.6" strokeLinejoin="round">
      <path d="M4.3 7.3v11.1c0 2 3.5 3.5 7.7 3.5s7.7-1.5 7.7-3.5V7.3" fill="#27212b" stroke="#e5b363"/>
      <path d="M4.3 11c0 2 3.5 3.5 7.7 3.5s7.7-1.5 7.7-3.5M4.3 14.8c0 2 3.5 3.5 7.7 3.5s7.7-1.5 7.7-3.5" fill="none" stroke="#e7b96d"/>
      <ellipse cx="12" cy="7.3" rx="7.7" ry="3.5" fill="#553044" stroke="#e8a66b"/>
    </g> : <path d="m12 2.5 3 6.2 6.8 1-4.9 4.8 1.2 6.8-6.1-3.2-6.1 3.2 1.2-6.8-4.9-4.8 6.8-1Z" fill="#12b7ae" stroke="#21d5c4" strokeWidth="1.05" strokeLinejoin="round"/>}
  </svg>;
}

const runtimeNodeNames = {
  harness: { hermes: 'Hermes Agent', codex: 'Codex CLI', 'claude-code': 'Claude Code', opencode: 'OpenCode' },
  provider: { deepseek: 'DeepSeek', openai: 'OpenAI', anthropic: 'Anthropic', openrouter: 'OpenRouter' },
} as const;
const runtimeHeadingKeys = {
  project: 'redesign.runtimeProjectHeading',
  harness: 'redesign.runtimeHarnessHeading',
  provider: 'redesign.runtimeProviderHeading',
  model: 'redesign.runtimeModelHeading',
} as const;
function runtimeNodeLabel(dimension: Dimension, key: string | null, fallback: string) {
  if (!key || dimension === 'project' || dimension === 'model') return fallback;
  const normalized = key.trim().toLowerCase();
  return (runtimeNodeNames[dimension as 'harness' | 'provider'] as Record<string, string>)[normalized] ?? key;
}
const riskLabel = (state: ReturnType<typeof quotaState> | null) =>
  !state ? 'redesign.unavailable' : state.stale ? 'redesign.stale' : state.risk === 'unknown' ? 'redesign.unavailable' : `redesign.${state.risk}` as const;
const accountStateMessage = (state: AccountState | undefined) => state ? ({ active: 'redesign.providerActive', stale: 'redesign.providerStale', inactive: 'redesign.providerInactive', unavailable: 'redesign.providerUnavailable', waiting: 'redesign.providerWaiting' } as const)[state] : 'redesign.providerFreshUnknown';
const quotaWindowLabel = (window: string, t: Translate) => window === '5h' ? t('redesign.windowQuota5h')
  : window === 'weekly' ? t('redesign.windowQuotaWeekly')
    : window === 'monthly' ? t('redesign.windowQuotaMonthly')
      : window === 'daily' ? t('redesign.windowQuotaDaily') : window;
const quotaDuration = (at: number | null, now: number, unknown: string) => at === null ? unknown : at - now < 60_000 ? '<1m' : countdown(at, now);
interface OverviewProps {
  initialState?: OverviewInitialState;
  quickStatsScope?: UsageEventScope | null;
  records?: readonly UsageRecord[];
  graph?: RuntimeGraph;
  runtimeGraph?: RuntimeGraph;
  runtimeGraphPending?: OverviewInitialState;
  runwayScopeKey?: string;
  runtimeGraphStatus?: 'refreshing' | 'stale';
  runtimeMotion?: RuntimeMotionBatch;
  runtimeMotionEligibility?: RuntimeMotionEligibility;
  runtimeMotionGraphReady?: boolean;
  quotas: readonly QuotaWindow[];
  quotaAccountStates?: Readonly<Record<string, AccountState>>;
  now: number;
  t: Translate;
  language: 'en' | 'th';
  onLanguage: () => void;
  theme?: 'dark' | 'light';
  onTheme?: () => void;
  preview?: boolean;
  currency?: 'USD' | 'THB';
  rate?: number;
  onQuotaSelect?: (id: string) => void;
  quotaHistory?: QuotaHistoryResponse | null;
  quotaHistoryError?: boolean;
  metricUsage?: Pick<UsageResponse, 'range' | 'timeline' | 'totals'> | null;
  metricComparison?: CompareResult | null;
  recent?: readonly ActivityItem[];
  activityTrend?: MinuteTrendResponse | null;
  period?: string;
  periodControl?: ReactNode;
  selectedQuotaId?: string | null;
  historyHref?: string;
  harnessVendors?: Readonly<Record<string, string>>;
  runtimeHarnesses?: readonly string[];
  runtimeProjects?: readonly string[];
  selectedRuntimeProject?: string | null;
  onRuntimeProjectChange?: (project: string | null) => void;
}

export interface ActivityItem {
  id: string | number;
  timestamp: number;
  harness: string;
  provider: string | null;
  model: string | null;
  tokens: number;
  grain: 'call' | 'session_aggregate' | 'unknown';
  sessionKey: number | null;
  trend?: MinuteTrendResponse;
  trendError?: boolean;
  sourceName?: string;
}

function ActivityTrend({ item, language }: { item: ActivityItem; language: 'en' | 'th' }) {
  const th = language === 'th';
  const points = item.trend ? activityMinutePoints(item.trend) : [];
  const label = th ? 'โทเค็นจาก call ที่บันทึก / นาที' : 'Recorded call tokens / minute';
  const locale = th ? 'th-TH' : 'en-US';
  const range = item.trend ? `${new Date(item.trend.from).toLocaleString(locale)} – ${new Date(item.trend.to).toLocaleString(locale)}` : '';
  const title = `${label} · ${item.sourceName ?? item.harness} → ${item.provider ?? '—'} / ${item.model ?? '—'} · ${range} · ${th ? 'เฉพาะ source นี้; นาทีต้นและปลายอาจไม่เต็มนาที' : 'This source only; boundary minutes may be partial'}`;
  return <div className="qp-activity-trend" data-testid="activity-minute-trend" title={title}>
    {item.trend && item.trend.coverage.includedRecords > 0 && points.length > 0
      ? <ActivitySparkline points={points} label={title} language={language}/>
      : <small>{item.grain === 'session_aggregate' ? (th ? 'ยอดสะสม · ไม่มีเวลาเรียกใช้รายครั้ง' : 'Aggregate total · no per-call timeline') : item.trendError ? (th ? 'ข้อมูลรายนาทีไม่พร้อมใช้งาน' : 'Minute data unavailable') : (th ? 'ไม่มีข้อมูล call รายนาทีในช่วงนี้' : 'No minute call data in this interval')}</small>}
  </div>;
}

function PulseCore({ referenceAmbient = false, recentRuntime, quota, now, t, language, staleAfterMs, tokens, period }: { referenceAmbient?: boolean; recentRuntime: boolean; quota: QuotaWindow | undefined; now: number; t: Translate; language: 'en' | 'th'; staleAfterMs: number; tokens: number; period: string }) {
  const id = useId().replace(/:/g, '');
  const state = quota ? quotaState(quota, now, staleAfterMs) : null;
  const used = state?.remaining == null ? null : quota?.usedPercent ?? null;
  const runway = runwayState(quota, now, staleAfterMs);
  const projectedAt = runway.status === 'ready' ? runway.projectedFullAt : null;
  const resetAt = runway.status === 'ready' ? quota!.resetAt : null;
  const duration = (at: number | null) => quotaDuration(at, now, t('redesign.unknownValue'));
  const exact = (at: number | null) => at === null ? t('redesign.unavailable') : new Intl.DateTimeFormat(language === 'th' ? 'th-TH' : 'en-US', { dateStyle: 'medium', timeStyle: 'short' }).format(at);
  const tokenTotal = new Intl.NumberFormat(language === 'th' ? 'th-TH' : 'en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(tokens);
  return <div className="qp-pulse" data-runtime-activity={recentRuntime ? 'recent-observation' : 'idle-or-unknown'} data-idle={!recentRuntime || used === null} data-stale={!state || state.stale}>
    <PulseAmbient reference={referenceAmbient}/>
    <svg className="qp-pulse-art" viewBox="0 0 360 320" aria-hidden="true">
      <defs>
        <radialGradient id={`${id}-fill`}><stop stopColor="#225575" stopOpacity=".7"/><stop offset=".75" stopColor="#071f43" stopOpacity=".5"/><stop offset="1" stopColor="#32cdff" stopOpacity=".2"/></radialGradient>
        <linearGradient id={`${id}-arc`}><stop stopColor="#26dcff"/><stop offset=".55" stopColor="#367aff"/><stop offset="1" stopColor="#a26aff"/></linearGradient>
        {referenceAmbient && <linearGradient id={`${id}-outer-orbit`}><stop stopColor="#1744ca"/><stop offset=".35" stopColor="#3071fd"/><stop offset=".68" stopColor="#4140e5"/><stop offset="1" stopColor="#ae64ff"/></linearGradient>}
        <linearGradient id={`${id}-progress-arc`} gradientTransform="rotate(90 .5 .5)"><stop stopColor="#26dcff"/><stop offset=".55" stopColor="#367aff"/><stop className="qp-core-progress-end" offset="1" stopColor="#a26aff"/></linearGradient>
        <linearGradient id={`${id}-ring-tr`} gradientUnits="userSpaceOnUse" x1="180" y1="34" x2="306" y2="160"><stop stopColor="#26dcff"/><stop offset="1" stopColor="#b664ff"/></linearGradient>
        <linearGradient id={`${id}-ring-br`} gradientUnits="userSpaceOnUse" x1="306" y1="160" x2="180" y2="286"><stop stopColor="#b664ff"/><stop offset="1" stopColor="#5b9cff"/></linearGradient>
        <linearGradient id={`${id}-ring-bl`} gradientUnits="userSpaceOnUse" x1="180" y1="286" x2="54" y2="160"><stop stopColor="#5b9cff"/><stop offset="1" stopColor="#26dcff"/></linearGradient>
        <linearGradient id={`${id}-bottom-limb-fade`} gradientUnits="userSpaceOnUse" x1="180" y1="160" x2="180" y2="184"><stop stopColor="#010913" stopOpacity="0"/><stop offset="1" stopColor="#010913"/></linearGradient>
        <linearGradient id={`${id}-upper-limb-veil`} gradientUnits="userSpaceOnUse" x1="208.729" y1="52.782" x2="284.306" y2="122.032"><stop stopColor="#0109bd" stopOpacity="0"/><stop offset=".18" stopColor="#0109bd"/><stop offset=".82" stopColor="#0109bd"/><stop offset="1" stopColor="#0109bd" stopOpacity="0"/></linearGradient>
        <mask id={`${id}-ring-used`} maskUnits="userSpaceOnUse" x="45" y="25" width="270" height="270" style={{ maskType: 'alpha' }}>
          <circle className="qp-core-progress-mask" cx="180" cy="160" r="126" pathLength="100" fill="none" stroke="white" strokeWidth="8" strokeLinecap={used === 0 ? 'butt' : 'round'} strokeDasharray={`${Math.min(100, used ?? 0)} 100`} transform="rotate(-90 180 160)"/>
        </mask>
        <filter id={`${id}-glow`} x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="1.8"/><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>
        <clipPath id={`${id}-world`}><circle cx="180" cy="160" r="114"/></clipPath>
        <radialGradient id={`${id}-surface-shade`}><stop stopColor="#010913" stopOpacity=".28"/><stop offset=".7" stopColor="#010913" stopOpacity=".1"/><stop offset="1" stopColor="#010913" stopOpacity="0"/></radialGradient>
        <radialGradient id={`${id}-north-shade`} gradientUnits="userSpaceOnUse" cx="180" cy="78" r="38"><stop stopColor="#010913" stopOpacity=".18"/><stop offset="1" stopColor="#010913" stopOpacity="0"/></radialGradient>
      </defs>
      {!referenceAmbient && <g className="qp-orbit" fill="none" stroke="#55baf3" strokeOpacity=".2">
        <ellipse cx="180" cy="160" rx="169" ry="73" transform="rotate(-26 180 160)"/>
        <ellipse cx="180" cy="160" rx="165" ry="96" transform="rotate(30 180 160)"/>
      </g>}
      <circle cx="180" cy="160" r="117" fill={`url(#${id}-fill)`} stroke="#51b9ef" strokeOpacity=".4"/>
      <image data-testid="pulse-earth" href="/redesign/pulse-earth-v4.png" x="52" y="33" width="256" height="256" clipPath={`url(#${id}-world)`}/>
      <circle className="qp-core-surface-shade" cx="180" cy="160" r="114" fill={`url(#${id}-surface-shade)`}/>
      <circle className="qp-core-north-shade" cx="180" cy="160" r="114" fill={`url(#${id}-north-shade)`}/>
      <path className="qp-core-bottom-limb-shade" d="M66 160 A114 114 0 0 0 294 160" fill="none" stroke={`url(#${id}-bottom-limb-fade)`} strokeWidth="8" strokeOpacity=".45" clipPath={`url(#${id}-world)`}/>
      <path className="qp-core-upper-limb-veil" d="M208.729 52.782 A111 111 0 0 1 284.306 122.032" fill="none" stroke={`url(#${id}-upper-limb-veil)`} strokeWidth="6" strokeOpacity=".5" clipPath={`url(#${id}-world)`}/>
      <g fill="none" stroke={`url(#${id}-arc)`} filter={`url(#${id}-glow)`}>
        <circle cx="180" cy="160" r="119" strokeWidth="1" opacity=".5"/>
        <circle cx="180" cy="160" r="137" strokeWidth="1" opacity={referenceAmbient ? '.36' : '.12'}/>
        <circle className={referenceAmbient ? 'qp-orbit' : undefined} cx="180" cy="160" r="145" pathLength="100" strokeWidth="1" strokeDasharray=".1 1.8" opacity=".6"/>
        <circle cx="180" cy="160" r="157" stroke={referenceAmbient ? `url(#${id}-outer-orbit)` : '#2b62ff'} strokeWidth=".7" opacity={referenceAmbient ? '.85' : '.65'}/>
      </g>
      <circle cx="180" cy="3" r="1.7" fill="#78beff" filter={`url(#${id}-glow)`}/>
      <g className="qp-core-glints" filter={`url(#${id}-glow)`} aria-hidden="true">{[
        { x:180, y:3, color:'#73bfff' }, { x:317, y:74, color:'#d4a2ff' },
        { x:23, y:95, color:'#48ddff' }, { x:47, y:260, color:'#54dfff' },
      ].map(({ x, y, color }) => <g key={`${x}:${y}`} stroke={color} strokeWidth=".7">
        <path d={`M${x - 5} ${y}H${x + 5}M${x} ${y - 5}V${y + 5}`} fill="none"/>
        <circle cx={x} cy={y} r="1.2" fill={color}/>
      </g>)}</g>
      <g fill="#4ebcff" filter={`url(#${id}-glow)`} aria-hidden="true">{Array.from({ length: 16 }, (_, index) => {
        const angle = index * 2.399963;
        return <circle key={index} cx={180 + Math.cos(angle) * 150} cy={160 + Math.sin(angle) * 150} r={index % 3 === 0 ? 1.7 : .7}/>;
      })}</g>
      <circle className="qp-core-track" cx="180" cy="160" r="129" fill="none" stroke={`url(#${id}-arc)`} strokeOpacity=".4" strokeWidth="8"/>
      <circle className="qp-core-halo" cx="180" cy="160" r="120" fill="none" stroke={`url(#${id}-arc)`} strokeWidth="2"/>
      <path className="qp-core-lower-atmosphere-shade" d="M62 160 A118 118 0 0 0 298 160" fill="none" stroke={`url(#${id}-bottom-limb-fade)`} strokeWidth="8" strokeOpacity="1"/>
      {used !== null && <circle className="qp-core-progress" data-testid="pulse-progress" cx="180" cy="160" r="129" pathLength="100" fill="none" stroke={`url(#${id}-progress-arc)`} strokeWidth="8" strokeLinecap={used === 0 ? 'butt' : 'round'} strokeDasharray={`${Math.min(100, used)} 100`} transform="rotate(-90 180 160)" filter={`url(#${id}-glow)`}/>}
      {used !== null && <g className="qp-core-spatial-progress" fill="none" strokeWidth="8" mask={`url(#${id}-ring-used)`}>
        <path d="M180 34 A126 126 0 0 1 306 160" stroke={`url(#${id}-ring-tr)`}/>
        <path d="M306 160 A126 126 0 0 1 180 286" stroke={`url(#${id}-ring-br)`}/>
        <path d="M180 286 A126 126 0 0 1 54 160" stroke={`url(#${id}-ring-bl)`}/>
        <path d="M54 160 A126 126 0 0 1 180 34" stroke="#26dcff"/>
      </g>}
    </svg>
    <div className="qp-pulse-label"><strong style={{ '--qp-pulse-value-scale': used === null ? 1 : Math.min(1, 5 / (String(used).length + 1)) } as CSSProperties}>{used === null ? '—' : <>{used}<span className="qp-pulse-percent">%</span></>}</strong><span className="qp-pulse-state">{t(quota?.window === 'monthly' ? 'redesign.monthlyUsed' : 'redesign.quotaUsed')}</span><span>{tokenTotal} {t('redesign.tokens')} · {period}</span></div>
    <div className="qp-pulse-runway" data-testid="pulse-runway" data-projected-at={projectedAt ?? undefined} data-reset-at={resetAt ?? undefined}>
      <span>{t('redesign.runwayShort')} <strong title={exact(projectedAt)}>{duration(projectedAt)}</strong></span>
      <span>{t('redesign.resetShort')} <strong title={exact(resetAt)}>{duration(resetAt)}</strong></span>
    </div>
  </div>;
}

function emptyHarnessNode(key: string): RuntimeGraph['nodes']['harness'][number] {
  return { key, tokens: 0, sessions: 0, records: 0, callRecords: 0, aggregateRecords: 0, reportedCost: 0, apiValue: 0, unknownCostRecords: 0,
    inputTokens: 0, cachedInputTokens: 0, cacheWriteTokens: 0, cacheSavingKnownUsd: 0, cacheSavingKnownCalls: 0,
    nativeCalls: 0, computedCalls: 0, estimatedCalls: 0, unknownCalls: 0, lastActivityAt: null, activeSessions: 0 };
}

function RuntimeMap({ pending, status, motionBatch, motionEligibility, motionGraphReady = false, nodes, edges, recordCount, now, activityWindowMs, t, language, harnessVendors, enabledHarnesses, onInspect, projects, selectedProject, onProjectChange }: { pending?: OverviewInitialState; status?: 'refreshing' | 'stale'; motionBatch?: RuntimeMotionBatch; motionEligibility?: RuntimeMotionEligibility; motionGraphReady?: boolean; nodes: RuntimeGraph['nodes']; edges: RuntimeGraph['edges']; recordCount: number; now: number; activityWindowMs: number; harnessVendors: Readonly<Record<string, string>>; enabledHarnesses?: readonly string[]; t: Translate; language: 'en' | 'th'; onInspect: (dimension: Dimension, key: string | null, opener?: HTMLElement | null) => void; projects?: readonly string[]; selectedProject?: string | null; onProjectChange?: (project: string | null) => void }) {
  const inspectionOpener = useRef<HTMLElement | null>(null);
  const arrowId = useId();
  const map = useRef<HTMLDivElement>(null);
  const motionRegion = useRef<HTMLElement>(null);
  const motionSignals = useRuntimeMotion(motionRegion, motionBatch, selectedProject, { nodes, edges, activityWindowMs }, motionGraphReady, motionEligibility);
  const [geometry, setGeometry] = useState<{ width: number; height: number; paths: Array<{ edge: RuntimeGraph['edges'][number]; x: number; y: number; endX: number; endY: number }> }>({ width: 1, height: 1, paths: [] });
  const modelTokens = nodes.model.reduce((total, node) => total + node.tokens, 0);
  const locale = language === 'th' ? 'th-TH' : 'en-US';
  const number = new Intl.NumberFormat(locale);
  const percent = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const harnessNodes = nodes.harness.slice();
  const knownHarnesses = new Set(harnessNodes.map(node => node.key?.trim().toLowerCase()).filter((key): key is string => Boolean(key)));
  for (const harness of enabledHarnesses ?? []) {
    const key = harness.trim();
    const normalized = key.toLowerCase();
    if (normalized && !knownHarnesses.has(normalized)) {
      harnessNodes.push(emptyHarnessNode(key));
      knownHarnesses.add(normalized);
    }
  }
  const columns = dimensions.map(dimension => (dimension === 'harness' ? harnessNodes : nodes[dimension]).slice(0, 8));
  const columnTokenTotals = dimensions.slice(0, 3).map(dimension => nodes[dimension].reduce((total, node) => total + node.tokens, 0));
  const maxRows = Math.max(1, ...columns.map(column => column.length));
  const height = maxRows * 43;
  const singleProject = columns[0].length === 1 && maxRows >= 3;
  const flowPaths = dimensions.slice(0, 3).flatMap((_, column) => geometry.paths
    .filter(path => path.edge.column === column && runtimeActivityState(path.edge.lastActivityAt, now, activityWindowMs) === 'active')
    .sort((a, b) => b.edge.tokens - a.edge.tokens || JSON.stringify([a.edge.from, a.edge.to]).localeCompare(JSON.stringify([b.edge.from, b.edge.to])))
    .slice(0, 2)
    .map(({ edge, x, y, endX, endY }) => {
      const bend = (endX - x) * .55, t = .58, u = 1 - t;
      return { edge, path: `M ${x} ${y} C ${x + bend} ${y}, ${endX - bend} ${endY}, ${endX} ${endY}`, x: u ** 3 * x + 3 * u ** 2 * t * (x + bend) + 3 * u * t ** 2 * (endX - bend) + t ** 3 * endX,
        y: u ** 3 * y + 3 * u ** 2 * t * y + 3 * u * t ** 2 * endY + t ** 3 * endY };
    }));
  const featuredFlowEdges = new Set(flowPaths.map(({ edge }) => JSON.stringify([edge.column, edge.from, edge.to])));
  const projectFilter = onProjectChange && (projects?.length ?? 0) > 1 && <label className="qp-runtime-project"><span className="qp-visually-hidden">{t('redesign.runtimeProject')}</span><select aria-label={t('redesign.runtimeProject')} value={selectedProject == null ? '' : JSON.stringify(selectedProject)} onChange={event => onProjectChange(event.currentTarget.value === '' ? null : JSON.parse(event.currentTarget.value))}><option value="">{t('redesign.allProjects')}</option>{projects!.map(project => <option key={project} value={JSON.stringify(project)}>{project === '' ? t('redesign.emptyIdentity') : project}</option>)}</select></label>;
  useLayoutEffect(() => {
    const element = map.current;
    if (!element) { setGeometry(previous => previous.paths.length ? { width: 1, height: 1, paths: [] } : previous); return; }
    const svg = element.querySelector<SVGSVGElement>('.qp-map-edges')!;
    const measure = () => {
      const viewport = svg.getBoundingClientRect();
      if (!viewport.width || !viewport.height) return;
      const bounds = new Map(Array.from(element.querySelectorAll<HTMLElement>('.qp-map-node'), node => [`${node.dataset.dimension}:${node.dataset.key}`, node.getBoundingClientRect()]));
      const paths = edges.flatMap(edge => {
        const from = bounds.get(`${dimensions[edge.column]}:${JSON.stringify(edge.from)}`);
        const to = bounds.get(`${dimensions[edge.column + 1]}:${JSON.stringify(edge.to)}`);
        return from && to ? [{ edge, x: from.right - viewport.left, y: from.top + from.height / 2 - viewport.top, endX: to.left - viewport.left, endY: to.top + to.height / 2 - viewport.top }] : [];
      });
      const next = { width: viewport.width, height: viewport.height, paths };
      setGeometry(previous => JSON.stringify(previous) === JSON.stringify(next) ? previous : next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element); observer.observe(svg);
    element.querySelectorAll('.qp-map-node').forEach(node => observer.observe(node));
    return () => observer.disconnect();
  }, [nodes, edges, recordCount, height, singleProject, pending?.kind]);
  return <section ref={motionRegion} data-observation-batch={motionBatch?.serial} className="qp-panel qp-runtime" id="runtime" onClickCapture={event => {
    const button = event.target instanceof Element ? event.target.closest<HTMLElement>('button') : null;
    if (button?.matches('.qp-map-node,.qp-runtime-nodes button')) inspectionOpener.current = button;
  }} aria-busy={pending?.kind === 'loading' || status === 'refreshing'} data-runtime-state={pending?.kind ?? status ?? 'ready'}>
    <div className="qp-section-heading">
      <div className="qp-runtime-heading-main">
        <h2><GitBranch size={18} className="qp-overview-reference-fallback" aria-hidden="true"/><OverviewHeadingReferenceMark kind="runtime"/><span className="qp-overview-heading-title">{t('redesign.liveRuntimeMap')}</span></h2>
        <p>{t('redesign.connections')}</p>
        {(projectFilter || (!pending && recordCount > 0)) && <details className="qp-runtime-options">
          <summary aria-label={t('redesign.mapOptions')} title={t('redesign.mapOptions')}><SlidersHorizontal size={14} aria-hidden="true"/></summary>
          <div className="qp-runtime-options-panel">
            {projectFilter}
            {!pending && recordCount > 0 && <RuntimeData nodes={nodes} edges={edges} recordCount={recordCount} language={language} t={t} onInspect={(dimension, key) => onInspect(dimension, key, inspectionOpener.current)}/>}
          </div>
        </details>}
      </div>
      <div className="qp-runtime-controls">
        <span className="qp-runtime-legend"><i aria-hidden="true"/>{t('redesign.tokenFlow')}</span>
        <span className="qp-runtime-activity-legend" title={t('redesign.runtimeActivityNote')} aria-label={`${t('redesign.runtimeActivityActive')}, ${t('redesign.runtimeActivityIdle')}. ${t('redesign.runtimeActivityNote')}`}>
          <span data-state="active"><i aria-hidden="true"/>{t('redesign.runtimeActivityActive')}</span>
          <span data-state="idle"><i aria-hidden="true"/>{t('redesign.runtimeActivityIdle')}</span>
        </span>
      </div>
    </div>

    {status && <p className="qp-footnote" role="status">{t('redesign.staleSnapshot')}</p>}
    {pending ? <InitialRegion id="runtime-project" label={t('redesign.liveRuntimeMap')} state={pending} heading={<span className="qp-visually-hidden">{t('redesign.liveRuntimeMap')}</span>} className="qp-runtime-pending" status slots={5}/> : recordCount === 0 ? <p>{t('redesign.empty')}</p> : <div className="qp-map-scroll" tabIndex={0} aria-label={t('redesign.runtime')}>
      <div ref={map} className="qp-map" data-single-project={singleProject} style={{ height: height + 24 }}>
        <svg className="qp-map-edges" style={{ '--qp-native-flow-marker': `url(#${arrowId}-native)` } as CSSProperties} viewBox={`0 0 ${geometry.width} ${geometry.height}`} preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <marker id={arrowId} viewBox="0 0 8 8" refX="8" refY="4" markerWidth="5" markerHeight="5" orient="auto" markerUnits="strokeWidth"><polygon points="0,0 8,4 0,8 2,4" fill="context-stroke"/></marker>
            <marker id={`${arrowId}-native`} viewBox="0 0 8 8" refX="8" refY="4" markerWidth="12" markerHeight="12" orient="auto" markerUnits="userSpaceOnUse">
              <polyline points="1,1 8,4 1,7" fill="none" stroke="context-stroke" strokeWidth="1.1" strokeLinejoin="round" strokeLinecap="round"/>
            </marker>
          </defs>
          {geometry.paths.map(({ edge, x, y, endX, endY }) => {
            const bend = (endX - x) * .55;
            const total = columnTokenTotals[edge.column] ?? 0;
            const strokeWidth = total > 0 ? Math.max(1.2, Math.min(4.4, 1.2 + edge.tokens / total * 6)) : 1.2;
            // The native reference uses thin filaments. Keep token share ordered while
            // retaining the original width as the light/compact/legacy fallback.
            const flowShare = total > 0 ? Math.max(0, Math.min(1, edge.tokens / total)) : 0;
            const referenceFlowStyle = { '--qp-reference-flow-width': `${(.7 + 1.15 * Math.sqrt(flowShare)).toFixed(3)}px` } as CSSProperties;
            const activityState = runtimeActivityState(edge.lastActivityAt, now, activityWindowMs);
            const identity = JSON.stringify([edge.column, edge.from, edge.to]);
            return <path data-column={edge.column} data-from={JSON.stringify(edge.from)} data-to={JSON.stringify(edge.to)} data-tokens={edge.tokens} data-last-activity-at={edge.lastActivityAt ?? undefined} data-active-sessions={edge.activeSessions} data-activity-state={activityState} data-flow-priority={featuredFlowEdges.has(identity) ? 'primary' : 'secondary'} key={identity} d={`M ${x} ${y} C ${x + bend} ${y}, ${endX - bend} ${endY}, ${endX} ${endY}`} fill="none" stroke="currentColor" strokeWidth={strokeWidth} style={referenceFlowStyle} markerEnd={`url(#${arrowId})`}/>;
          })}
          {motionSignals.flatMap(signal => {
            if (signal.kind !== 'edge') return [];
            const route = geometry.paths.find(p => p.edge.column === signal.column && p.edge.from === signal.from && p.edge.to === signal.to);
            if (!route) return [];
            const { edge, x, y, endX, endY } = route;
            const bend = (endX - x) * .55;
            const path = `M ${x} ${y} C ${x + bend} ${y}, ${endX - bend} ${endY}, ${endX} ${endY}`;
            return [<circle className="qp-map-flow-dot" data-event-id={signal.eventId} data-source-id={signal.sourceId} data-column={edge.column} data-from={JSON.stringify(edge.from)} data-to={JSON.stringify(edge.to)} data-tokens={edge.tokens} data-motion-state={signal.presentation === 'moving' ? 'running' : 'static'} key={JSON.stringify([signal.sourceId, signal.eventId])} cx={signal.presentation === 'moving' ? 0 : (x + endX) / 2} cy={signal.presentation === 'moving' ? 0 : (y + endY) / 2} r="2.8">{signal.presentation === 'moving' && <animateMotion ref={beginObservedMotion} begin="indefinite" path={path} dur=".7s" repeatCount="1"/>}</circle>];
          })}
        </svg>
        {dimensions.map((dimension, index) => <div className="qp-map-column" data-dimension={dimension} key={dimension}>
          <h3>{singleProject && dimension === 'project' ? <span className="qp-visually-hidden">{t(runtimeHeadingKeys.project)}</span> : t(runtimeHeadingKeys[dimension])}</h3>
          {columns[index].map(node => {
            const label = runtimeNodeLabel(dimension, node.key, node.key ?? t(dimension === 'project' ? 'redesign.unassigned' : 'redesign.unknownValue'));
            const share = dimension === 'model' && modelTokens > 0 ? node.tokens / modelTokens * 100 : null;
            const activityState = runtimeActivityState(node.lastActivityAt, now, activityWindowMs);
            const activityKey = activityState === 'active' ? 'redesign.runtimeActivityActive' : activityState === 'idle' ? 'redesign.runtimeActivityIdle' : 'redesign.runtimeActivityUnknown';
            const activityLabel = t(activityKey);
            const activeSessions = typeof node.activeSessions === 'number' && Number.isFinite(node.activeSessions) ? node.activeSessions : null;
            const usesActiveSessions = (dimension === 'project' || dimension === 'harness') && activeSessions !== null;
            const sessionValue = usesActiveSessions ? activeSessions : node.sessions;
            const sessionLabel = usesActiveSessions ? 'redesign.runtimeNodeActiveSessions' : 'redesign.runtimeNodeSessions';
            const exact = `${label} · ${number.format(node.tokens)} ${t('redesign.tokens')} · ${number.format(sessionValue)} ${t(sessionLabel)}${dimension === 'provider' ? ` · ${activityLabel}. ${t('redesign.runtimeActivityNote')}` : ''}`;
            const nodeStyle = dimension === 'project' && singleProject ? { height: 80, marginTop: Math.max(0, (Math.min(4, maxRows) * 43 - 80) / 2 - 8) } : undefined;
            return <button className="qp-map-node" data-runtime-inspector-key={runtimeInspectorKey(dimension, node.key)} data-motion-event-id={motionSignals.find(signal => signal.kind === 'node' && signal.dimension === dimension && signal.key === node.key)?.eventId} data-motion-highlight={motionSignals.some(signal => signal.kind === 'node' && signal.dimension === dimension && signal.key === node.key) ? 'aggregate' : undefined} style={nodeStyle} data-dimension={dimension} data-runtime-name={node.key?.trim().toLowerCase() ?? undefined} data-key={JSON.stringify(node.key)} data-tokens={node.tokens} data-sessions={node.sessions} data-active-sessions={activeSessions ?? undefined} data-last-activity-at={node.lastActivityAt ?? undefined} data-activity-state={activityState} data-total={dimension === 'model' ? modelTokens : undefined} key={JSON.stringify(node.key)} title={exact} aria-label={share === null ? exact : `${exact} · ${percent.format(share)}%`} onClick={event => onInspect(dimension, node.key, event.currentTarget)}><span className="qp-node-icon" data-model-vendor={dimension === 'model' && node.key ? node.vendor : undefined} aria-hidden="true">{dimension === 'harness' ? <HarnessIcon harness={node.key ?? ''} vendor={harnessVendors[node.key ?? '']} label={node.key ?? undefined}/> : dimension === 'provider' ? <ProviderMark vendor={node.key ?? 'unknown'}/> : dimension === 'project' ? <Folder size={15}/> : <ModelMark node={node} size={15}/>}</span><span className="qp-node-label">{dimension === 'project' && singleProject && <small className="qp-node-kicker">{language === 'th' ? 'โปรเจกต์' : 'Project'}</small>}<span className="qp-node-label-main">{label}</span>{dimension === 'provider' ? <small className="qp-node-activity" data-testid="runtime-node-activity" data-state={activityState} title={t('redesign.runtimeActivityNote')}><i aria-hidden="true"/>{activityLabel}</small> : dimension !== 'model' && <small className="qp-node-meta" data-testid="runtime-node-sessions">{number.format(sessionValue)} {t(sessionLabel)}</small>}</span>{dimension === 'model' ? <span className="qp-node-share"><span className="qp-node-track" aria-hidden="true"><span style={{ width: `${share ?? 0}%` }}/></span><small>{share === null ? '—' : `${percent.format(share)}%`}</small></span> : null}</button>;
          })}
        </div>)}
      </div>
    </div>}
    {!pending && dimensions.some(dimension => nodes[dimension].length > 8) && <p className="qp-footnote">{t('redesign.topNodes')}</p>}
  </section>;
}

function QuotaRunway({ quota: currentQuota, availableQuotas, now: clock, t, language, preview, history, historyError }: { quota: QuotaWindow | undefined; availableQuotas: readonly QuotaWindow[]; now: number; t: Translate; language: 'en' | 'th'; preview: boolean; history?: QuotaHistoryResponse | null; historyError?: boolean }) {
  const [historyOpen, setHistoryOpen] = useState(false);
  const region = useRef<HTMLElement>(null);
  const priorQuotaId = useRef<string>();
  const staleAfterMs = preview ? 300000 : 3600000;
  // Automatic default selection excludes stale windows. Retain only the exact
  // still-present prior reader for this Runway; the core keeps its fresh default.
  const priorQuota = !currentQuota ? availableQuotas.find(item => item.id === priorQuotaId.current) : undefined;
  const priorState = runwayState(priorQuota, clock, staleAfterMs);
  const selected = currentQuota ?? (priorState.status === 'unavailable' && priorState.reason === 'stale' ? priorQuota : undefined);
  const presentation = useRunwayMotion(region, selected, clock, staleAfterMs);
  useLayoutEffect(() => {
    if (presentation.kind === 'fresh') priorQuotaId.current = presentation.display.quota.id;
    else if (presentation.kind === 'unavailable') priorQuotaId.current = undefined;
  }, [presentation]);
  const stale = presentation.kind === 'stale';
  const quota = presentation.kind === 'unavailable' ? selected : presentation.display.quota;
  const now = presentation.kind === 'unavailable' ? clock : presentation.display.at;
  const runway = presentation.kind === 'unavailable' ? { status: 'unavailable' as const, reason: presentation.reason } : presentation.display.runway;
  const date = (value: number) => new Intl.DateTimeFormat(language === 'th' ? 'th-TH' : 'en-US', { dateStyle: 'short', timeStyle: 'short' }).format(value);
  const duration = (value: number) => value - now < 60_000 ? '<1m' : countdown(value, now);
  const reason = runway.status === 'unavailable' ? ({ noQuota: 'redesign.runwayNoQuota', stale: 'redesign.runwayStale', noReset: 'redesign.runwayNoReset', reset: 'redesign.runwayReset', unknown: 'redesign.runwayUnknown' } as const)[runway.reason] : null;
  const forecast = runway.status === 'ready' ? runway.projectedBeforeReset && runway.projectedFullAt !== null
    ? `${t('redesign.projected')} ${date(runway.projectedFullAt)} · ${t('redesign.beforeReset')}`
    : runway.projectedFullAt !== null ? t('redesign.afterReset')
      : t(runway.forecastStatus === 'flat' ? 'redesign.forecastFlat' : runway.forecastStatus === 'reset' ? 'redesign.forecastReset' : 'redesign.forecastInsufficient') : null;
  const timeBeforeReset = runway.status === 'ready' && runway.projectedBeforeReset && runway.projectedFullAt !== null
    ? quotaDuration(now + quota!.resetAt - runway.projectedFullAt, now, t('redesign.unknownValue')) : null;
  const consequence = timeBeforeReset !== null
    ? `${t('redesign.runwayHitLimitLead')} ${timeBeforeReset} ${t('redesign.beforeReset')}${language === 'th' ? '' : '.'}`
    : runway.status === 'ready' && runway.projectedFullAt !== null
      ? t('redesign.runwayAfterReset') : forecast;
  const marker = presentation.kind === 'unavailable' ? null : presentation.display.marker;
  return <section ref={region} className="qp-panel qp-runway" data-testid="quota-runway" data-state={presentation.kind} data-stale={stale || undefined}>
    <div className="qp-runway-heading"><h2><CircleGauge size={18}/><span className="qp-overview-heading-title">{t('redesign.runway')}</span></h2><span className="qp-runway-subtitle">{t('redesign.runwaySubtitle')}</span>{!preview && <details className="qp-quota-history" data-testid="quota-history" onToggle={event => setHistoryOpen(event.currentTarget.open)}>
      <summary aria-label={t('redesign.observedHistory')} title={t('redesign.observedHistory')}><History size={14}/></summary>
      <div className="qp-quota-history-panel">
        {historyError && history?.reader && <p role="status" className="qp-footnote">{t('redesign.historyUnavailable')}</p>}
        {history?.reader && history.segments.length > 0 ? <>
          {historyOpen && <QuotaChart history={history} t={t} language={language} title={t('redesign.observedHistory')}/>}
          <p className="qp-footnote">{history.reader.origin} · {history.segments.length} {t('redesign.resetPeriods')} · {history.segments.reduce((sum, segment) => sum + segment.samples.length, 0)} {t('redesign.readings')}</p>
        </> : <p className="qp-footnote">{historyError ? t('redesign.historyUnavailable') : history || !quota ? t('redesign.noHistory') : t('redesign.historyLoading')}</p>}
      </div>
    </details>}<span className="qp-runway-owner">{quota ? `${quota.owner} · ${quotaWindowLabel(quota.window, t)}` : t('redesign.unavailable')}</span></div>
    {stale && <p className="qp-runway-message" role="status">{t('redesign.runwayFrozen')} <time dateTime={new Date(now).toISOString()}>{date(now)}</time></p>}
    {runway.status === 'unavailable' ? <p className="qp-runway-message" role="status">{t(reason!)}</p> : <>
      <div className="qp-runway-labels">
        <span>{t(stale ? 'redesign.runwaySnapshot' : 'redesign.now')}<time dateTime={new Date(now).toISOString()}>{date(now)}</time></span>
        <span data-risk={marker !== null ? 'warning' : undefined}>{t('redesign.projected')}{runway.projectedFullAt !== null ? <time dateTime={new Date(runway.projectedFullAt).toISOString()}>{date(runway.projectedFullAt)}</time> : <small>{t('redesign.unknownValue')}</small>}</span>
        <span>{t('redesign.resetShort')} ({quota!.window})<time dateTime={new Date(quota!.resetAt).toISOString()}>{date(quota!.resetAt)}</time></span>
      </div>
      <div className="qp-runway-track" role="img" aria-label={`${t(stale ? 'redesign.runwaySnapshot' : 'redesign.now')} ${date(now)} · ${forecast} · ${t('redesign.resetShort')} ${date(quota!.resetAt)}`} data-now={now} data-reset-at={quota!.resetAt} data-projected-at={runway.projectedFullAt ?? undefined}>
        <span className="qp-runway-fill" style={{ width: `${marker ?? 100}%` }}/>
        {marker !== null && <span className="qp-runway-risk" style={{ left: `${marker}%` }}/>}<span className="qp-runway-now"/>
        {marker !== null && <span className="qp-runway-marker" style={{ left: `${marker}%` }}/>}<span className="qp-runway-reset"/>
      </div>
      <div className="qp-runway-outcome"><strong>{runway.projectedFullAt !== null ? `${duration(runway.projectedFullAt)} ${t('redesign.remaining')}` : '—'}</strong><span data-testid="quota-runway-consequence" data-risk={marker !== null ? 'warning' : undefined}>{consequence}</span><strong>{t('redesign.resetIn')} {duration(quota!.resetAt)}</strong></div>
    </>}
  </section>;
}

export function Overview({ initialState, quickStatsScope, runwayScopeKey, records = [], graph, runtimeGraph, runtimeGraphPending, runtimeGraphStatus, runtimeMotion, runtimeMotionEligibility, runtimeMotionGraphReady, quotas, quotaAccountStates, now, t, language, onLanguage, theme: themeProp, onTheme, preview = false, currency = 'USD', rate = 1, onQuotaSelect, quotaHistory, quotaHistoryError, metricUsage, metricComparison, recent, activityTrend, period, periodControl, selectedQuotaId, harnessVendors = {}, runtimeHarnesses, historyHref = '#history?range=today', runtimeProjects, selectedRuntimeProject, onRuntimeProjectChange }: OverviewProps) {
  const [localTheme, setLocalTheme] = useState<'dark' | 'light'>('dark');
  const theme = themeProp ?? localTheme;
  const [quotaId, setQuotaId] = useState<string | null>(null);
  const [selection, setSelection] = useState<RuntimeInspectorSelection | null>(null);
  const inspectionSerial = useRef(0);
  const inspectionOpener = useRef<HTMLElement | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const shell = useRef<HTMLDivElement>(null);
  const [pulseVisible, setPulseVisible] = useState(false);
  const recentRuntime = useRuntimeActivity(runtimeMotion?.rows, graph?.activityWindowMs ?? RUNTIME_ACTIVITY_WINDOW_MS, pulseVisible);
  const quotaKey = selectedQuotaId !== undefined ? selectedQuotaId : quotaId;
  const quota = (quotaKey && quotas.find(item => item.id === quotaKey)) || defaultQuota(quotas, now, preview ? 300000 : 3600000);
  const totals = graph?.totals ?? { ...summarize(records), records: records.length };
  const nodes: RuntimeGraph['nodes'] = graph?.nodes ?? Object.fromEntries(dimensions.map(dimension => [dimension, groupUsage(records, dimension)])) as RuntimeGraph['nodes'];
  const edges = graph?.edges ?? runtimeEdges(records);
  const runtimeTotals = runtimeGraph?.totals ?? totals;
  const runtimeNodes = runtimeGraph?.nodes ?? nodes;
  const runtimeEdgesForMap = runtimeGraph?.edges ?? edges;
  const models = nodes.model;
  const quotaGroups = new Map<string, QuotaWindow[]>();
  for (const item of quotas) {
    const key = item.ownerKey ?? JSON.stringify([item.provider, item.owner]);
    const group = quotaGroups.get(key) ?? []; group.push(item); quotaGroups.set(key, group);
  }
  const inspectionContext = runtimeInspectorContext(runwayScopeKey ?? runtimeMotion?.scopeKey ?? 'preview', selectedRuntimeProject);
  const inspectionAvailable = !initialState && !runtimeGraphPending;
  const currentSelection = currentRuntimeInspection(selection, inspectionContext, inspectionAvailable);
  const detail: UsageNode | null = currentSelection ? runtimeNodes[currentSelection.dimension].find(node => node.key === currentSelection.key)
    ?? (currentSelection.dimension === 'harness' && currentSelection.key !== null && runtimeHarnesses?.includes(currentSelection.key) ? emptyHarnessNode(currentSelection.key) : null) : null;
  const inspect = (dimension: Dimension, key: string | null, opener?: HTMLElement | null) => {
    if (!inspectionAvailable) return;
    inspectionOpener.current = opener ?? null;
    opener?.setAttribute('data-runtime-inspector-key', runtimeInspectorKey(dimension, key));
    setSelection({ dimension, key, contextKey: inspectionContext, serial: ++inspectionSerial.current });
  };
  const restoreInspectionFocus = () => {
    const fallback = shell.current?.querySelector<HTMLElement>('#runtime .qp-runtime-options>summary') ?? shell.current?.querySelector<HTMLElement>('main') ?? null;
    restoreRuntimeInspectorFocus(selection?.contextKey === inspectionContext ? inspectionOpener.current : null, fallback, dialog.current);
  };
  const number = (value: number) => new Intl.NumberFormat(language === 'th' ? 'th-TH' : 'en-US', { maximumFractionDigits: 0 }).format(value);
  const quotaClock = new Intl.DateTimeFormat(language === 'th' ? 'th-TH' : 'en-US', { dateStyle: 'medium', timeStyle: 'short' });
  const compactNumber = (value: number) => new Intl.NumberFormat(language === 'th' ? 'th-TH' : 'en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(value);
  const totalActivityRate = activityTokensPerMinute(activityTrend);
  const money = (value: number) => new Intl.NumberFormat(language === 'th' ? 'th-TH' : 'en-US', { style: 'currency', currency }).format(currency === 'THB' ? value * rate : value);
  const coverage = graph?.totals;
  const prices = coverage ? { native: coverage.nativeCalls, api: coverage.computedCalls + coverage.estimatedCalls, total: coverage.nativeCalls + coverage.computedCalls + coverage.estimatedCalls + coverage.unknownCalls } : recordCostCoverage(records);
  const inputTotal = coverage ? coverage.inputTokens + coverage.cachedInputTokens + coverage.cacheWriteTokens : 0;
  const cacheShare = inputTotal > 0 && coverage ? coverage.cachedInputTokens / inputTotal * 100 : null;
  const cacheSavings = coverage && coverage.cacheSavingKnownCalls > 0 ? coverage.cacheSavingKnownUsd : null;
  const cachePricingCoverage = coverage && prices.total > 0
    ? `${number(coverage.cacheSavingKnownCalls)} / ${number(prices.total)} ${t('redesign.knownCalls')}`
    : t('redesign.noCachePrice');
  const tokenPeriodChange = metricComparison
    ? relativeChangePercent(metricComparison.current.total_tokens, metricComparison.previous.total_tokens) : null;
  const previousCacheShare = metricComparison ? cacheSharePercent(metricComparison.previous) : null;
  const cacheShareChange = percentagePointChange(cacheShare, previousCacheShare);
  const metricPace = metricUsage ? averageDailyTokenPace(metricUsage.totals.total_tokens, metricUsage.range.from, metricUsage.range.to) : null;
  const metricTokenSeries = metricUsage ? metricTrendSeries(metricUsage.timeline, metricUsage.range, 'total_tokens') : [];
  const metricCostSeries = metricUsage ? metricTrendSeries(metricUsage.timeline, metricUsage.range, 'cost_usd') : [];
  const metricCacheSeries = metricUsage ? cacheShareTrendSeries(metricUsage.timeline, metricUsage.range) : [];
  const quotaReading = quota ? quotaState(quota, now, preview ? 300000 : 3600000) : null;
  const runway = runwayState(quota, now, preview ? 300000 : 3600000);
  const projectionMessage = runway.status !== 'ready' || runway.projectedFullAt === null
    ? null
    : runway.projectedBeforeReset
      ? `${t('redesign.coreProjectionLead')} ${quotaDuration(runway.projectedFullAt, now, t('redesign.unknownValue'))} ${t('redesign.beforeReset')}${language === 'th' ? '' : '.'}`
      : t('redesign.coreProjectionAfterReset');
  const quotaPercent = quotaReading && !quotaReading.stale && quotaReading.remaining !== null ? quota?.usedPercent ?? null : null;
  const measuredPace = supportedForecastPace(quota?.forecastStatus, quota?.burnPercentPerHour);
  const safePace = runway.status === 'ready' ? runway.safePace : null;
  const paceVsSafe = paceAboveSafePercent(measuredPace, safePace);
  const pricingState = prices.total === 0 ? 'unavailable' : prices.native + prices.api === prices.total ? 'complete' : 'partial';
  const recommendation = recommendationKind({
    stale: !quotaReading || quotaReading.stale,
    projectedBeforeReset: runway.status === 'ready' && runway.projectedBeforeReset,
    risk: quotaReading?.risk ?? 'unknown',
    cacheShare,
    pricingState,
  });
  const recommendationAction = ({
    'fresh-reading': 'redesign.insightActionFresh',
    'reduce-load': 'redesign.insightActionReduce',
    'slow-down': 'redesign.insightActionSlow',
    'use-cache': 'redesign.insightActionCache',
    'check-pricing': 'redesign.insightActionPricing',
    monitor: 'redesign.insightActionMonitor',
  } as const)[recommendation];
  const recommendationText = ({
    'fresh-reading': 'redesign.insightFreshReading',
    'reduce-load': 'redesign.insightReduceLoad',
    'slow-down': 'redesign.insightSlowDown',
    'use-cache': 'redesign.insightUseCache',
    'check-pricing': 'redesign.insightCheckPricing',
    monitor: 'redesign.insightMonitor',
  } as const)[recommendation];
  const signedPercent = (value: number | null) => value === null ? '—' : `${new Intl.NumberFormat(language === 'th' ? 'th-TH' : 'en-US', { maximumFractionDigits: 0, signDisplay: 'always' }).format(value)}%`;
  const signedPoints = (value: number | null) => value === null ? null : `${value > 0 ? '↑' : value < 0 ? '↓' : '→'}${number(Math.abs(value))} ${t('redesign.percentagePointsShort')}`;
  const decimalNumber = (value: number | null) => value === null ? '—' : new Intl.NumberFormat(language === 'th' ? 'th-TH' : 'en-US', { maximumFractionDigits: 2 }).format(value);
  const knownCost = totals.reportedCost + totals.apiValue;
  const metricTrendLabel = `${t('redesign.metricTrend')} · ${period ?? t('redesign.allTime')}`;
  const costSupport = `${t('redesign.nativeShort')} ${money(totals.reportedCost)} · ${t('redesign.apiShort')} ${money(totals.apiValue)}`;
  const cacheSupport = cacheShare === null ? t('redesign.noInput') : `${compactNumber(coverage!.cachedInputTokens)} / ${compactNumber(inputTotal)}`;
  const cacheMetricSupport = `${cacheShare === null ? t('redesign.noInput') : `${number(cacheShare)}% ${t('redesign.cacheShare')}`} · ${cachePricingCoverage}`;
  const cacheMetricShareText = cacheShare === null ? t('redesign.noInput') : `${number(cacheShare)}% ${t('redesign.cacheReadsShort')}`;
  const cacheMetricPricingText = coverage && prices.total > 0
    ? `${number(coverage.cacheSavingKnownCalls)} / ${number(prices.total)} ${t('redesign.cachePriceShort')}`
    : t('redesign.noCachePrice');
  const cacheMetricTrendLabel = `${t('redesign.cacheShare')} · ${metricTrendLabel}`;
  const cacheInsightSupport = `${cacheSupport} · ${coverage && coverage.cacheSavingKnownCalls > 0
    ? `${money(coverage.cacheSavingKnownUsd)} · ${number(coverage.cacheSavingKnownCalls)} ${t('redesign.knownCalls')}`
    : t('redesign.noCachePrice')}`;
  const activities: readonly ActivityItem[] = recent ?? records.slice(0, 4).map((record, index) => ({ id: record.id, timestamp: now - index * 60_000, harness: record.harness, provider: record.provider, model: record.model, tokens: record.tokens, grain: record.grain === 'call' ? 'call' : 'session_aggregate', sessionKey: null }));
  useEffect(() => {
    if (currentSelection && detail && !dialog.current?.open) dialog.current?.showModal();
  }, [selection?.serial, inspectionContext, inspectionAvailable, !!detail]);
  useLayoutEffect(() => {
    if (selection && (!currentSelection || !detail)) { dialog.current?.close(); setSelection(null); }
  }, [selection, currentSelection, detail]);
  useRuntimeInspectorMotion(inspectionOpener, dialog, inspectionContext,
    currentSelection && detail ? runtimeInspectorKey(currentSelection.dimension, currentSelection.key) : null,
    inspectionSerial.current, inspectionAvailable && runtimeGraphStatus !== 'stale',
    inspectionAvailable && !runtimeGraphStatus && runtimeMotionGraphReady !== false);
  useEffect(() => {
    const node = shell.current;
    if (!node) return;
    let intersecting = false;
    const update = () => { const visible = !dashboardHidden() && intersecting; node.dataset.paused = String(!visible); setPulseVisible(visible); };
    const observer = new IntersectionObserver(([entry]) => { intersecting = entry.isIntersecting; update(); });
    observer.observe(node.querySelector('.qp-pulse') ?? node);
    const stopVisibility = onDashboardVisibilityChange(update);
    update();
    return () => { observer.disconnect(); stopVisibility(); };
  }, [initialState?.kind]);
  return <RedesignShell quickStatsScope={initialState ? null : quickStatsScope} active="overview" rootRef={shell} theme={theme} language={language} onLanguage={onLanguage} onTheme={() => onTheme ? onTheme() : setLocalTheme(theme === 'dark' ? 'light' : 'dark')} t={t} preview={preview} testId={preview ? 'redesign-preview' : 'production-overview'}>
        <div className="qp-page-heading"><h1>{t('redesign.title')}</h1><span className="qp-chip">{period ?? new Intl.DateTimeFormat(language === 'th' ? 'th-TH' : 'en-US', { dateStyle: 'medium' }).format(now)}</span></div>
        {initialState ? <OverviewPendingRegions state={initialState} t={t} periodControl={periodControl} historyHref={historyHref}/> : <>
        <div className="qp-hero-grid">
          <section className="qp-panel qp-hero">
            <div className="qp-section-heading"><div className="qp-hero-heading-copy"><h2><Activity size={18} className="qp-overview-reference-fallback" aria-hidden="true"/><OverviewHeadingReferenceMark kind="core"/><span className="qp-overview-heading-title">{t('redesign.core')}</span></h2><small className="qp-hero-tagline">{t('redesign.coreSubtitle')}</small></div>{periodControl ?? (period && <span className="qp-chip">{period}</span>)}</div>
            <div className="qp-core-grid"><div className="qp-metrics">
              <MetricRailItem metric="tokens" icon={<CircleGauge size={21}/>} label={t('redesign.tokenUsage')} value={compactNumber(totals.tokens)} rawValue={totals.tokens} meter={quotaPercent} meterCaption={quota ? quotaWindowLabel(quota.window, t) : t('redesign.quotaUsed')} meterLabel={quota ? `${quota.owner} · ${quotaWindowLabel(quota.window, t)} · ${t('redesign.quotaUsed')}` : t('redesign.quotaUsed')}/>
              <MetricRailItem metric="pace" icon={<Flame size={21}/>} label={t('redesign.averageTokenPace')} value={metricPace === null ? '—' : compactNumber(metricPace)} rawValue={metricPace} support={t('redesign.tokensPerDay')} trend={metricTokenSeries} trendLabel={metricTrendLabel}/>
              <MetricRailItem metric="cost" icon={<Coins size={21}/>} label={t('redesign.knownCost')} value={<CostValue amount={knownCost} priced={prices.native + prices.api} total={prices.total} money={money} t={t} unit={graph ? 'calls' : 'records'}/>} rawValue={knownCost} support={costSupport} trend={metricCostSeries} trendLabel={metricTrendLabel}/>
              <MetricRailItem metric="cache" icon={<Star size={21}/>} label={t('redesign.cacheSaving')} labelTitle={t('redesign.cacheValueNote')} value={cacheSavings === null ? '—' : money(cacheSavings)} rawValue={cacheSavings} support={cacheMetricSupport} supportText={cacheMetricShareText} supportDetail={cacheMetricPricingText} trend={metricCacheSeries} trendLabel={cacheMetricTrendLabel} scale="percent"/>
                </div><PulseCore referenceAmbient={!preview && theme === 'dark'} recentRuntime={recentRuntime} quota={quota} now={now} t={t} language={language} staleAfterMs={preview ? 300000 : 3600000} tokens={totals.tokens} period={period ?? t('redesign.allTime')}/><section className="qp-top-models" id="model-usage" tabIndex={0} aria-label={t('redesign.topModelsByTokens')}><h3>{t('redesign.topModelsByTokens')}</h3><div className="qp-top-model-list">{models.slice(0, 5).map(model => <a className="qp-model-row" key={JSON.stringify(model.key)} href={modelDrilldownHref(historyHref, model.key)}><span className="qp-model-identity"><i data-model-vendor={model.key ? model.vendor : undefined} aria-hidden="true"><ModelMark node={model} size={18}/></i><span>{model.key ?? t('redesign.unknownValue')}</span></span><strong title={number(model.tokens)}>{totals.tokens ? number(model.tokens / totals.tokens * 100) : '0'}%</strong><span className="qp-bar"><span style={{ width: `${totals.tokens ? model.tokens / totals.tokens * 100 : 0}%` }}/></span></a>)}</div></section></div>
            <div className="qp-hero-notes">
              {projectionMessage && <p className="qp-hero-projection" data-testid="pulse-projection">{projectionMessage}</p>}
              <p className="qp-footnote">{t('redesign.scope')}</p>
            </div>
          </section>
          <section className="qp-panel qp-quotas"><div className="qp-quotas-heading"><h2>{t('redesign.windows')}</h2><a className="qp-quota-manage" href="#providers">{t('redesign.manage')} <ArrowRight size={14}/></a></div>
            {quotas.length === 0 && <p className="qp-footnote">{t('redesign.unavailable')}</p>}
            {quotas.length > 0 && <div className="qp-quota-groups" tabIndex={0} aria-label={t('redesign.windows')}>
              {[...quotaGroups].map(([key, windows]) => <section className="qp-quota-group" key={key} data-owner-key={key} data-provider={windows[0].provider ?? 'unknown'} data-state={quotaAccountStates?.[key] ?? 'unknown'} aria-label={windows[0].owner}>
                <div className="qp-quota-group-heading"><h3 aria-label={windows[0].owner}><span className="qp-quota-brand" data-provider={windows[0].provider ?? 'unknown'}><SubscriptionMark framed={false} vendor={windows[0].provider ?? 'unknown'}/></span><QuotaOwnerLabel owner={windows[0].owner}/></h3><span className="qp-quota-group-status" data-state={quotaAccountStates?.[key] ?? 'unknown'}>{t(accountStateMessage(quotaAccountStates?.[key]))}</span></div>
                {windows.map(item => { const reading = quotaState(item, now, preview ? 300000 : 3600000);
                  const used = reading.remaining === null ? null : item.usedPercent;
                  const percent = used === null ? '—' : `${used}%`;
                  const knownReset = Number.isFinite(item.resetAt) && item.resetAt > 0;
                  const reset = !knownReset ? '—' : item.resetAt <= now ? t('redesign.resetPast') : item.resetAt - now < 60_000 ? '<1m' : countdown(item.resetAt, now);
                  const confirmedAt = item.confirmedAt ?? item.observedAt;
                  const knownConfirmation = Number.isFinite(confirmedAt) && confirmedAt > 0 && confirmedAt <= now;
                  const confirmationAge = knownConfirmation ? age((now - confirmedAt) / 1000) : null;
                  const confirmationDetail = `${t('redesign.providerLatestConfirmed')} · ${knownConfirmation ? quotaClock.format(confirmedAt) : t('redesign.unavailable')}`;
                  return <button className="qp-quota" key={item.id} data-owner={item.owner} data-window={item.window} data-stale={reading.stale} aria-pressed={quota?.id === item.id} aria-label={`${item.owner} · ${item.window} · ${percent} ${t('redesign.quotaUsed')} · ${t('redesign.resetIn')} ${reset} · ${t(riskLabel(reading))}`} aria-description={confirmationDetail} title={confirmationDetail} onClick={() => { setQuotaId(item.id); onQuotaSelect?.(item.id); }}>
                    <span className="qp-quota-heading"><span>{quotaWindowLabel(item.window, t)}</span>{reading.risk !== 'normal' && <span className="qp-status" data-risk={reading.risk}>{t(riskLabel(reading))}</span>}</span>
                    <span className="qp-quota-usage"><span className="qp-quota-number"><strong>{percent}</strong>{confirmationAge === null ? <small>—</small> : <time dateTime={new Date(confirmedAt).toISOString()}>{t('redesign.quotaConfirmationAge').replace('{age}', confirmationAge)}</time>}</span><span className="qp-bar"><span style={{ width: `${used === null ? 0 : Math.min(100, used)}%` }}/></span></span>
                    <span className="qp-quota-reset"><small>{t('redesign.resetIn')}</small><strong title={knownReset ? quotaClock.format(item.resetAt) : t('redesign.unavailable')}>{reset}</strong></span>
                  </button>;
                })}
              </section>)}
            </div>}
          </section>
        </div>
        <RuntimeMap pending={runtimeGraphPending} status={runtimeGraphStatus} motionBatch={runtimeMotion} motionEligibility={runtimeMotionEligibility} motionGraphReady={runtimeMotionGraphReady} nodes={runtimeNodes} edges={runtimeEdgesForMap} recordCount={runtimeTotals.records} now={runtimeGraph?.now ?? now} activityWindowMs={runtimeGraph?.activityWindowMs ?? RUNTIME_ACTIVITY_WINDOW_MS} t={t} language={language} harnessVendors={harnessVendors} enabledHarnesses={runtimeHarnesses} projects={runtimeProjects} selectedProject={selectedRuntimeProject} onProjectChange={onRuntimeProjectChange} onInspect={inspect}/>
        <div className="qp-bottom-grid">
          <QuotaRunway key={runwayScopeKey ?? JSON.stringify([quickStatsScope?.sourceId ?? null])} quota={quota} availableQuotas={quotas} now={now} t={t} language={language} preview={preview} history={quotaHistory} historyError={quotaHistoryError}/>
          <section className="qp-panel qp-insights" data-testid="usage-insights"><div className="qp-insights-heading"><h2><Sparkles size={18}/><span className="qp-overview-heading-title">{t('redesign.insights')}</span></h2><span className="qp-insights-subtitle">{t('redesign.insightsSubtitle')}</span></div>
            <div className="qp-insight-grid">
              <article className="qp-insight-card" data-insight="burn" data-state={tokenPeriodChange === null ? 'unknown' : tokenPeriodChange > 0 ? 'increase' : tokenPeriodChange < 0 ? 'decrease' : 'steady'} data-value={tokenPeriodChange ?? undefined}><i aria-hidden="true"><Flame size={18}/></i><div><header><h3>{t('redesign.tokenUsageChange')}</h3><strong>{signedPercent(tokenPeriodChange)}</strong></header><p>{tokenPeriodChange === null ? t('redesign.noComparisonBaseline') : `${t('redesign.comparedWithPrevious')} · ${period ?? t('redesign.allTime')}`}</p></div></article>
              <article className="qp-insight-card" data-insight="cache" data-state={cacheShare === null ? 'unavailable' : 'measured'} data-value={cacheShare ?? undefined}><i aria-hidden="true"><Database size={18}/></i><div><header><h3>{t('redesign.cacheEfficiency')}</h3><strong>{cacheShare === null ? '—' : `${number(cacheShare)}%`}</strong></header><p>{cacheInsightSupport}</p>{cacheShareChange !== null && <small className="qp-insight-delta" data-direction={cacheShareChange > 0 ? 'up' : cacheShareChange < 0 ? 'down' : 'steady'}>{signedPoints(cacheShareChange)}</small>}</div></article>
              <article className="qp-insight-card" data-insight="pace-comparison" data-state={paceVsSafe === null ? 'unknown' : paceVsSafe > 0 ? 'above-safe' : 'within-safe'} data-value={paceVsSafe ?? undefined}><i aria-hidden="true"><TrendingUp size={18}/></i><div><header><h3>{t('redesign.paceComparison')}</h3><strong>{signedPercent(paceVsSafe)}</strong></header><p>{measuredPace === null || safePace === null ? t('redesign.paceComparisonUnavailable') : `${t('redesign.measuredPace')} ${decimalNumber(measuredPace)} ${t('redesign.pointsPerHour')} · ${t('redesign.safePace')} ${decimalNumber(safePace)} ${t('redesign.pointsPerHour')}`}</p></div></article>
              <article className="qp-insight-card" data-insight="recommendation" data-state={recommendation} data-pricing-state={pricingState}><i aria-hidden="true"><Lightbulb size={18}/></i><div><header><h3>{t('redesign.recommendation')}</h3><strong>{t(recommendationAction)}</strong></header><p title={t(recommendationText)}>{t(recommendationText)}</p>{recommendation === 'check-pricing' && <small className="qp-insight-detail">{number(totals.unknownCostRecords)} {t('redesign.unknownCostShort')}</small>}</div></article>
            </div>
          </section>
        </div>
        <section className="qp-panel qp-activity" data-testid="recent-activity">
          <div className="qp-section-heading"><h2><Activity size={18}/><span className="qp-activity-heading-title">{t('redesign.liveActivity')}</span><small className='qp-activity-chart-label'>{t('redesign.activityWindow')}</small></h2>{!preview && <div className="qp-activity-actions"><span className="qp-activity-total" data-rate-state={totalActivityRate === null ? 'unavailable' : 'measured'}><small>{t('redesign.activityTotal')}</small><strong data-activity-total>{totalActivityRate === null ? '—' : compactNumber(totalActivityRate)} <small>{t('redesign.tokensPerMinute')}</small></strong></span><a href={historyHref}>{t('redesign.viewAllActivity')} <ArrowUpRight size={14}/></a></div>}</div>
          {activities.length === 0 ? <p className="qp-footnote">{t('redesign.noRecent')}</p> : <div className="qp-activity-list">{activities.map(item => {
            const route = `${item.provider ?? t('redesign.unknownValue')} · ${item.model ?? t('redesign.unknownValue')}`;
            const grain = t(item.grain === 'call' ? 'redesign.callRecord' : item.grain === 'session_aggregate' ? 'redesign.aggregateUpdate' : 'redesign.unknownValue');
            const time = new Intl.DateTimeFormat(language === 'th' ? 'th-TH' : 'en-US', { hour: '2-digit', minute: '2-digit' }).format(item.timestamp);
            const ratePerMinute = activityTokensPerMinute(item.trend);
            const isAggregate = item.grain === 'session_aggregate';
            const harnessName = runtimeNodeLabel('harness', item.harness, item.harness);
            const shownValue = isAggregate ? compactNumber(item.tokens) : ratePerMinute === null ? '—' : compactNumber(ratePerMinute);
            const shownUnit = isAggregate ? t('redesign.tokensObserved') : t('redesign.tokensPerMinute');
            const identityMetric = isAggregate ? `${number(item.tokens)} ${t('redesign.tokensObserved')}` : ratePerMinute === null ? t('redesign.unavailable') : `${number(ratePerMinute)} ${t('redesign.tokensPerMinute')}`;
            const identityTokens = isAggregate ? '' : ` · ${number(item.tokens)} ${t('redesign.tokens')} recorded`;
            const identity = `${harnessName} → ${route} · ${identityMetric} · ${grain} · ${time}${identityTokens}`;
            const rateState = isAggregate ? 'aggregate' : item.grain !== 'call' || ratePerMinute === null ? 'unavailable' : 'measured';
            const content = <><div className="qp-activity-path"><span className="qp-activity-identity" title={harnessName}><HarnessIcon harness={item.harness} vendor={harnessVendors[item.harness]} label={harnessName}/><b>{harnessName}</b></span><ArrowRight size={12} aria-hidden="true"/><span className="qp-activity-route" title={route}><ProviderMark vendor={item.provider ?? 'unknown'}/><span>{item.model ?? t('redesign.unknownValue')}</span></span></div><div className="qp-activity-value" data-rate-state={rateState}><strong data-rate-value={ratePerMinute ?? undefined}>{shownValue}</strong><small>{shownUnit}</small></div><div className="qp-activity-meta qp-visually-hidden"><time dateTime={new Date(item.timestamp).toISOString()}>{time}</time><small>{grain}</small></div>{!preview && <ActivityTrend item={item} language={language}/>}</>;
            return preview ? <div className="qp-activity-item" key={item.id} data-harness={item.harness.trim().toLowerCase()} title={identity}>{content}</div>
              : <a className="qp-activity-item" key={item.id} data-harness={item.harness.trim().toLowerCase()} data-record-id={item.id} data-grain={item.grain} title={identity} href={item.sessionKey !== null ? `#history?range=all&session_id=${item.sessionKey}` : '#history?range=today'} aria-label={`${identity} · ${t('redesign.openHistory')}`}>{content}</a>;
          })}</div>}
        </section>
    <dialog ref={dialog} className="qp-dialog" aria-labelledby="qp-detail-title" onClose={event => { if (!event.currentTarget.open) { restoreInspectionFocus(); setSelection(null); } }}>
      {currentSelection && detail && <>
      <div className="qp-section-heading"><h2 id="qp-detail-title">{currentSelection.key === '' ? t('redesign.emptyIdentity') : currentSelection.key ?? t(currentSelection.dimension === 'project' ? 'redesign.unassigned' : 'redesign.unknownValue')}</h2><button autoFocus onClick={() => dialog.current?.close()} aria-label={t('redesign.close')}><X/></button></div>
      <p>{t(`redesign.${currentSelection.dimension}`)}</p><div className="qp-detail-grid" data-runtime-inspector-detail={runtimeInspectorKey(currentSelection.dimension, currentSelection.key)}><Metric label={t('redesign.tokens')} value={number(detail.tokens)}/><Metric label={t('redesign.sessions')} value={number(detail.sessions)}/><Metric label={t('redesign.calls')} value={number(detail.callRecords ?? 0)}/><Metric label={t('redesign.aggregates')} value={number(detail.aggregateRecords ?? 0)}/></div>
      {runtimeGraphStatus && <p className="qp-footnote" role="status">{t('redesign.staleSnapshot')}</p>}
      <p className="qp-footnote">{t('redesign.coverage')}</p>
      </>}
    </dialog>
        </>}
  </RedesignShell>;
}

function Metric({ label, value, icon }: { label: string; value: React.ReactNode; icon?: React.ReactNode }) {
  return <div className="qp-metric" data-icon={icon ? true : undefined}>{icon && <i className="qp-metric-icon" aria-hidden="true">{icon}</i>}<span>{label}</span><strong>{value}</strong></div>;
}

function MetricTrace({ values, label, scale = 'amount' }: { values: readonly (number | null)[]; label: string; scale?: 'amount' | 'percent' }) {
  const finite = values.filter((value): value is number => value !== null && Number.isFinite(value));
  if (!finite.length) return null;
  const max = scale === 'percent' ? 100 : Math.max(1, ...finite);
  let drawing = false;
  const path = values.map((value, index) => {
    if (value === null || !Number.isFinite(value)) { drawing = false; return ''; }
    const x = values.length === 1 ? 28 : index / (values.length - 1) * 56;
    const y = 20 - Math.max(0, Math.min(max, value)) / max * 16;
    const command = drawing ? 'L' : 'M';
    // A round-capped zero-length segment shows an isolated observation across gaps.
    const isolated = !drawing && !Number.isFinite(values[index + 1]);
    drawing = true;
    return `${command}${x.toFixed(2)},${y.toFixed(2)}${isolated ? 'l0,0' : ''}`;
  }).filter(Boolean).join(' ');
  return <svg className="qp-metric-trace" viewBox="0 0 56 22" preserveAspectRatio="none" role="img" aria-label={label} data-values={values.map(value => value === null ? '' : String(value)).join(',')}><path d={path} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/></svg>;
}

function QuotaOwnerLabel({ owner }: { owner: string }) {
  const subscription = /^(.*\S)\s+(Subscription)$/i.exec(owner);
  return <span className="qp-quota-owner-copy">{subscription ? <>{subscription[1]} <small className="qp-quota-owner-type">({subscription[2]})</small></> : owner}</span>;
}

function MetricRailItem({ metric, label, labelTitle, value, rawValue, icon, support, supportText, supportDetail, trend, trendLabel, scale = 'amount', meter, meterCaption, meterLabel }: {
  metric: string; label: string; labelTitle?: string; value: ReactNode; rawValue: number | null; icon: ReactNode; support?: string; supportText?: string; supportDetail?: string;
  trend?: readonly (number | null)[]; trendLabel?: string; scale?: 'amount' | 'percent'; meter?: number | null; meterCaption?: string; meterLabel?: string;
}) {
  const hasMeter = meter != null && Number.isFinite(meter);
  const visibleMeter = hasMeter ? `${Math.round(meter)}%` : null;
  return <div className="qp-metric-rail" data-metric={metric} data-value={rawValue ?? undefined}>
    <i className="qp-metric-rail-icon" aria-hidden="true"><span className="qp-overview-metric-fallback">{icon}</span><OverviewMetricReferenceMark metric={metric}/></i>
    <div className="qp-metric-rail-copy">
      <span className="qp-metric-rail-label" title={labelTitle}>{label}</span>
      <div className="qp-metric-rail-main"><strong>{value}</strong>{trend && trendLabel && <MetricTrace values={trend} label={trendLabel} scale={scale}/>}</div>
      {hasMeter && <div className="qp-metric-meter" role="meter" aria-label={`${meterLabel ?? label} · ${visibleMeter}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={meter} data-value={meter}>
        <small aria-hidden="true"><span className="qp-metric-meter-context">{meterCaption ?? label}</span><strong>{visibleMeter}</strong></small>
        <span aria-hidden="true"><i style={{ width: `${Math.max(0, Math.min(100, meter))}%` }}/></span>
      </div>}
      {support && <small className="qp-metric-rail-support" title={support}>{supportText ?? support}</small>}
      {supportDetail && <small className="qp-metric-rail-support" title={support}>{supportDetail}</small>}
    </div>
  </div>;
}
