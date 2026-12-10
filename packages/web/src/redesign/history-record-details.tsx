import type { UsageEventRow } from '@/lib/usage-events';
import { useI18n, useT } from '@/i18n';
import { useFormat } from '@/i18n/format';
import { BarChart3, Database, Folder, ArrowDown, ArrowUp, Zap, ChevronRight, CircleDollarSign, ListTree } from 'lucide-react';
import { DashboardHarnessIcon as HarnessIcon } from './dashboard-marks';
import { VendorIcon } from '@/components/vendor-icon';
import { ProviderMark } from './provider-mark';

function recordAge(timestamp: number, asOf: number | undefined, language: string) {
  if (asOf === undefined || timestamp > asOf) return null;
  const seconds = (asOf - timestamp) / 1000;
  const formatter = new Intl.RelativeTimeFormat(language, { style: 'narrow' });
  if (seconds < 90) return formatter.format(-Math.round(seconds), 'second');
  if (seconds < 5400) return formatter.format(-Math.round(seconds / 60), 'minute');
  if (seconds < 172800) return formatter.format(-Math.round(seconds / 360) / 10, 'hour');
  return formatter.format(-Math.round(seconds / 8640) / 10, 'day');
}

/** Render recorded, allowlisted metadata; never request prompt or source payloads. */
export function HistoryRecordDetails({ row, harnessVendor, basis, asOf }: { asOf?: number; row: UsageEventRow; harnessVendor?: string; basis: string }) {
  const t = useT();
  const f = useFormat();
  const { lang } = useI18n();
  const age = recordAge(row.timestamp_ms, asOf, lang);
  const recordedAt = new Intl.DateTimeFormat(lang === 'th' ? 'th-TH' : 'en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).format(row.timestamp_ms);
  const unknown = t('redesign.unknownValue');
  const count = (value: number) => value.toLocaleString(lang, { maximumFractionDigits: 20 });
  const pricedValue = row.cost_usd !== null && ['native', 'computed', 'estimated'].includes(row.cost_source) ? f.money(row.cost_usd) : unknown;
  const groups = [
    { title: 'history.eventSummary', fields: [] },
    { title: 'history.tokenBreakdown', fields: [
      [t('col.total'), row.total_tokens], [t('col.freshIn'), row.input_tokens],
      [t('col.cacheRead'), row.cached_input_tokens], [t('col.cacheWrite'), row.cache_write_tokens],
      [t('col.output'), row.output_tokens], [t('col.reasoning'), row.reasoning_tokens],
    ] },
    { title: 'history.pricingSource', fields: [
      [t('history.basis'), basis],
      [t('col.value'), pricedValue],
      [t('history.priceProvider'), row.price_provider ?? unknown],
    ] },
    { title: 'history.runtimeMetadata', fields: [
      [t('col.source'), row.source_name], [t('history.session'), row.session_key ?? unknown],
      [t('history.effortDistribution'), row.effort ?? unknown], [t('history.serviceTier'), row.service_tier ?? unknown],
      [t('history.duration'), row.duration_ms !== null ? `${count(row.duration_ms)} ms` : unknown],
      [t('history.subagent'), row.is_subagent === null ? unknown : t(row.is_subagent ? 'history.yes' : 'history.no')],
    ] },
  ] satisfies Array<{ title: Parameters<typeof t>[0]; fields: Array<Array<string | number>> }>;
  const renderGroup = (group: typeof groups[number]) => <section key={group.title} data-group={group.title} aria-label={t(group.title)}>
    {group.title === 'history.eventSummary' || group.title === 'history.tokenBreakdown' ? <h3 className="qp-history-detail-accessible-heading">{t(group.title)}</h3> : null}
    {group.title === 'history.eventSummary' ? <>
      <dl className="qp-history-detail-record-meta">
        <div data-field="1"><dt>{t('history.kind')}</dt><dd className="qp-history-record-kind">{t(`history.${row.grain}`)}</dd></div>
        <div data-field="7"><dt>{t('col.calls')}</dt><dd title={count(row.call_count)} aria-label={String(row.call_count)}>{count(row.call_count)}</dd></div>
        <div data-field="0"><dt>{t('history.recordedAt')}</dt><dd><time dateTime={new Date(row.timestamp_ms).toISOString()}>{recordedAt}</time>{age !== null && <small>{age}</small>}</dd></div>
      </dl>
      <dl className="qp-history-detail-identities">
        <div data-field="2" className="qp-history-detail-identity"><i aria-hidden="true"><Folder size={21}/></i><dt>{t('col.project')}</dt><dd>{row.project ?? t('redesign.unassigned')}</dd></div>
        <div data-field="3" data-harness={row.harness} className="qp-history-detail-identity"><i aria-hidden="true"><HarnessIcon harness={row.harness} vendor={harnessVendor} label={row.harness}/></i><dt>{t('col.harness')}</dt><dd>{row.harness}</dd></div>
        <div data-field="4" className="qp-history-detail-identity"><i aria-hidden="true"><ProviderMark vendor={row.provider ?? 'unknown'}/></i><dt>{t('history.provider')}</dt><dd>{row.provider === '' ? t('history.emptyIdentity') : row.provider ?? unknown}</dd></div>
        <div data-field="6" className="qp-history-detail-identity qp-history-detail-model"><i aria-hidden="true"><VendorIcon vendor={row.vendor}/></i><dt>{t('col.model')}</dt><dd>{row.model === '' ? t('history.emptyIdentity') : row.model ?? unknown}</dd><dt className="qp-history-detail-maker-label">{t('history.vendor')}</dt><dd className="qp-history-detail-maker-value"><span aria-hidden="true">{t('history.vendor')}: </span>{row.vendor}</dd></div>
      </dl>
    </> : <dl>{group.fields.map(([label, value], index) => {
      const token = group.title === 'history.tokenBreakdown' && typeof value === 'number';
      const tokenIcons = [BarChart3, ArrowDown, Database, Database, ArrowUp, Zap];
      const TokenIcon = tokenIcons[index];
      return <div key={String(label)}>
        <dt>{label}</dt><dd title={token ? count(value) : undefined} aria-label={token ? String(value) : undefined}>{token ? <><TokenIcon size={12} aria-hidden="true"/><span>{f.tokens(value)}</span></> : value}</dd>
      </div>;
    })}</dl>}
    {group.title === 'history.pricingSource' && <p className="qp-history-detail-coverage">{t('history.coverage')}</p>}
    {group.title === 'history.tokenBreakdown' && row.total_tokens !== row.input_tokens + row.cached_input_tokens + row.cache_write_tokens + row.output_tokens && <p className="qp-footnote">{t('history.partialBreakdown')}</p>}
  </section>;
  return <div className="qp-history-detail-groups">
    <div className="qp-history-detail-summary">{groups.slice(0, 2).map(renderGroup)}</div>
    {groups.slice(2).map(group => {
      const pricing = group.title === 'history.pricingSource';
      return <details className="qp-history-detail-fold" key={group.title}>
        <summary>
          {pricing ? <CircleDollarSign size={16} aria-hidden="true"/> : <ListTree size={16} aria-hidden="true"/>}
          <span>{t(group.title)}</span>
          {pricing && <small title={basis}>{pricedValue}</small>}
          <ChevronRight size={15} className="qp-history-detail-chevron" aria-hidden="true"/>
        </summary>
        {renderGroup(group)}
      </details>;
    })}
  </div>;
}
