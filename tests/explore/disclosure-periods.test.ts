import { expect, it } from 'vitest';
import type { PublishedIndex } from '../../src/domain/published-snapshot';
import { chartDisclosurePeriods, disclosureDateQuality } from '../../src/features/explore/disclosure-periods';

function record(disclosure: PublishedIndex['incidents'][number]['disclosure']) {
  return { id: 'fixture', disclosure, organisations: [], geographies: [] };
}

it('accounts for all date precision without assigning bounds to periods', () => {
  const records = [
    record({ earliest: '2024-01-08', latest: '2024-01-08' }),
    record({ earliest: '2024-01-01', latest: '2024-02-01' }),
    record({ earliest: null, latest: '2024-01-01' }),
    record({ earliest: '2024-02-01', latest: null }),
    record(null),
  ];
  expect(disclosureDateQuality(records)).toEqual({ exact: 1, range: 1, upperBound: 1, lowerBound: 1, unknown: 1 });
  expect(chartDisclosurePeriods(records, { days: 0, range: null, year: null }, '2024-03-01', 'month').periods)
    .toEqual([{ start: '2024-01-01', count: 1, partial: false }]);
});

it('starts weeks on Monday and reports gaps and clipped periods', () => {
  const records = [record({ earliest: '2024-01-06', latest: '2024-01-06' }), record({ earliest: '2024-01-17', latest: '2024-01-17' })];
  const scope = { range: { from: '2024-01-03', to: '2024-01-31' }, days: 0 as const, year: null };
  expect(chartDisclosurePeriods(records, scope, '2024-01-17', 'week').periods).toEqual([
    { start: '2024-01-01', count: 1, partial: true },
    { start: '2024-01-08', count: null, partial: false },
    { start: '2024-01-15', count: 1, partial: true },
  ]);
});

it('pages across long archives without creating arbitrarily large charts', () => {
  const records = [record({ earliest: '2021-01-06', latest: '2021-01-06' }), record({ earliest: '2024-01-17', latest: '2024-01-17' })];
  const scope = { days: 0 as const, range: null, year: null };
  const recent = chartDisclosurePeriods(records, scope, '2024-02-01', 'month');
  expect(recent.periods).toHaveLength(12);
  expect(recent.earlierPage).toBe('2023-02-01');
  const older = chartDisclosurePeriods(records, scope, '2024-02-01', 'month', recent.earlierPage!);
  expect(older.periods.at(-1)).toEqual({ start: '2023-01-01', count: null, partial: false });
});
