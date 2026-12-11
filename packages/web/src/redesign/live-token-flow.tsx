import { dashboardHidden, onDashboardVisibilityChange } from '../lib/dashboard-visibility';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { useMotionPref } from '@/lib/motion';
import { minuteFlowTransitions, playMinuteFlowTransitions, type MinuteFlowSnapshot } from './live-token-flow-motion';
import type { MessageKey } from '@/i18n/en';
import { tokens } from '@/format';
import { liveTokenFlow, liveTokenFlowArea, liveTokenFlowLatest, liveTokenFlowPath, liveTokenFlowSegments, liveTokenFlowTicks, liveTokenFlowX, liveTokenFlowY, liveTokenFlowYTicks, type LiveTokenFlowPoint, type LiveTokenFlowResponse, type LiveTokenFlowSeries } from './live-token-flow-data';
import './live-token-flow.css';

const summaryMedia = '(min-width:1536px)';
const subscribeSummaryMedia = (notify: () => void) => {
  const query = window.matchMedia(summaryMedia);
  query.addEventListener('change', notify);
  return () => query.removeEventListener('change', notify);
};
const summaryMediaSnapshot = () => window.matchMedia(summaryMedia).matches;
const summaryServerSnapshot = () => false;
const noSummarySubscription = () => () => {};

type Translate = (key: MessageKey) => string;
const labels: Record<LiveTokenFlowSeries, MessageKey> = { input: 'history.inputCombined', output: 'col.output', total: 'col.total' };
const series: readonly LiveTokenFlowSeries[] = ['input', 'output', 'total'];
const latestSeries: readonly LiveTokenFlowSeries[] = ['total', 'input', 'output'];
// The reference mesh is decoration. The labelled time guides follow the selected window.
const plotSubdivisions = Array.from({ length: 36 }, (_, index) => `M${8 + (index + 1) * 984 / 37} 6V94`).join(' ');

/** Place this beside the existing Live heading when the plot renders with showLegend=false. */
export function LiveTokenFlowLegend({ t }: { t: Translate }) {
  return <div className="qp-live-flow-legend">{series.map(key => <span key={key} data-series={key}><i aria-hidden="true"/>{t(labels[key])}</span>)}</div>;
}

export function LiveTokenFlow({ data, language, t, showLegend = true, excludedDetails, panelSummary = false, frozen = false, scopeKey = '' }: {
  data: LiveTokenFlowResponse;
  language: 'en' | 'th';
  t: Translate;
  showLegend?: boolean;
  excludedDetails?: ReactNode;
  panelSummary?: boolean;
  /** Pause/error scope retention cancels the current batch without queuing a replay. */
  frozen?: boolean;
  scopeKey?: string;
}) {
  const wideSummary = useSyncExternalStore(panelSummary ? subscribeSummaryMedia : noSummarySubscription, panelSummary ? summaryMediaSnapshot : summaryServerSnapshot, summaryServerSnapshot);
  const flow = useMemo(() => liveTokenFlow(data), [data]);
  const motion = useMotionPref();
  const [inspection, setInspection] = useState<{ scope: string; at: number; input: 'keyboard' | 'pointer' } | null>(null);
  useEffect(() => setInspection(null), [scopeKey]);
  const region = useRef<HTMLDivElement>(null);
  const previous = useRef<MinuteFlowSnapshot>();
  const accepted = useRef<LiveTokenFlowResponse>();
  const cancel = useRef<() => void>(() => {});
  const visible = useRef(false);
  const intersection = useRef<boolean | null>(null);
  const skipNextSnapshot = useRef(false);
  // Consume accepted snapshots even when disabled. Restoring a region never replays one.
  useLayoutEffect(() => {
    // The native wide layout uses display:contents on the root. Observe the
    // actual plotted surface, whose box exists at every supported breakpoint.
    const node = region.current?.querySelector<HTMLElement>('.qp-live-flow-canvas');
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    intersection.current = null;
    const update = () => {
      visible.current = !dashboardHidden() && intersection.current === true && !media.matches;
      if (!visible.current) {
        cancel.current();
        if (dashboardHidden() || media.matches || intersection.current === false) skipNextSnapshot.current = true;
      }
    };
    const observer = node && typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver(([entry]) => { intersection.current = entry.isIntersecting; update(); }) : null;
    if (observer && node) observer.observe(node);
    else if (node) intersection.current = true;
    const stopVisibility = onDashboardVisibilityChange(update);
    media.addEventListener('change', update);
    update();
    return () => {
      visible.current = false;
      cancel.current();
      observer?.disconnect();
      stopVisibility();
      media.removeEventListener('change', update);
    };
  }, []);
  useLayoutEffect(() => {
    cancel.current();
    const next: MinuteFlowSnapshot = { scopeKey, from: data.from, to: data.to, maximum: flow.maximum, points: flow.points };
    // Preference, locale and pause changes can cancel but cannot start a prior snapshot.
    const fresh = accepted.current !== data;
    const enabled = !frozen && visible.current && !motion.reduced;
    if (frozen || motion.reduced || dashboardHidden() || intersection.current === false) skipNextSnapshot.current = true;
    const changes = fresh && enabled && !skipNextSnapshot.current ? minuteFlowTransitions(previous.current, next) : [];
    if (fresh && enabled) skipNextSnapshot.current = false;
    accepted.current = data;
    previous.current = next;
    if (enabled && region.current && changes.length)
      cancel.current = playMinuteFlowTransitions(region.current, changes, motion.dur('fast'));
    return () => cancel.current();
  }, [data, flow, scopeKey, frozen, motion.reduced]);
  const id = useId().replace(/:/g, '');
  const locale = language === 'th' ? 'th-TH' : 'en-US';
  const number = (value: number) => value.toLocaleString(locale);
  const axisNumber = new Intl.NumberFormat('en-US', { notation: 'compact', maximumSignificantDigits: 2, useGrouping: false });
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'medium' });
  const clock = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const x = (at: number) => liveTokenFlowX(at, data.from, data.to);
  const y = (value: number) => liveTokenFlowY(value, flow.maximum);
  const latest = liveTokenFlowLatest(flow.points);
  const xTicks = liveTokenFlowTicks(data.from, data.to);
  const yTicks = liveTokenFlowYTicks(flow.maximum);
  const state = (point: LiveTokenFlowPoint) => t(point.state === 'missing' ? 'redesign.liveMinuteMissing' : point.state === 'zero' ? 'redesign.liveMinuteZero' : 'redesign.liveMinuteRecorded');
  const cell = (point: LiveTokenFlowPoint, value: number | null) => point.state === 'missing' ? '—' : value === null ? t('redesign.unknownValue') : number(value);
  const latestCompact = (value: number | null) => value === null ? t('redesign.unknownValue') : tokens(value);
  const latestExact = (value: number | null) => value === null ? t('redesign.unknownValue') : value.toLocaleString(locale, { maximumFractionDigits: 20 });
  const partial = (point: LiveTokenFlowPoint, index: number) => t(index === flow.points.length - 1 && point.end === data.to && point.end % 60000 !== 0 ? 'redesign.liveMinuteCurrent' : 'redesign.liveMinutePartial');
  const describe = (point: LiveTokenFlowPoint, key: LiveTokenFlowSeries, index: number) => `${date.format(point.start)} – ${date.format(point.end)} · ${state(point)} · ${t(labels[key])}: ${cell(point, point[key])}${point.partial ? ` · ${partial(point, index)}` : ''}`;

  const selectedIndex = inspection?.scope === scopeKey ? flow.points.findIndex(point => point.at === inspection.at) : -1;
  const selectedPoint = flow.points[selectedIndex];
  const inspectionClock = selectedPoint?.partial ? new Intl.DateTimeFormat(locale, {
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    ...(selectedPoint.end - selectedPoint.start < 1000 ? { fractionalSecondDigits: 3 } : {}),
  }) : clock;
  const selectPoint = (index: number, input: 'keyboard' | 'pointer') => {
    const point = flow.points[index];
    if (!point) return;
    setInspection(prior => prior?.at === point.at && prior.scope === scopeKey && prior.input === input ? prior : { scope: scopeKey, at: point.at, input });
  };
  const inspectAt = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'touch' || !flow.points.length) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const coordinate = (event.clientX - rect.left) / rect.width * 1000;
    const index = flow.points.reduce((nearest, point, current) =>
      Math.abs(x(point.start) - coordinate) < Math.abs(x(flow.points[nearest].start) - coordinate) ? current : nearest, 0);
    selectPoint(index, 'pointer');
  };
  const inspectWithKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!flow.points.length || !['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Escape'].includes(event.key)) return;
    if (event.key === 'Escape' && !selectedPoint) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Escape') { setInspection(null); return; }
    const end = flow.points.length - 1;
    const origin = selectedIndex < 0 ? latest?.index ?? end : selectedIndex;
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? end
      : Math.max(0, Math.min(end, origin + (event.key === 'ArrowLeft' ? -1 : 1)));
    selectPoint(next, 'keyboard');
  };

  const summaryInPanel = panelSummary && wideSummary;
  const latestSummary = <section className="qp-live-flow-latest" data-at={latest?.at} data-start={latest?.start} data-end={latest?.end} data-partial={latest?.partial || undefined} data-input={latest?.input ?? undefined} data-output={latest?.output ?? undefined} data-total={latest?.total} aria-label={t('redesign.liveLatestMinute')}>
        <div className="qp-live-flow-latest-heading"><span>{t('redesign.liveLatestMinute')}</span>{latest && <time dateTime={new Date(latest.start).toISOString()} title={`${date.format(latest.start)} – ${date.format(latest.end)}`}>{clock.format(latest.start)} – {clock.format(latest.end)}{latest.partial ? ` · ${partial(latest, latest.index)}` : ''}</time>}</div>
        {latest ? <div className="qp-live-flow-latest-values">{latestSeries.map(key => <span key={key} data-series={key}><small>{t(labels[key])}</small><strong data-long-value={key === 'total' && latestCompact(latest[key]).length > 10 || undefined} title={latestExact(latest[key])} aria-label={latestExact(latest[key])}>{latestCompact(latest[key])}</strong></span>)}</div> : <small>{t('redesign.liveFlowNoLatest')}</small>}
      </section>;

  return <div ref={region} className="qp-live-token-flow" data-maximum={flow.maximum} data-panel-summary={summaryInPanel || undefined}>
    {showLegend && <LiveTokenFlowLegend t={t}/>}
    <div className="qp-live-flow-plot">
      <div className="qp-live-flow-y-axis" data-widest-label={yTicks.map(value => axisNumber.format(value)).reduce((a, b) => a.length >= b.length ? a : b)} aria-hidden="true">{yTicks.map((value, index) => <span key={`${value}-${index}`} data-value={value} title={number(value)} style={{ top: `${y(value)}%`, '--qp-live-flow-y': y(value) } as CSSProperties}>{axisNumber.format(value)}</span>)}</div>
      <div className="qp-live-flow-canvas" role="group" tabIndex={flow.points.length ? 0 : undefined}
        aria-label={`${t('redesign.liveChart')} · ${series.map(key => t(labels[key])).join(' · ')} · 0 – ${number(flow.maximum)}`}
        aria-describedby={`${id}-help ${id}-data`}
        onKeyDown={inspectWithKey} onBlur={() => setInspection(null)} onPointerMove={inspectAt}
        onPointerLeave={() => setInspection(prior => prior?.input === 'pointer' ? null : prior)}>
      <span id={`${id}-help`} className="qp-visually-hidden">{t('history.timelineHelp')}</span>
      {/* The total SVG retains the existing total-point selector; the other traces use separate SVGs. */}
      <svg className="qp-live-chart qp-live-flow-total" viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id={`${id}-area`} x1="0" y1="0" x2="0" y2="1"><stop stopColor="var(--qp-flow-total)" stopOpacity=".18"/><stop offset="1" stopColor="var(--qp-flow-total)" stopOpacity="0"/></linearGradient></defs>
        <path className="qp-live-flow-reference-grid" d={plotSubdivisions}
          fill="none" strokeDasharray="1 2.2" vectorEffect="non-scaling-stroke"/>
        <path className="qp-live-flow-axis-frame" d="M8 6V94H992" fill="none" vectorEffect="non-scaling-stroke"/>
        {xTicks.map((at, index) => <line key={`${at}-${index}`} className="qp-live-flow-time-guide" data-at={at} x1={x(at)} x2={x(at)} y1="6" y2="94" stroke="var(--qp-border)" strokeDasharray="2 4" vectorEffect="non-scaling-stroke"/>)}
        {yTicks.map((value, index) => <line key={`${value}-${index}`} x1="8" x2="992" y1={y(value)} y2={y(value)} stroke="var(--qp-border)" strokeDasharray="2 4" vectorEffect="non-scaling-stroke"/>)}
        {flow.points.length > 1 && <path className="qp-live-flow-area" d={liveTokenFlowArea(flow.points.map(point => ({ x:x(point.start), y:y(point.total) })))} fill={`url(#${id}-area)`}/>}
        <path className="qp-live-flow-line" data-series="total" d={liveTokenFlowPath(flow.points.map(point => ({ x:x(point.start), y:y(point.total) })))} fill="none" stroke="var(--qp-flow-total)" strokeWidth="2" vectorEffect="non-scaling-stroke"/>
        {flow.points.map((point, index) => <circle key={point.at} data-series="total" data-at={point.at} data-value={point.total} data-state={point.state} data-partial={point.partial || undefined} data-latest={index === latest?.index && point.total > 0 || undefined} cx={x(point.start)} cy={y(point.total)} r="2" fill="var(--qp-flow-total)"><title>{describe(point, 'total', index)}</title></circle>)}
      </svg>
      {(['input', 'output'] as const).map(key => <svg key={key} className={`qp-live-flow-component qp-live-flow-${key}`} viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
        {liveTokenFlowSegments(flow.points, key).map((segment, index) => <path key={index} data-segment={index} className="qp-live-flow-line" data-series={key} d={liveTokenFlowPath(segment.map(point => ({ x:x(point.start), y:y(point.value) })))} fill="none" stroke={`var(--qp-flow-${key})`} strokeWidth="1.8" vectorEffect="non-scaling-stroke"/>)}
        {flow.points.map((point, index) => point[key] === null ? null : <circle key={point.at} data-series={key} data-at={point.at} data-value={point[key]} data-state={point.state} data-partial={point.partial || undefined} data-latest={index === latest?.index && point[key]! > 0 || undefined} cx={x(point.start)} cy={y(point[key]!)} r="1.6" fill={`var(--qp-flow-${key})`}><title>{describe(point, key, index)}</title></circle>)}
      </svg>)}
      {selectedPoint && <>
        <span className="qp-live-flow-inspection-guide" aria-hidden="true" style={{ left: `${x(selectedPoint.start) / 10}%` }}/>
        <div className="qp-live-flow-inspection" role={inspection?.input === 'keyboard' ? 'status' : undefined}
          data-at={selectedPoint.at} data-state={selectedPoint.state}
          style={{ '--qp-inspection-x': `${x(selectedPoint.start) / 10}%` } as CSSProperties}>
          <time dateTime={new Date(selectedPoint.start).toISOString()} title={`${date.format(selectedPoint.start)} – ${date.format(selectedPoint.end)}`}>
            {inspectionClock.format(selectedPoint.start)} – {inspectionClock.format(selectedPoint.end)}
          </time>
          <span>{state(selectedPoint)}{selectedPoint.partial && ` · ${partial(selectedPoint, selectedIndex)}`}</span>
          <dl>{latestSeries.map(key => <div key={key} data-series={key}><dt>{t(labels[key])}</dt><dd>{cell(selectedPoint, selectedPoint[key])}</dd></div>)}</dl>
        </div>
      </>}
      </div>
      {!!xTicks.length && <div className="qp-live-flow-axis" role="group" aria-label={t('redesign.liveChart')}>{xTicks.map((at, index) => <span key={`${at}-${index}`} data-at={at} title={date.format(at)} style={{ left: `${x(at) / 10}%`, transform: index === 0 ? 'translateX(0)' : index === xTicks.length - 1 ? 'translateX(-100%)' : 'translateX(-50%)' }}>{clock.format(at)}</span>)}</div>}
      {!summaryInPanel && latestSummary}
    </div>
    {summaryInPanel && latestSummary}
    {flow.hasPartialBreakdown && <p className="qp-footnote qp-live-flow-breakdown">{t('redesign.liveFlowBreakdown')}</p>}
    <details className="qp-live-flow-data" id={`${id}-data`}>
      <summary>{t('redesign.chartData')}</summary>
      {excludedDetails && <div className="qp-live-flow-excluded-source-facts">{excludedDetails}</div>}
      <div className="qp-live-flow-table" tabIndex={0} role="region" aria-label={t('redesign.chartData')}>
        <table>
          <caption>{t('redesign.liveChart')}</caption>
          <thead><tr><th scope="col">{t('redesign.liveMinuteInterval')}</th><th scope="col">{t('history.inputCombined')}</th><th scope="col">{t('col.freshIn')}</th><th scope="col">{t('col.cacheRead')}</th><th scope="col">{t('col.cacheWrite')}</th><th scope="col">{t('col.output')}</th><th scope="col">{t('col.total')}</th><th scope="col">{t('redesign.records')}</th><th scope="col">{t('col.calls')}</th></tr></thead>
          <tbody>{flow.points.map((point, index) => <tr key={point.at} data-at={point.at} data-start={point.start} data-end={point.end} data-state={point.state} data-partial={point.partial || undefined} data-partial-breakdown={point.partialBreakdown || undefined} data-input={point.input ?? undefined} data-output={point.output ?? undefined} data-total={point.total} data-fresh-input={point.freshInput ?? undefined} data-cache-read={point.cacheRead ?? undefined} data-cache-write={point.cacheWrite ?? undefined} data-records={point.records} data-calls={point.calls}>
            <th scope="row">{date.format(point.start)} – {date.format(point.end)}<small>{state(point)}{point.partial && ` · ${partial(point, index)}`}</small></th>
            <td>{cell(point, point.input)}</td><td>{cell(point, point.freshInput)}</td><td>{cell(point, point.cacheRead)}</td><td>{cell(point, point.cacheWrite)}</td><td>{cell(point, point.output)}</td><td>{cell(point, point.total)}</td><td>{point.state === 'missing' ? '—' : number(point.records)}</td><td>{point.state === 'missing' ? '—' : number(point.calls)}</td>
          </tr>)}</tbody>
        </table>
      </div>
    </details>
  </div>;
}
