import { useId, useLayoutEffect, useRef, useState } from 'react';
import type { QuotaHistoryResponse } from '@/api';
import { useFormat } from '@/i18n/format';
import { QUOTA_RISK_THRESHOLDS } from './alert-risks';
import type { RedesignTranslate } from './shell';
import './quota-chart.css';

/** Observed values only. Reset boundaries and unknown samples break the series. */
export function QuotaChart({ history, t, language, title = t('redesign.alertRiskChart'), showThresholds = false }: { history: QuotaHistoryResponse; t: RedesignTranslate; language: 'en' | 'th'; title?: string; showThresholds?: boolean }) {
  const f = useFormat();
  const gradientId = `qp-quota-area-${useId().replace(/:/g, '')}`;
  const container = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  const [samplesOpen, setSamplesOpen] = useState(false);
  useLayoutEffect(() => {
    const node = container.current;
    if (!node) return;
    // Resolve the initial coordinates before paint, rather than showing the
    // fallback 600-unit viewBox until ResizeObserver's first delivery.
    setWidth(Math.max(200, node.clientWidth));
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(200, Math.round(entry.contentRect.width))));
    observer.observe(node);
    return () => observer.disconnect();
  }, [history.segments]);
  const samples = history.segments.flatMap(segment => segment.samples);
  if (samples.length === 0) return <p role="status">{t('redesign.alertNoHistory')}</p>;
  const first = samples.reduce((value, sample) => Math.min(value, sample.observedAt), Infinity);
  const last = samples.reduce((value, sample) => Math.max(value, sample.observedAt), -Infinity);
  const height = 112;
  const showLegend = showThresholds && width >= 600;
  const left = showLegend ? 44 : 34;
  const right = width - (showLegend ? 160 : 6);
  const x = (at: number) => first === last ? (left + right) / 2 : left + (at - first) / (last - first) * (right - left);
  const y = (percent: number) => 6 + (100 - Math.min(100, Math.max(0, percent))) / 100 * (height - 14);
  const timeGuides = first === last ? [first] : Array.from({ length: 5 }, (_, index) => first + (last - first) * index / 4);
  const stamp = (at: number | null) => at === null ? t('redesign.unknownValue') : new Date(at).toLocaleString(language === 'th' ? 'th-TH' : 'en-US');
  const number = new Intl.NumberFormat(language === 'th' ? 'th-TH' : 'en-US', { maximumFractionDigits: 20 });
  const value = (percent: number | null) => percent === null ? t('redesign.unknownValue') : `${number.format(percent)}%`;
  const thresholdCaption = showThresholds
    ? ` ${t('redesign.alertThresholdTable')}: ${QUOTA_RISK_THRESHOLDS.map(rule => `${value(rule.percent)} ${t(rule.label)}`).join(', ')}.`
    : '';
  const areaRuns = history.segments.map(segment => {
    const runs: Array<Array<{ observedAt: number; usedPercent: number }>> = [];
    let run: Array<{ observedAt: number; usedPercent: number }> = [];
    const finish = () => { if (run.length > 1) runs.push(run); run = []; };
    for (const sample of segment.samples) {
      if (sample.usedPercent === null) finish();
      else run.push({ observedAt: sample.observedAt, usedPercent: sample.usedPercent });
    }
    finish();
    return runs;
  });
  return <div className="qp-quota-chart" data-threshold-legend={showLegend || undefined} ref={container}>
    <div className="qp-quota-chart-label">{t('redesign.alertQuotaPercent')}</div>
    <svg className="qp-alert-segments" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${title}. 0–100%. ${stamp(first)} – ${stamp(last)}. ${number.format(samples.length)} ${t('redesign.readings')}, ${number.format(history.segments.length)} ${t('redesign.resetPeriods')}.${thresholdCaption}`}>
      <defs><linearGradient id={gradientId} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="6" y2={height - 8}><stop className="qp-quota-area-top" offset="0"/><stop className="qp-quota-area-bottom" offset="1"/></linearGradient></defs>
      {showThresholds && <rect className="qp-quota-plot-surface" x={left} y={y(100)} width={right - left} height={y(0) - y(100)} aria-hidden="true"/>}
      {[0, 25, 50, 75, 100].map(percent => <g key={percent}><line x1={left} x2={right} y1={y(percent)} y2={y(percent)} className="qp-quota-grid"/><text x={left - 5} y={y(percent)} textAnchor="end" dominantBaseline="middle">{percent}%</text></g>)}
      {timeGuides.map((at, index) => <line key={index} className="qp-quota-time-grid" data-at={at} aria-hidden="true" x1={x(at)} x2={x(at)} y1={y(100)} y2={y(0)}/>)}
      {showThresholds && QUOTA_RISK_THRESHOLDS.map(({ percent, level }) => <line key={percent} className="qp-quota-threshold" data-level={level} data-threshold={percent} aria-hidden="true" x1={left} x2={right} y1={y(percent)} y2={y(percent)}/>)}
      {history.segments.map((segment, index) => <g key={`${segment.resetAt}-${index}`} data-reset={segment.resetAt ?? 'unknown'}>
        {areaRuns[index].map((run, i) => {
          const firstPoint = run[0], lastPoint = run[run.length - 1];
          const path = `M ${x(firstPoint.observedAt)} ${height - 8} ${run.map(sample => `L ${x(sample.observedAt)} ${y(sample.usedPercent)}`).join(' ')} L ${x(lastPoint.observedAt)} ${height - 8} Z`;
          return <path key={`area-${i}`} className="qp-quota-area" aria-hidden="true" data-from={firstPoint.observedAt} data-to={lastPoint.observedAt} data-count={run.length} d={path} fill={`url(#${gradientId})`}/>;
        })}
        {index > 0 && segment.samples[0] && <line x1={x(segment.samples[0].observedAt)} x2={x(segment.samples[0].observedAt)} y1={6} y2={height - 8} className="qp-quota-reset"/>}
        {segment.samples.map((sample, i) => {
          if (sample.usedPercent === null) return null;
          const previous = segment.samples[i - 1];
          return <g key={`${sample.observedAt}-${i}`}>
            {previous?.usedPercent != null && <line className="qp-quota-series" x1={x(previous.observedAt)} x2={x(sample.observedAt)} y1={y(previous.usedPercent)} y2={y(sample.usedPercent)}/>}
            <circle className="qp-quota-point" data-at={sample.observedAt} data-value={sample.usedPercent} cx={x(sample.observedAt)} cy={y(sample.usedPercent)} r={3}><title>{stamp(sample.observedAt)} · {value(sample.usedPercent)}</title></circle>
          </g>;
        })}
      </g>)}
      {showLegend && <g className="qp-quota-legend" transform={`translate(${right + 13}, 23)`} aria-hidden="true">
        <line className="qp-quota-legend-observed" x1={0} x2={20} y1={0} y2={0}/>
        <text x={27} y={0} dominantBaseline="middle">{t('redesign.alertQuotaPercent')}</text>
        {QUOTA_RISK_THRESHOLDS.map(({ percent, level, label }, index) => <g key={percent} transform={`translate(0, ${19 * (index + 1)})`}>
          <line className="qp-quota-threshold" data-level={level} x1={0} x2={20} y1={0} y2={0}/>
          <text x={27} y={0} dominantBaseline="middle">{value(percent)} · {t(label)}</text>
        </g>)}
      </g>}
    </svg>
    <div className="qp-quota-chart-dates"><span title={stamp(first)}>{f.clock(first)}</span><span title={stamp(last)}>{f.clock(last)}</span></div>
    <details className="qp-quota-samples" onToggle={event => setSamplesOpen(event.currentTarget.open)}><summary>{t('redesign.alertObservedSamples')} ({number.format(samples.length)})</summary>{samplesOpen && <div><table>
      <caption>{title} · {f.window(history.windowKind)}</caption><thead><tr><th scope="col">{t('redesign.alertObservedSamples')}</th><th scope="col">{t('redesign.alertQuotaPercent')}</th><th scope="col">{t('redesign.alertReset')}</th></tr></thead>
      <tbody>{history.segments.flatMap((segment, index) => segment.samples.map((sample, i) => <tr key={`${index}-${i}`} data-at={sample.observedAt} data-value={sample.usedPercent ?? 'unknown'} data-reset={segment.resetAt ?? 'unknown'}>
        <td><time dateTime={new Date(sample.observedAt).toISOString()}>{stamp(sample.observedAt)}</time></td><td>{value(sample.usedPercent)}</td><td>{segment.resetAt === null ? stamp(null) : <time dateTime={new Date(segment.resetAt).toISOString()}>{stamp(segment.resetAt)}</time>}</td>
      </tr>))}</tbody>
    </table></div>}</details>
  </div>;
}
