import type { CostAnalysisResponse } from '@/api';
import { rangeScope } from './scope';

export function costProjectionReason(data: Pick<CostAnalysisResponse, 'basis' | 'now' | 'scope' | 'totals'>, requestedAt: number, refreshFailed: boolean) {
  if (data.basis === 'native') return 'redesign.costNativeProjection';

  const { from, to } = data.scope;
  const month = rangeScope('month', data.now);
  if (from !== month.from || to !== requestedAt + 1 || to > month.to) {
    return 'redesign.costProjectionMonthRange';
  }

  const firstFullDayEnd = new Date(month.from);
  firstFullDayEnd.setDate(firstFullDayEnd.getDate() + 1);
  if (to - 1 < firstFullDayEnd.getTime()) return 'redesign.costProjectionFullDay';
  if (refreshFailed) return 'redesign.costProjectionRefresh';
  if (data.totals.nonCallCalls > 0) return 'redesign.costProjectionNonCall';
  if (data.totals.pricedCalls < data.totals.allCalls) return 'redesign.costProjectionIncompleteValue';

  // Complete pricing among recorded calls cannot establish complete reader coverage.
  return 'redesign.costProjectionUnavailable';
}
