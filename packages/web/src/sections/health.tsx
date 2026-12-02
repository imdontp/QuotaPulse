import { useEffect, useRef, useState } from 'react';
import { api, type Health } from '@/api';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { BarList, Empty, ErrorBox } from '@/components/primitives';
import { Skeleton, SkeletonRegion, SkeletonTable } from '@/components/skeleton';
import { age, vendorColor, vendorLabel } from '@/format';
import { VendorIcon } from '@/components/vendor-icon';
import { useFormat } from '@/i18n/format';
import { useT } from '@/i18n';
import { useLiveRefresh } from '@/lib/use-live';
import { cn } from '@/lib/utils';

export function HealthSection() {
  const t = useT();
  const f = useFormat();
  const [h, setH] = useState<Health | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const focusedSource = useRef<string | null>(null);

  useLiveRefresh(() =>
    api
      .health()
      .then((next) => {
        setH(next);
        setErr(null);
      })
      .catch((e) => {
        if (!h) setErr(String(e));
        throw e;
      }),
  []);

  useEffect(() => {
    if (!h) return;
    const scrollToSource = () => {
      const [route, query] = location.hash.slice(1).split('?');
      const params = new URLSearchParams(query);
      const diagnostics = route === 'health' || (route === 'settings' && params.get('section') === 'diagnostics');
      const sourceId = diagnostics ? params.get('source') ?? params.get('source_id') : null;
      if (!sourceId || !/^\d+$/.test(sourceId)) { focusedSource.current = null; return; }
      if (focusedSource.current === sourceId) return;
      const row = document.getElementById(`health-source-${sourceId}`);
      if (!row) return;
      focusedSource.current = sourceId;
      row.scrollIntoView({ block: 'center' });
      row.focus({ preventScroll: true });
    };
    scrollToSource();
    addEventListener('hashchange', scrollToSource);
    return () => removeEventListener('hashchange', scrollToSource);
  }, [h]);

  if (err && !h) return <ErrorBox>{err}</ErrorBox>;
  /*
    A skeleton rather than a centred "loading…" line: this page is two tables and a set of
    diagnostics, and a reader who opened it from the sidebar has to be told what is coming
    in the shape it will arrive in, or the page visibly restructures itself.
  */
  if (!h) {
    return (
      <SkeletonRegion label={t('app.loading')} className="flex flex-col gap-3.5">
        <Skeleton className="h-4 w-32" />
        <Card>
          <CardHeader className="flex-col items-start gap-1">
          <CardTitle as="h2">{t('health.adapters')}</CardTitle>
            <CardDescription className="note">{t('health.adaptersBlurb')}</CardDescription>
          </CardHeader>
          <CardContent><SkeletonTable rows={5} cols={4} /></CardContent>
        </Card>
      </SkeletonRegion>
    );
  }

  const accountDetectionErrors = h.accountDetectionErrors ?? [];
  const transcriptParseWarnings = h.transcriptParseWarnings ?? [];
  return (
    <div className="flex flex-col gap-3.5">
      <Card>
        <CardHeader className="flex-col items-start gap-1">
          <CardTitle as="h2">{t('health.adapters')}</CardTitle>
          <CardDescription className="note">{t('health.adaptersBlurb')}</CardDescription>
        </CardHeader>
        {/*
          The coverage table below has always had an empty branch and this one never did, so
          an install with no discovered harness was shown a seven-column header row over an
          empty body -- the apparatus of an adapter report with nothing in it, and no
          explanation of whether that was a problem or simply the first hour of a new
          machine. It is the same omission the Models view had, in a different costume.
        */}
        {h.sources.length === 0 ? (
          <Empty>{t('health.noAdapters')}</Empty>
        ) : (
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>{t('col.source')}</TableHead>
              <TableHead className="text-right">{t('col.events')}</TableHead>
              <TableHead className="text-right">{t('col.targets')}</TableHead>
              <TableHead className="text-right">{t('col.errors')}</TableHead>
              <TableHead>{t('col.oldest')}</TableHead>
              <TableHead>{t('col.newest')}</TableHead>
              <TableHead>{t('col.lastIngest')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {h.sources.map((s) => (
              <TableRow key={String(s.source_id)} id={`health-source-${s.source_id}`} tabIndex={-1}>
                <TableCell>
                  <div>{String(s.display_name)}</div>
                  <div className="text-muted-foreground/60 font-mono text-[10.5px]">
                    {String(s.root_path)}
                  </div>
                </TableCell>
                <TableCell className="tabular text-right font-mono">
                  {Number(s.events).toLocaleString()}
                </TableCell>
                <TableCell className="tabular text-muted-foreground text-right font-mono">
                  {Number(s.targets).toLocaleString()}
                </TableCell>
                <TableCell
                  className={cn(
                    'tabular text-right font-mono',
                    Number(s.targets_with_error) > 0 ? 'text-crit font-semibold' : 'text-muted-foreground',
                  )}
                >
                  {Number(s.targets_with_error)}
                </TableCell>
                <TableCell className="text-muted-foreground whitespace-nowrap">
                  {f.clock(s.oldest_event_ts as number)}
                </TableCell>
                <TableCell className="text-muted-foreground whitespace-nowrap">
                  {f.clock(s.newest_event_ts as number)}
                </TableCell>
                <TableCell className="text-muted-foreground whitespace-nowrap">
                  {s.last_ok_at
                    ? t('health.ago', { age: age((h.now - Number(s.last_ok_at)) / 1000) })
                    : '--'}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        )}
      </Card>

      <Card>
        <CardHeader className="flex-col items-start gap-1">
          <CardTitle as="h2">{t('health.coverage')}</CardTitle>
          <CardDescription className="note">{t('health.coverageBlurb')}</CardDescription>
        </CardHeader>
        {h.coverage.length === 0 ? (
          <Empty>{t('health.noCoverage')}</Empty>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>{t('col.source')}</TableHead>
                <TableHead className="text-right">{t('health.sessionsCompared')}</TableHead>
                <TableHead className="text-right">{t('health.harnessReports')}</TableHead>
                <TableHead className="text-right">{t('health.weDerived')}</TableHead>
                <TableHead className="text-right">{t('health.coveragePct')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {h.coverage.map((c) => {
                const ratio = c.native_cost > 0 ? (c.our_cost / c.native_cost) * 100 : 0;
                return (
                  <TableRow key={`${c.harness}/${c.profile}`}>
                    <TableCell>
                      {c.harness}/{c.profile}
                    </TableCell>
                    <TableCell className="tabular text-right font-mono">
                      {c.sessions_with_native}
                    </TableCell>
                    <TableCell className="tabular text-right font-mono">{f.money(c.native_cost)}</TableCell>
                    <TableCell className="tabular text-right font-mono">{f.money(c.our_cost)}</TableCell>
                    <TableCell
                      className={cn(
                        'tabular text-right font-mono font-semibold',
                        ratio < 85 ? 'text-warn' : 'text-ok',
                      )}
                    >
                      {ratio.toFixed(1)}%
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Card>

      {h.accountDetectionErrors === undefined && (
        <Card>
          <CardHeader className="flex-col items-start gap-1">
            <CardTitle as="h3">{t('health.accountDetectionErrors')}</CardTitle>
            <CardDescription className="note">{t('health.accountDetectionUnsupported')}</CardDescription>
          </CardHeader>
        </Card>
      )}
      {h.transcriptParseWarnings === undefined && (
        <Card>
          <CardHeader className="flex-col items-start gap-1">
            <CardTitle as="h3">{t('health.transcriptParseWarnings')}</CardTitle>
            <CardDescription className="note">{t('health.transcriptParseUnsupported')}</CardDescription>
          </CardHeader>
        </Card>
      )}

      {/*
        Diagnostics, in ONE card.

        These were two cards that each rendered unconditionally, so a healthy install showed
        two titled boxes whose entire contents were "nothing to report". That is a card
        telling the user a thing is wrong when nothing is, which is worse than saying
        nothing: it trains people to stop reading the card that would have mattered.

        They were not duplicates of `DataStatusStrip`, either, and the survey called them
        that. The strip is the summary -- "2 calls unpriced", "ingest ok" -- and this is the
        detail: which models, how many calls each, which target failed. Summary and detail
        are the same relationship the alert bell and the alert list already have, and the
        detail is worth keeping. What is not worth keeping is paying for two empty boxes.

        So: one card, both lists inside it, and a single line when there is nothing wrong.
        No information is lost -- the empty branches said "all priced" and "no errors", which
        the clear line also says.
      */}
      {(h.unpriced.length > 0 || h.errors.length > 0 || accountDetectionErrors.length > 0 || transcriptParseWarnings.length > 0) ? (
        <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
          {h.unpriced.length > 0 && (
            <Card>
              <CardHeader className="flex-col items-start gap-1">
                <CardTitle as="h3">{t('health.unpricedModels')}</CardTitle>
                <CardDescription className="note">{t('health.unpricedBlurb')}</CardDescription>
                <CardDescription>
                  {t('health.catalogCount', { n: h.pricedModels.toLocaleString() })}
                  {h.catalogPath && (
                    <>
                      {' · '}
                      <span className={h.catalogAgeMs != null && h.catalogAgeMs > 30 * 86_400_000 ? 'text-warn' : undefined}>
                        {h.catalogAgeMs != null
                          ? t('health.catalogAge', { age: age(h.catalogAgeMs / 1000) })
                          : t('health.catalogUnknownAge')}
                      </span>
                      {!h.catalogOwn && <> · {t('health.catalogBorrowed')}</>}
                    </>
                  )}
                  {!h.catalogPath && <> · {t('health.catalogMissing')}</>}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <BarList
                  rows={h.unpriced.map((u) => ({
                    label: u.model,
                    value: u.calls,
                    display: t('health.callsN', { n: u.calls.toLocaleString() }),
                    color: vendorColor(u.vendor ?? 'unknown'),
                    icon: <VendorIcon vendor={u.vendor ?? 'unknown'} label={vendorLabel(u.vendor ?? 'unknown')} />,
                  }))}
                />
              </CardContent>
            </Card>
          )}

          {h.errors.length > 0 && (
            <Card>
              <CardHeader className="flex-col items-start gap-1">
                <CardTitle as="h3">{t('health.ingestErrors')}</CardTitle>
                <CardDescription className="note">{t('health.errorsBlurb')}</CardDescription>
              </CardHeader>
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>{t('col.source')}</TableHead>
                    <TableHead>{t('health.target')}</TableHead>
                    <TableHead className="text-right">{t('health.count')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {h.errors.map((e, i) => (
                    <TableRow key={i}>
                      <TableCell>
                        {String(e.harness)}/{String(e.profile)}
                      </TableCell>
                      <TableCell className="text-muted-foreground/70 font-mono text-[11px]">
                        {String(e.target_key)}
                      </TableCell>
                      <TableCell className="tabular text-right font-mono">
                        {Number(e.error_count)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          )}
          {accountDetectionErrors.length > 0 && (
            <Card>
              <CardHeader className="flex-col items-start gap-1">
                <CardTitle as="h3">{t('health.accountDetectionErrors')}</CardTitle>
                <CardDescription className="note">{t('health.accountDetectionErrorsBlurb')}</CardDescription>
              </CardHeader>
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>{t('col.source')}</TableHead>
                    <TableHead className="text-right">{t('health.count')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {accountDetectionErrors.map(reader => (
                    <TableRow key={reader.source_id}>
                      <TableCell>{reader.display_name} <span className="text-muted-foreground">({reader.harness}/{reader.profile})</span></TableCell>
                      <TableCell className="tabular text-right font-mono">{reader.error_count}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          )}
          {transcriptParseWarnings.length > 0 && (
            <Card data-testid="transcript-parse-warnings">
              <CardHeader className="flex-col items-start gap-1">
                <CardTitle as="h3">{t('health.transcriptParseWarnings')}</CardTitle>
                <CardDescription className="note">{t('health.transcriptParseBlurb')}</CardDescription>
              </CardHeader>
              <Table>
                <TableHeader><TableRow className="hover:bg-transparent">
                  <TableHead>{t('col.source')}</TableHead>
                  <TableHead className="text-right">{t('health.transcriptAffectedFiles')}</TableHead>
                  <TableHead className="text-right">{t('health.transcriptMalformedLines')}</TableHead>
                  <TableHead className="text-right">{t('health.transcriptUnverifiedFiles')}</TableHead>
                </TableRow></TableHeader>
                <TableBody>{transcriptParseWarnings.map(source => (
                  <TableRow key={source.sourceId}>
                    <TableCell>{source.displayName} <span className="text-muted-foreground">({source.harness}/{source.profile})</span>{!source.enabled && <div className="text-muted-foreground">{t('health.transcriptInactive')}</div>}</TableCell>
                    <TableCell className="tabular text-right font-mono">{source.affectedFiles.toLocaleString()}</TableCell>
                    <TableCell className="tabular text-right font-mono">{source.malformedLines.toLocaleString()}</TableCell>
                    <TableCell className="tabular text-right font-mono">{source.unverifiedFiles.toLocaleString()}</TableCell>
                  </TableRow>
                ))}</TableBody>
              </Table>
            </Card>
          )}
        </div>
      ) : (
        <Card>
          <CardHeader className="flex-col items-start gap-1">
            <CardTitle as="h2">{t('health.clear')}</CardTitle>
            <CardDescription className="note">{t('health.clearBlurb')}</CardDescription>
          </CardHeader>
        </Card>
      )}
    </div>
  );
}
