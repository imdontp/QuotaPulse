import assert from 'node:assert/strict';
import { test } from 'node:test';
import { costProjectionReason } from '../src/redesign/cost-projection.ts';
import { rangeScope } from '../src/redesign/scope.ts';

const now = new Date(2025, 2, 3, 12).getTime();
const totals = { amount: 1, pricedCalls: 3, allCalls: 3, nonCallCalls: 0, pricedTokens: 1, allTokens: 1,
  sessions: 1, unknownCalls: 0, estimatedCalls: 0, knownCacheSavingUsd: 0, knownCacheSavingCalls: 0 };
const month = { basis: 'api' as const, now: now + 4, scope: rangeScope('month', now), totals };

test('a native report always has its own projection reason', () => {
  assert.equal(costProjectionReason({ ...month, basis: 'native', scope: rangeScope('today', now) }, now, true), 'redesign.costNativeProjection');
});

test('month-to-date uses actual local bounds and the request cutoff, allowing time for the daemon response', () => {
  assert.equal(costProjectionReason(month, now, false), 'redesign.costProjectionUnavailable');
  for (const scope of [rangeScope('today', now), { ...month.scope, to: now }, { ...month.scope, to: now + 5 }]) {
    assert.equal(costProjectionReason({ ...month, scope }, now, false), 'redesign.costProjectionMonthRange');
  }
  assert.equal(costProjectionReason({ ...month, now: now - 1 }, now, false), 'redesign.costProjectionMonthRange');
});

test('the first whole local calendar day ends at the start of the second', () => {
  const secondDay = new Date(2025, 2, 2).getTime();
  for (const [requestedAt, expected] of [
    [secondDay - 1, 'redesign.costProjectionFullDay'],
    [secondDay, 'redesign.costProjectionUnavailable'],
  ] as const) {
    const response = { ...month, now: requestedAt + 4, scope: rangeScope('month', requestedAt) };
    assert.equal(costProjectionReason(response, requestedAt, false), expected);
  }
});

test('failed refresh, non-call records and missing API values have specific reasons', () => {
  assert.equal(costProjectionReason(month, now, true), 'redesign.costProjectionRefresh');
  assert.equal(costProjectionReason({ ...month, totals: { ...totals, nonCallCalls: 1 } }, now, false), 'redesign.costProjectionNonCall');
  assert.equal(costProjectionReason({ ...month, totals: { ...totals, pricedCalls: 2 } }, now, false), 'redesign.costProjectionIncompleteValue');
});

test('an empty recorded month cannot certify complete zero usage', () => {
  const empty = { ...month, totals: { ...totals, amount: 0, pricedCalls: 0, allCalls: 0 } };
  assert.equal(costProjectionReason(empty, now, false), 'redesign.costProjectionUnavailable');
});
