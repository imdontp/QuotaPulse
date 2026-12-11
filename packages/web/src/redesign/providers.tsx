import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import { Activity, MoreHorizontal, RefreshCw, ShieldCheck } from 'lucide-react';
import { DashboardHarnessIcon as HarnessIcon } from './dashboard-marks';
import { SubscriptionMark } from './dashboard-marks';
import { isExpired, primaryLimits, windowRank, type WindowReadings } from '@/format';
import { api, type AccountState, type Limit, type Overview, type QuotaFreshness, type SourceStatus, type SubscriptionStatus } from '@/api';
import { useI18n, useT } from '@/i18n';
import { useFormat } from '@/i18n/format';
import { useLiveRefresh, useRefreshStatus } from '@/lib/use-live';
import { useTheme } from '@/lib/use-theme';
import { RedesignShell } from './shell';
import './providers.css';
import { providerSelectionMotionKey } from './provider-selection-motion';
import { useProviderSelectionMotion } from './use-provider-selection-motion';
import type { ModelSelectionIntent } from './model-selection-motion';
import { SectionMark } from './section-mark';
import { PageHeading } from './page-heading';
import { HeadingReferenceIcon } from './heading-reference-icon';
import { InitialRegion, type InitialRegionState } from './initial-region';
import { AggregatePresenceLedger } from './aggregate-presence-motion';
import { useAggregatePresenceMotion } from './use-aggregate-presence-motion';
import type { LiveRecordBatch } from './live-record-motion';

interface OwnerCard {
  key: string;
  title: string;
  state: AccountState;
  subscription: SubscriptionStatus | null;
  sources: SourceStatus[];
  linked: string[];
  readings: Array<WindowReadings<Limit>>;
  hidden: boolean;
}
function routeState() {
  const params = new URLSearchParams(location.hash.split('?')[1] ?? '');
  const source = Number(params.get('source') ?? params.get('source_id'));
  return { owner: params.get('owner'), window: params.get('window'), section: params.get('section'), source: Number.isSafeInteger(source) && source > 0 ? source : null };
}
function ownerKey(limit: Limit) { return limit.subscription_key ?? limit.account_key ?? `source:${limit.source_id}`; }

function unavailableReading(reading: Limit | undefined, now: number) {
  if (!reading || reading.used_percent === null || !Number.isFinite(reading.used_percent) || reading.used_percent < 0) return 'redesign.providerComparisonMissing';
  if (!Number.isFinite(reading.observed_at) || !Number.isFinite(reading.last_seen_at)
    || reading.observed_at > now || reading.last_seen_at > now) return 'redesign.providerComparisonInvalidTime';
  if (isExpired(reading, now)) return 'redesign.providerComparisonExpired';
  return null;
}

export function ProductionProviders() {
  const t = useT();
  const f = useFormat();
  const { lang, setLang } = useI18n();
  const [theme, toggleTheme] = useTheme();
  const [route, setRoute] = useState(routeState);
  const [inspectorOpen, setInspectorOpen] = useState(Boolean(route.owner || route.source));
  const [overview, setOverview] = useState<Overview | null>(null);
  const [presenceBatch, setPresenceBatch] = useState<LiveRecordBatch | undefined>();
  const [presenceLedger] = useState(() => new AggregatePresenceLedger());
  const acceptedSerial = useRef(0);
  const mounted = useRef(true);
  const [error, setError] = useState<string | null>(null);
  const [queryRetry, setQueryRetry] = useState(0);
  const [queryBusy, setQueryBusy] = useState(false);
  const refresh = useRefreshStatus();
  const motionOpener = useRef<HTMLElement | null>(null);
  const inspectorOpener = useRef<HTMLButtonElement | null>(null);
  const inspectorSummary = useRef<HTMLElement | null>(null);
  const pendingInspectorFocus = useRef(false);
  const presenceRegion = useRef<HTMLElement>(null);
  const motionDetail = useRef<HTMLElement>(null);
  const [motionIntent, setMotionIntent] = useState<ModelSelectionIntent | null>(null);
  useEffect(() => {
    mounted.current = true;
    const sync = () => { if (location.hash.slice(1).split('?')[0] === 'providers') { const next = routeState(); setRoute(next); if (next.owner || next.source) setInspectorOpen(true); } };
    addEventListener('hashchange', sync);
    return () => { mounted.current = false; removeEventListener('hashchange', sync); };
  }, []);
  const update = (patch: Partial<typeof route>) => {
    const next = { ...route, ...patch };
    if (patch.owner || patch.source) setInspectorOpen(true);
    const params = new URLSearchParams();
    if (next.owner) params.set('owner', next.owner);
    if (next.window) params.set('window', next.window);
    if (next.section) params.set('section', next.section);
    if (next.source) params.set('source', String(next.source));
    history.replaceState(null, '', `${location.pathname}${location.search}#providers${params.size ? `?${params}` : ''}`);
    setRoute(next);
  };
  useLiveRefresh(async context => {
    const requestEligibility = presenceLedger.snapshot();
    setQueryBusy(true);
    try {
      const result = await api.overview();
      if (mounted.current) {
        setOverview(result);
        setPresenceBatch({ serial: ++acceptedSerial.current, reason: context.reason, requestEligibility });
        setError(null);
      }
    }
    catch (cause) { if (!mounted.current) return; setError(String(cause)); throw cause; }
    finally { if (mounted.current) setQueryBusy(false); }
  }, [queryRetry]);
  const now = overview?.now ?? Date.now();
  const allReadings = overview ? primaryLimits(overview.limits, now) : [];
  const cards: OwnerCard[] = overview ? [
    ...overview.subscriptions.map(subscription => {
      const key = subscription.subscription_key;
      return { key, title: subscription.subscription_display_name, state: subscription.state,
        subscription, sources: overview.sourceStatus.filter(source => source.account_key === key || source.account_key === subscription.account_key),
        linked: [...new Set(subscription.owners.map(owner => `${owner.harness}/${owner.profile}`))],
        readings: allReadings.filter(({ primary }) => ownerKey(primary) === key),
        hidden: overview.settings.hidden_subscriptions.includes(key) };
    }),
    ...overview.sourceStatus.filter(source => source.account_key === null).map(source => ({
      key: `source:${source.source_id}`, title: source.display_name, state: source.account_state,
      subscription: null, sources: [source], linked: [`${source.harness}/${source.profile}`],
      readings: allReadings.filter(({ primary }) => ownerKey(primary) === `source:${source.source_id}`), hidden: false,
    })),
  ] : [];
  // Lead with published, usable quota facts, then historical/unknown readings.
  // Stable sorting retains the API order within each tier and every owner key.
  const readingPriority = (card: OwnerCard) => card.readings.some(({ primary }) =>
    unavailableReading(primary, now) === null) ? 0 : card.readings.length > 0 ? 1 : 2;
  cards.sort((a, b) => readingPriority(a) - readingPriority(b));
  const selected = cards.find(card => card.key === route.owner) ?? cards.find(card => card.sources.some(source => source.source_id === route.source)) ?? cards[0];
  const motionContext = JSON.stringify([route.window, route.section, route.source]);
  const cancelPresence = useAggregatePresenceMotion(presenceRegion, presenceLedger, {
    batch: presenceBatch, context: JSON.stringify([lang, theme]), universe: cards.map(card => card.key), page: cards.map(card => card.key),
    enabled: !!overview && !error, hasSnapshot: !!overview, mounted: !!overview,
    selectionSerial: motionIntent?.serial ?? 0, selectionKey: selected?.key ?? null,
    attribute: 'data-provider-motion-owner', selector: '[data-provider-motion-owner]',
  });
  useLayoutEffect(() => {
    if (!inspectorOpen || !pendingInspectorFocus.current || !inspectorSummary.current) return;
    pendingInspectorFocus.current = false;
    inspectorSummary.current.focus();
  }, [inspectorOpen, motionIntent]);
  useProviderSelectionMotion(motionOpener, motionDetail, selected?.key, inspectorOpen, motionContext, motionIntent, !!overview && !error);
  const chooseOwner = (card: OwnerCard, event: MouseEvent<HTMLButtonElement>) => {
    const intent = selected?.key !== card.key || !inspectorOpen;
    inspectorOpener.current = event.currentTarget;
    if (intent) {
      pendingInspectorFocus.current = true;
      cancelPresence(card.key);
      motionOpener.current = event.currentTarget.closest<HTMLElement>('[data-provider-motion-owner]');
      setMotionIntent(prior => ({ serial: (prior?.serial ?? 0) + 1, key: providerSelectionMotionKey(card.key, true)!, contextKey: motionContext }));
    } else inspectorSummary.current?.focus();
    update({ owner: card.key });
  };
  const loaded = overview !== null;
  useEffect(() => {
    if (loaded && route.section === 'quotas') document.getElementById('provider-quotas')?.scrollIntoView({ block: 'start' });
  }, [loaded, route.section]);
  const kinds = [...new Set(allReadings.map(({ primary }) => primary.window_kind))].sort((a, b) => windowRank(a) - windowRank(b));
  const kind = route.window && kinds.includes(route.window) ? route.window : kinds.includes('monthly') ? 'monthly' : kinds[0];
  const comparable: Array<{ card: OwnerCard; reading: Limit }> = [];
  const excluded: Array<{ card: OwnerCard; reason: NonNullable<ReturnType<typeof unavailableReading>> }> = [];
  for (const card of cards) {
    const reading = card.readings.find(({ primary }) => primary.window_kind === kind)?.primary;
    const reason = unavailableReading(reading, now);
    if (reason) excluded.push({ card, reason });
    else if (reading) comparable.push({ card, reading });
  }
  const formatCount = new Intl.NumberFormat(lang === 'th' ? 'th-TH' : 'en-US');
  const readerCounts = { fresh: 0, review: 0, error: 0 };
  for (const source of overview?.sourceStatus ?? []) {
    if (!source.enabled) continue;
    if (source.telemetry.reason === 'reader_error') readerCounts.error++;
    else if (source.telemetry.latest_quota_at !== null && source.telemetry.latest_quota_at <= now
      && source.telemetry.reason !== 'cached_only'
      && (source.telemetry.freshness === 'live' || source.telemetry.freshness === 'recent')) readerCounts.fresh++;
    else readerCounts.review++;
  }
  const stateLabel = (state: AccountState) => t(state === 'active' ? 'redesign.providerActive' : state === 'stale' ? 'redesign.providerStale' : state === 'inactive' ? 'redesign.providerInactive' : state === 'waiting' ? 'redesign.providerWaiting' : 'redesign.providerUnavailable');
  const freshnessLabel = (freshness: QuotaFreshness) => t(({ live: 'redesign.providerFreshLive', recent: 'redesign.providerFreshRecent', stale: 'redesign.providerFreshStale', expired: 'redesign.providerFreshExpired', mixed: 'redesign.providerFreshMixed', unknown: 'redesign.providerFreshUnknown' } as const)[freshness]);
  const age = (at: number | null) => at === null || at > now ? t('redesign.unknownValue') : f.age((now - at) / 1000);
  const date = (at: number | null, futureAllowed = false) => at === null || !Number.isFinite(at) || (!futureAllowed && at > now) ? t('redesign.unknownValue') : f.clock(at);
  const used = (reading: Limit) => unavailableReading(reading, now) === null ? reading.used_percent : null;
  const manageHref = (card: OwnerCard) => card.subscription ? `#settings?subscription=${encodeURIComponent(card.key)}` : `#settings?section=diagnostics&source=${card.sources[0]?.source_id ?? ''}`;

  const initialState: InitialRegionState = {
    kind: error ? 'error' : 'loading', label: t(error ? 'app.couldNotLoad' : 'app.loading'), detail: error ?? undefined,
    retryLabel: t('app.retry'), retrying: queryBusy,
    onRetry: () => { document.getElementById('providers')?.focus({ preventScroll: true }); setError(null); setQueryRetry(value => value + 1); },
  };
  return <RedesignShell quickStatsScope={overview ? undefined : null} active="providers" theme={theme} language={lang} onTheme={toggleTheme} onLanguage={() => setLang(lang === 'en' ? 'th' : 'en')} t={t} testId="production-providers">
    <header className="qp-provider-header"><PageHeading icon={<HeadingReferenceIcon kind="providers"/>} title={t('redesign.providerHeading')} subtitle={t('redesign.providerSubtitle')}/><div className="qp-provider-actions"><button onClick={() => overview ? void refresh.refreshNow() : initialState.onRetry()} disabled={refresh.refreshing || (!overview && queryBusy)}><RefreshCw size={16}/>{t('app.refreshNow')}</button><a href="#settings?section=diagnostics" aria-label={t('redesign.providerDiagnostics')} title={t('redesign.providerDiagnostics')}><MoreHorizontal size={18} aria-hidden="true"/></a></div></header>
    {overview && error && <p className="qp-provider-error" role="status">{t('redesign.staleSnapshot')} · {error}</p>}
    {!overview ? <>
      <section ref={presenceRegion} className="qp-provider-grid" aria-label={t('redesign.providerHeading')}>{Array.from({ length: 4 }, (_, index) => <InitialRegion key={index} id={`providers-card-${index}`} label={t('redesign.providerHeading')} state={initialState} status={index === 0} className="qp-provider-card qp-provider-card-pending"/>)}</section>
      <div className="qp-provider-bottom">
        <div id="provider-quotas"><InitialRegion id="providers-comparison" label={t('redesign.providerComparison')} state={initialState} className="qp-provider-comparison"/></div>
        <InitialRegion id="providers-health" label={t('redesign.providerReaderHealth')} state={initialState} className="qp-provider-health" slots={5}/>
      </div>
      <InitialRegion id="providers-inspector" label={t('redesign.providerDetails')} state={initialState} className={`qp-provider-inspector-pending${inspectorOpen ? ' qp-provider-inspector-pending-open' : ''}`}/>
    </> : <>
      <section ref={presenceRegion} className="qp-provider-grid" aria-label={t('redesign.providerHeading')}>
        {cards.length === 0 && <p className="qp-panel qp-provider-account-empty">{t('redesign.providerNoAccounts')}</p>}
        {cards.map(card => <article key={card.key} className="qp-panel qp-provider-card" data-provider-motion-owner={card.key} data-vendor={card.subscription?.provider ?? card.sources[0]?.vendor ?? 'unknown'} data-has-quota={card.readings.length > 0} data-window-count={card.readings.length} data-selected={selected?.key === card.key}>
        <div className="qp-provider-card-head"><span className="qp-provider-icon" aria-hidden="true"><SubscriptionMark framed={false} vendor={card.subscription?.provider ?? card.sources[0]?.vendor ?? 'unknown'}/></span><div className="qp-provider-card-copy"><button aria-pressed={selected?.key === card.key} onClick={event => chooseOwner(card, event)}>{card.title}</button><p className="qp-provider-linked">{t('redesign.providerLinked')}: {card.linked.join(', ') || t('redesign.unknownValue')}</p></div><span className="qp-provider-state" data-state={card.sources.length > 0 && card.sources.every(source => !source.enabled) ? 'inactive' : card.state}>{card.sources.length > 0 && card.sources.every(source => !source.enabled) ? t('redesign.providerInactive') : stateLabel(card.state)}</span></div>
        {card.hidden && <p className="qp-provider-hidden">{t('redesign.providerHidden')}</p>}
        <div className="qp-provider-windows">{card.readings.length === 0 ? <p>{t('redesign.providerNoQuota')}</p> : card.readings.map(({ primary }) => {
          const reason = unavailableReading(primary, now);
          const value = reason ? null : primary.used_percent;
          return <div key={primary.window_kind} data-window-kind={primary.window_kind} title={`${primary.origin} · ${age(primary.observed_at)} · ${date(primary.resets_at, true)}`}><span>{f.window(primary.window_kind)}</span><strong>{value === null ? t('redesign.providerUnavailable') : f.pct(value)}</strong><span className="qp-bar"><span style={{ width: `${Math.max(0, Math.min(100, value ?? 0))}%` }}/></span><small>{value === null ? t(reason ?? 'redesign.providerComparisonMissing') : <><span>{t('redesign.providerReset')}</span><b>{f.countdown(primary.resets_at, now)}</b></>}</small></div>;
        })}</div>
        <footer>{card.readings.length > 0 && <div className="qp-provider-provenance"><small>{t('redesign.providerOrigin')}: {[...new Set(card.readings.map(({ primary }) => primary.origin))].join(', ')}</small><small className="qp-provider-confirmed"><RefreshCw size={12} aria-hidden="true"/>{t('redesign.providerLatestConfirmed')}: {age(Math.max(...card.readings.map(({ primary }) => primary.last_seen_at)))}</small></div>}<span>{card.sources.length} {t('redesign.providerReader')}</span><a href={manageHref(card)}>{card.subscription ? t('redesign.providerManage') : t('redesign.providerDiagnostics')}</a></footer>
      </article>)}</section>
      <div className="qp-provider-bottom">
        <section id="provider-quotas" className="qp-panel qp-provider-comparison">
          <div className="qp-provider-section-head"><h2><SectionMark icon={<Activity/>}/>{t('redesign.providerComparison')}</h2>{kinds.length > 0 && <label>{t('redesign.projectRange')}<select value={kind} onChange={event => update({ window: event.target.value })}>{kinds.map(value => <option key={value} value={value}>{f.window(value)}</option>)}</select></label>}</div>
          <div className="qp-provider-comparison-meta">
            <p className="qp-footnote">{t('redesign.providerComparisonNote')}</p>
            {cards.length > 0 && (excluded.length === 0 ? <span className="qp-footnote">{formatCount.format(0)} {t('redesign.providerExcluded')}</span>
              : <details className="qp-provider-exclusions">
                <summary>{formatCount.format(excluded.length)} {t('redesign.providerExcluded')}</summary>
                <ul>{excluded.map(({ card, reason }) => <li key={card.key}>
                  <button type="button" aria-pressed={selected?.key === card.key} onClick={event => chooseOwner(card, event)}>{card.title}</button>
                  <span>{t(reason)}</span>
                </li>)}</ul>
              </details>)}
          </div>
          {comparable.length === 0 ? <p>{t('redesign.providerNoComparison')}</p> : <div className="qp-provider-comparison-chart"><div className="qp-provider-axis" aria-hidden="true">{[100, 75, 50, 25, 0].map(value => <span key={value} style={{ top: `${100 - value}%` }}>{f.pct(value)}</span>)}</div><ol>{comparable.map(({ card, reading }) => <li key={card.key} data-provider-motion-owner={card.key} data-vendor={card.subscription?.provider ?? card.sources[0]?.vendor ?? 'unknown'}><button aria-pressed={selected?.key === card.key} onClick={event => chooseOwner(card, event)}><span aria-hidden="true"><SubscriptionMark vendor={card.subscription?.provider ?? card.sources[0]?.vendor ?? 'unknown'}/></span><span className="qp-provider-comparison-name" title={card.title}>{card.title}</span></button><span className="qp-bar" aria-hidden="true" data-empty={(reading.used_percent ?? 0) <= 0} style={{ '--qp-quota-used': `${Math.max(0, Math.min(100, reading.used_percent ?? 0))}%` } as CSSProperties}><span/></span><strong style={{ '--qp-value-top': `calc(var(--qp-provider-plot-height, 144px) * ${1 - Math.max(0, Math.min(100, reading.used_percent ?? 0)) / 100})` } as CSSProperties}>{f.pct(reading.used_percent)}</strong></li>)}</ol></div>}
        </section>
        <section className="qp-panel qp-provider-health">
          <div className="qp-provider-health-heading">
              <div className="qp-provider-health-copy">
                <h2><SectionMark icon={<ShieldCheck/>}/>{t('redesign.providerReaderHealth')}</h2>
                <p className="qp-footnote">{t('redesign.providerReaderNote')}</p>
              </div>
            {overview.sourceStatus.some(source => source.enabled) && <ul className="qp-provider-health-summary" aria-label={t('redesign.providerEnabledReaders')}>
              <li data-status="fresh">{t('redesign.providerReaderFresh')} <strong>{formatCount.format(readerCounts.fresh)}</strong></li>
              <li data-status="review">{t('redesign.providerReaderNeedsReview')} <strong>{formatCount.format(readerCounts.review)}</strong></li>
              <li data-status="error" title={t('redesign.liveReaderErrors')}>{t('redesign.providerReaderErrors')} <strong>{formatCount.format(readerCounts.error)}</strong></li>
            </ul>}
          </div>
          {overview.sourceStatus.length === 0 ? <p className="qp-provider-reader-empty">{t('redesign.providerNoReaders')}</p> :
          <div className="qp-provider-table" tabIndex={0} role="region" aria-label={t('redesign.providerReaderHealth')}>
              <table><thead><tr><th scope="col">{t('redesign.providerReader')}</th><th scope="col">{t('redesign.providerOwner')}</th><th scope="col">{t('redesign.providerState')}</th><th scope="col">{t('redesign.providerFreshness')}</th><th scope="col">{t('redesign.providerAge')}</th><th scope="col">{t('redesign.providerSamples')}</th></tr></thead>
            <tbody>{overview.sourceStatus.map(source => <tr key={source.source_id}>
              <td><span className="qp-provider-reader-identity"><HarnessIcon harness={source.harness} vendor={overview.harnesses.find(harness => harness.harness === source.harness)?.vendor}/>{source.display_name}</span><small>{source.harness}/{source.profile}</small></td>
              <td>{cards.find(card => card.sources.some(item => item.source_id === source.source_id))?.title ?? t('redesign.unknownValue')}</td>
              <td>{source.enabled ? stateLabel(source.account_state) : t('redesign.providerInactive')}
                {source.enabled && source.telemetry.reason === 'reader_error' && <small className="qp-provider-reader-error">{t('redesign.providerReaderError')}</small>}
              </td>
              <td><span className="qp-provider-freshness" data-freshness={source.telemetry.freshness}>{freshnessLabel(source.telemetry.freshness)}</span></td>
              <td>{age(source.last_limit_at)}</td><td>{source.limit_samples}</td>
            </tr>)}</tbody></table>
          </div>}
        </section>
      </div>
      {selected && <details className="qp-provider-inspector" open={inspectorOpen} onToggle={event => setInspectorOpen(event.currentTarget.open)}
        onKeyDown={event => {
          if (event.key !== 'Escape' || !inspectorOpen) return;
          event.preventDefault();
          setInspectorOpen(false);
          const opener = inspectorOpener.current;
          (opener?.isConnected ? opener : inspectorSummary.current)?.focus();
        }}><summary ref={inspectorSummary}>{t('redesign.providerDetails')}: {selected.title}</summary><section ref={motionDetail} data-provider-selection-detail={selected.key} className="qp-panel qp-provider-detail" aria-label={t('redesign.providerDetails')}><div className="qp-provider-section-head"><h2>{t('redesign.providerDetails')}: {selected.title}</h2><a href={manageHref(selected)}>{selected.subscription ? t('redesign.providerManage') : t('redesign.providerDiagnostics')}</a></div>
        <p>{t('redesign.providerLinked')}: {selected.linked.join(', ') || t('redesign.unknownValue')}</p>
        {selected.readings.length === 0 ? <p>{t('redesign.providerNoQuota')}</p> : <div className="qp-provider-detail-windows">{selected.readings.map(({ primary, superseded }) => <div key={primary.window_kind}><h3>{f.window(primary.window_kind)} · {used(primary) === null ? t('redesign.providerUnavailable') : f.pct(used(primary))}</h3><dl><dt>{t('redesign.providerOrigin')}</dt><dd>{primary.origin}</dd><dt>{t('redesign.providerObserved')}</dt><dd>{date(primary.observed_at)} · {age(primary.observed_at)}</dd><dt>{t('redesign.providerConfirmed')}</dt><dd>{date(primary.last_seen_at)} · {age(primary.last_seen_at)}</dd><dt>{t('redesign.providerReset')}</dt><dd>{date(primary.resets_at, true)}</dd></dl>{superseded.length > 0 && <details><summary>{t('redesign.providerOtherReaders')} ({superseded.length})</summary><ul>{superseded.map(reader => <li key={`${reader.source_id}-${reader.origin}`}>{reader.display_name} · {reader.origin} · {date(reader.observed_at)}</li>)}</ul></details>}</div>)}</div>}
      </section></details>}
    </>}
  </RedesignShell>;
}
