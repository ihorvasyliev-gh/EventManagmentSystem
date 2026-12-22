import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isInRange, paramsOfRange, quickRanges, rangeFromParams, rangeLabel } from '../utils/dateFilter.ts';
import { resultInstances } from '../utils/agenda.ts';
import type { Event } from '../types.ts';

const NOW = new Date(2026, 11, 22, 15);

test('a date filter goes into the address and comes back the same', () => {
  for (const { start, end } of quickRanges(NOW)) {
    const back = rangeFromParams(new URLSearchParams(paramsOfRange({ start, end })));
    assert.deepEqual(back, { start, end });
  }
  assert.deepEqual(paramsOfRange({ start: new Date(2026, 11, 22), end: new Date(2026, 11, 23) }), { from: '2026-12-22', to: '2026-12-22' });
  assert.deepEqual(rangeFromParams(new URLSearchParams('from=2026-12-22')), { start: new Date(2026, 11, 22) });
  assert.equal(rangeFromParams(new URLSearchParams('from=2026-02-31&to=soon')), undefined);
});

test('a date filter is named the way it was picked', () => {
  assert.equal(rangeLabel(quickRanges(NOW)[1], NOW), 'This week');
  assert.equal(rangeLabel({ start: new Date(2026, 11, 22), end: new Date(2027, 0, 4) }, NOW), '22 Dec – 3 Jan 2027');
  assert.equal(rangeLabel({ start: new Date(2026, 11, 25), end: new Date(2026, 11, 26) }, NOW), '25 Dec');
  assert.equal(rangeLabel({ start: new Date(2026, 11, 25) }, NOW), 'From 25 Dec');
  assert.equal(rangeLabel({ end: new Date(2026, 11, 26) }, NOW), 'Until 25 Dec');
});

test('an exhibition that began before the period is listed in it, like it is counted', () => {
  const exhibition: Event = {
    id: 'x', title: 'Exhibition', description: '', location: 'Library', status: 'published', createdAt: NOW,
    date: new Date(2026, 11, 18, 9), endDate: new Date(2026, 11, 23, 17)
  };
  const [, week] = quickRanges(NOW);
  assert.ok(isInRange(exhibition, week));
  assert.ok(!isInRange(exhibition, { start: new Date(2026, 11, 24) }));
  assert.equal(resultInstances([exhibition], { today: new Date(2026, 11, 22), dateRange: week }).upcoming.length, 1);
});
