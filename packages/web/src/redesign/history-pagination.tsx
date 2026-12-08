import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useI18n, useT } from '@/i18n';

export const historyPageSizes = [20, 50, 100] as const;
export type HistoryPageSize = (typeof historyPageSizes)[number];

export function HistoryPagination({ offset, limit, pageSize, total, range, locked, busy, onPage, onPageSize }: {
  offset: number;
  limit: number;
  pageSize: HistoryPageSize;
  total: number;
  range: string;
  locked: boolean;
  busy: boolean;
  onPage: (offset: number) => void;
  onPageSize: (size: HistoryPageSize) => void;
}) {
  const t = useT();
  const { lang } = useI18n();
  const pageCount = Math.ceil(total / limit);
  const current = pageCount === 0 ? 1 : Math.floor(offset / limit) + 1;
  const start = Math.max(1, Math.min(current - 2, pageCount - 4));
  const nearby = Array.from({ length: Math.min(5, pageCount) }, (_, index) => start + index);
  const pages = [...new Set([1, ...nearby, pageCount])].filter(page => page > 0 && page <= pageCount);
  const jump = (page: number) => {
    if (!locked && page >= 1 && page <= pageCount && page !== current) onPage((page - 1) * limit);
  };
  const number = (value: number) => value.toLocaleString(lang);
  return <nav className="qp-history-pagination" aria-label={t('history.pagination')} aria-busy={busy || undefined}>
    <span className="qp-history-page-range" aria-live="polite">{range}</span>
    <div className="qp-history-page-controls">
      <button type="button" aria-label={t('history.previous')} aria-disabled={locked || current <= 1} onClick={() => jump(current - 1)}><ChevronLeft size={15} aria-hidden="true"/></button>
      {pages.map((page, index) => <span key={page} className="qp-history-page-item">
        {index > 0 && page > pages[index - 1]! + 1 && <span className="qp-history-page-gap" aria-hidden="true">…</span>}
        <button type="button" aria-label={t('history.goToPage', { page: number(page) })} aria-current={current === page ? 'page' : undefined}
          aria-disabled={locked} onClick={() => jump(page)}>{number(page)}</button>
      </span>)}
      <button type="button" aria-label={t('history.next')} aria-disabled={locked || current >= pageCount} onClick={() => jump(current + 1)}><ChevronRight size={15} aria-hidden="true"/></button>
    </div>
    <select className="qp-history-page-size" aria-label={t('history.rowsPerPage')} value={pageSize} aria-disabled={locked}
      onChange={event => {
        const size = historyPageSizes.find(value => String(value) === event.currentTarget.value);
        if (size && !locked) onPageSize(size);
      }}>
      {historyPageSizes.map(size => <option key={size} value={size}>{t('history.rowsPerPageValue', { count: number(size) })}</option>)}
    </select>
  </nav>;
}
