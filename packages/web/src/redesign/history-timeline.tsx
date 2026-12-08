import { useEffect, useId, useRef, useState } from 'react';
import { Database, History, Upload, Zap } from 'lucide-react';
import type { HistoryChartInterval, HistorySummaryResponse } from '@/api';
import { useI18n, useT } from '@/i18n';
import { useFormat } from '@/i18n/format';
import './history.css';
import { EffortPagination, useEffortPage } from './effort-pagination';
import { historyAxis } from './history-axis';

const intervals = ['auto', 'day', 'week'] as const;
const dayMs = 86_400_000;
const tokenSeries = [
  { id: 'input', key: 'inputTokens', label: 'history.inputCombined' },
  { id: 'output', key: 'outputTokens', label: 'col.output' },
] as const;
const callSeries = [{ id: 'calls', key: 'calls', label: 'col.calls' }] as const;

export function HistoryTimeline({ data, interval, acceptedInterval, intervalPending, paused, onIntervalChange }: {
  data: HistorySummaryResponse;
  interval: HistoryChartInterval;
  acceptedInterval: HistoryChartInterval;
  intervalPending: boolean;
  paused: boolean;
  onIntervalChange: (interval: HistoryChartInterval) => void;
}) {
  const t = useT();
  const f = useFormat();
  const { lang } = useI18n();
  const id = useId().replace(/:/g, '');
  const chart = useRef<SVGSVGElement>(null);
  const [width, setWidth] = useState(1000);
  const [metric, setMetric] = useState<'tokens' | 'calls'>('tokens');
  const [active, setActive] = useState<{ scope: string; index: number; kind: 'pointer' | 'keyboard'; width: number; left: number; top: number } | null>(null);
  useEffect(() => {
    const dismiss = () => setActive(null);
    window.addEventListener('scroll', dismiss, true);
    window.addEventListener('resize', dismiss);
    return () => { window.removeEventListener('scroll', dismiss, true); window.removeEventListener('resize', dismiss); };
  }, []);
  useEffect(() => {
    const node = chart.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, Math.round(entry.contentRect.width))));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const effort = useEffortPage(data.effort, location.hash);
  const totals = data.totals;
  const count = (value: number) => value.toLocaleString(lang);
  const timelineRange = data.timelineRange ?? data.scope;
  const entries = new Map(data.timeline.map(row => [row.at, row]));
  const buckets = Array.from({ length: Math.ceil((timelineRange.to - timelineRange.from) / data.bucketMs) }, (_, index) => {
    const at = timelineRange.from + index * data.bucketMs;
    const row = entries.get(at);
    return { at, records: row?.records ?? 0, calls: row?.calls ?? 0, inputTokens: row?.inputTokens ?? 0, outputTokens: row?.outputTokens ?? 0 };
  });
  const series = metric === 'calls' ? callSeries : tokenSeries;
  const metricLabel = t(metric === 'calls' ? 'col.calls' : 'redesign.tokens');
  const axis = historyAxis(Math.max(0, ...buckets.flatMap(row => series.map(line => row[line.key]))), lang);
  const axisTicks = metric === 'calls' ? axis.ticks.filter(tick => Number.isInteger(tick.value)) : axis.ticks;
  const max = axis.scaleMaximum;
  const showAxisTitle = width >= 900;
  const left = showAxisTitle ? 72 : 44;
  const right = width - 12;
  const x = (index: number) => left + (right - left) * index / Math.max(1, buckets.length - 1);
  const y = (value: number) => 118 - 100 * value / max;
  const lines = series.map(line => ({ ...line, points: buckets.map((row, index) => `${x(index)},${y(row[line.key])}`).join(' ') }));
  const gridStride = Math.max(1, Math.ceil((buckets.length - 1) / 12));
  const date = (at: number) => new Intl.DateTimeFormat(lang === 'th' ? 'th-TH' : 'en-US', { dateStyle: 'short', timeStyle: 'short' }).format(at);
  const scopeKey = JSON.stringify([location.hash, data.scope, timelineRange, data.bucketMs, metric]);
  useEffect(() => setActive(null), [scopeKey, width]);
  const current = active?.scope === scopeKey && active.width === width && buckets[active.index] ? active : null;
  const selected = current ? buckets[current.index] : null;
  const activate = (index: number, kind: 'pointer' | 'keyboard') => {
    const node = chart.current;
    if (!node || !buckets[index]) return;
    const bounds = node.getBoundingClientRect(), panel = node.parentElement!.getBoundingClientRect();
    const next = { scope: scopeKey, index, kind, width,
      left: Math.max(panel.left + 8, Math.min(panel.right - 192, bounds.left + x(index) / width * bounds.width - 40)),
      top: Math.max(8, Math.min(innerHeight - 160, bounds.top - 10)) };
    setActive(previous => previous?.scope === next.scope && previous.index === index && previous.kind === kind && previous.width === width && previous.left === next.left && previous.top === next.top ? previous : next);
  };
  const timed = data.bucketMs < 86_400_000;
  const tickCount = width >= (timed ? 1200 : 900) ? 9 : width >= (timed ? 750 : 600) ? 5 : width >= 350 ? 3 : 2;
  const dateIndices = buckets.length <= tickCount ? buckets.map((_, index) => index)
    : Array.from({ length: tickCount }, (_, index) => Math.round(index * (buckets.length - 1) / (tickCount - 1)));
  const dateLabel = new Intl.DateTimeFormat(lang === 'th' ? 'th-TH' : 'en-US', {
    ...(timelineRange.to - timelineRange.from >= 86_400_000 ? { month: 'short', day: 'numeric' } as const : {}),
    ...(new Date(timelineRange.from).getFullYear() !== new Date(timelineRange.to - 1).getFullYear() ? { year: 'numeric' } as const : {}),
    ...(data.bucketMs < 86_400_000 ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } as const : {}),
  });
  const priced = totals.computed_calls + totals.estimated_calls;
  const adjusted = acceptedInterval !== 'auto' && data.bucketMs > dayMs * (acceptedInterval === 'week' ? 7 : 1);
  const resolutionNote = adjusted ? t('history.timelineAdjusted', { days: count(data.bucketMs / dayMs) }) : undefined;
  const value = (amount: number, calls: number) => totals.records === 0 ? f.money(0) : calls ? `${f.money(amount)}${calls < totals.calls ? '+' : ''}` : t('redesign.unknownValue');
  return <section className="qp-history-timeline qp-panel" data-testid="history-timeline" data-scope={JSON.stringify(data.scope)} data-timeline-range={JSON.stringify(timelineRange)} data-bucket-ms={data.bucketMs}>
    <h2><i aria-hidden="true"><History size={19}/></i>{t('history.timeline')}</h2>
    <p className="qp-footnote">{t('history.timelineNote')}</p>
    <div className="qp-history-chart-controls">
      <select aria-label={t('history.timelineMetric')} value={metric} disabled={paused}
        onChange={event => setMetric(event.currentTarget.value === 'calls' ? 'calls' : 'tokens')}>
        <option value="tokens">{t('history.timelineMetric.tokens')}</option>
        <option value="calls">{t('history.timelineMetric.calls')}</option>
      </select>
      <select aria-label={t('history.timelineInterval')} value={interval} disabled={paused} onChange={event => {
        const choice = intervals.find(item => item === event.currentTarget.value);
        if (choice) onIntervalChange(choice);
      }}>
        {intervals.map(choice => <option key={choice} value={choice}>{t(`history.timelineInterval.${choice}`)}</option>)}
      </select>
      {intervalPending && <span className="sr-only" role="status">{t('app.loading')}</span>}
    </div>
    <div className="qp-history-summary">
      <article><i aria-hidden="true"><svg width="22" height="22" viewBox="0 0 22 22" fill="currentColor"><rect x="3" y="12" width="3.5" height="8" rx="1"/><rect x="9" y="2" width="3.5" height="18" rx="1"/><rect x="15" y="8" width="3.5" height="12" rx="1"/></svg></i><span>{t('usage.totalTokens')}</span><strong data-testid="history-total-tokens" title={totals.tokens.toLocaleString(lang, { maximumFractionDigits: 20 })} aria-label={String(totals.tokens)}>{f.tokens(totals.tokens)}</strong></article>
      <article><i aria-hidden="true"><Upload size={20}/></i><span>{t('col.calls')}</span><strong>{count(totals.calls)}</strong><small title={`${count(totals.records)} ${t('history.records')} · ${count(totals.sessions)} ${t('redesign.sessions')}`}><span className="qp-history-full-copy">{count(totals.records)} {t('history.records')} · {count(totals.sessions)} {t('redesign.sessions')}</span><span className="qp-history-compact-copy" aria-hidden="true">{count(totals.records)} records · {count(totals.sessions)} sessions</span></small></article>
      <article><i aria-hidden="true"><Database size={21}/></i><span title={t('history.apiTotal')}><span className="qp-history-full-copy">{t('history.apiTotal')}</span><span className="qp-history-compact-copy" aria-hidden="true">API value (calc./est.)</span></span><strong>{value(totals.api_value_usd, priced)}</strong><small title={t('history.nativeTotal')}><span className="qp-history-full-copy">{t('history.nativeTotal')}: {value(totals.reported_native_usd, totals.native_calls)}</span><span className="qp-history-compact-copy" aria-hidden="true">Native cost: {value(totals.reported_native_usd, totals.native_calls)}</span></small><small>{count(priced)} / {count(totals.calls)} {t('col.calls')}</small></article>
      <article><i aria-hidden="true"><Zap size={20} fill="currentColor"/></i><span>{t('history.effortDistribution')}</span><ul>{effort.rows.map(row => <li key={JSON.stringify(row.effort)}>{row.effort ?? t('redesign.unknownValue')}: {count(row.calls)}</li>)}</ul><EffortPagination {...effort}/>{!data.effort.length && <strong>—</strong>}</article>
    </div>
    <div className="qp-history-legend">{series.map(line => <span key={line.id} data-series={line.id}>{t(line.label)}</span>)}</div>
    <svg ref={chart} viewBox={`0 0 ${width} 144`} preserveAspectRatio="none" role="group" tabIndex={buckets.length ? 0 : -1}
      aria-label={`${t('history.timeline')}: ${metricLabel} ${count(totals[metric])}`} aria-describedby={`${id}-help`} data-sampled={buckets.length <= 36} data-metric={metric}
      onFocus={() => activate(current?.index ?? 0, current?.kind ?? 'keyboard')} onBlur={() => setActive(null)}
      onKeyDown={event => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Escape'].includes(event.key)) return;
        event.preventDefault(); event.stopPropagation();
        if (event.key === 'Escape') setActive(null);
        else activate(event.key === 'Home' ? 0 : event.key === 'End' ? buckets.length - 1 : event.key === 'ArrowRight' ? Math.min(buckets.length - 1, (current?.index ?? -1) + 1) : Math.max(0, (current?.index ?? buckets.length) - 1), 'keyboard');
      }}
      onPointerMove={event => {
        const bounds = event.currentTarget.getBoundingClientRect();
        const localX = (event.clientX - bounds.left) / bounds.width * width, localY = (event.clientY - bounds.top) / bounds.height * 144;
        if (localX < left || localX > right || localY < 18 || localY > 118) { setActive(previous => previous?.kind === 'pointer' ? null : previous); return; }
        activate(Math.max(0, Math.min(buckets.length - 1, Math.round((localX - left) / (right - left) * (buckets.length - 1)))), 'pointer');
      }} onPointerLeave={() => setActive(previous => previous?.kind === 'pointer' ? null : previous)}>
      <desc id={`${id}-help`}>{t('history.timelineHelp')} {date(timelineRange.from)} — {date(timelineRange.to)}</desc>
      <defs>{series.map(line => <linearGradient key={line.id} id={`${id}-${line.id}`} x1="0" y1="0" x2="0" y2="1"><stop stopColor={`var(--history-${line.id})`} stopOpacity=".22"/><stop offset="1" stopColor={`var(--history-${line.id})`} stopOpacity="0"/></linearGradient>)}<filter id={`${id}-glow`} x="-10%" y="-50%" width="120%" height="200%"><feGaussianBlur stdDeviation="1.5"/><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
      {showAxisTitle && <text transform="translate(10 68) rotate(-90)" textAnchor="middle" fill="currentColor" fontSize="11">{metricLabel}</text>}
      {[0, .25, .5, .75, 1].map(fraction => <g key={fraction} className={fraction === .25 || fraction === .75 ? 'qp-history-grid-secondary' : undefined}><line className="qp-history-grid-line" x1={left} x2={right} y1={y(max * fraction)} y2={y(max * fraction)}/>{axisTicks.filter(tick => tick.fraction === fraction).map(tick => <text key={tick.fraction} data-axis-value={tick.value} x={showAxisTitle ? left - 10 : 0} textAnchor={showAxisTitle ? 'end' : 'start'} y={y(max * fraction)} fill="currentColor" fontSize="11">{tick.label}</text>)}</g>)}
      <g className="qp-history-grid-vertical" aria-hidden="true">{buckets.map((row, index) => index % gridStride === 0 || index === buckets.length - 1 ? <line key={row.at} className="qp-history-grid-line" x1={x(index)} x2={x(index)} y1={y(max)} y2={y(0)}/> : null)}</g>
      {buckets.length > 1 && lines.map(line => <polygon key={line.id} points={`${left},118 ${line.points} ${right},118`} fill={`url(#${id}-${line.id})`}/>)}
      {lines.map(line => <polyline key={line.id} data-series={line.id} points={line.points} fill="none" stroke={`var(--history-${line.id})`} strokeWidth="2" filter={`url(#${id}-glow)`}/>)}
      {buckets.map((row, index) => <g key={row.at} data-bucket-at={row.at} data-records={row.records} data-calls={row.calls} data-input={row.inputTokens} data-output={row.outputTokens} aria-hidden="true">{series.map(line => <circle key={line.id} data-series={line.id} cx={x(index)} cy={y(row[line.key])} r="2" fill={`var(--history-${line.id})`}/>)}</g>)}
      {current && selected && <g className="qp-history-cursor" aria-hidden="true"><line x1={x(current.index)} x2={x(current.index)} y1="18" y2="118"/>{series.map(line => <circle key={line.id} cx={x(current.index)} cy={y(selected[line.key])} r="4" stroke={`var(--history-${line.id})`}/>)}</g>}
      {dateIndices.map((index, order) => <text key={buckets[index].at} x={x(index)} y="140" data-axis-at={buckets[index].at} data-axis-index={index} textAnchor={order === 0 ? 'start' : order === dateIndices.length - 1 ? 'end' : 'middle'} fill="currentColor" fontSize="11"><title>{date(buckets[index].at)}</title>{dateLabel.format(buckets[index].at)}</text>)}
    </svg>
    {current && selected && <div className="qp-history-tooltip" role="status" data-bucket-at={selected.at} style={{ left: current.left, top: current.top }}>
      <small>{t('redesign.chartBucketStart')}</small><time dateTime={new Date(selected.at).toISOString()}>{date(selected.at)}</time>
      <dl>{series.map(line => {
        const amount = selected[line.key];
        return <div key={line.id} className="contents"><dt><i data-series={line.id}/>{t(line.label)}</dt><dd data-value={amount} title={amount.toLocaleString(lang, { maximumFractionDigits: 20 })}>{line.key === 'calls' ? count(amount) : f.tokens(amount)}</dd></div>;
      })}</dl>
    </div>}
    {totals.tokens !== totals.inputTokens + totals.cachedInputTokens + totals.cacheWriteTokens + totals.outputTokens && <p className="qp-footnote">{t('history.partialBreakdown')}</p>}
    {resolutionNote && <p className="qp-footnote qp-history-resolution" role="status">{resolutionNote}</p>}
  </section>;
}
