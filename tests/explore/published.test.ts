import { describe, expect, it } from 'vitest';
import { publishedMonthlyCounts, publishedSectorCounts, selectPublishedRecords, snapshotDay } from '../../src/features/explore/published';
import { defaultView } from '../../src/features/explore/view';
import type { PublishedIndex } from '../../src/domain/published-snapshot';
type Incident = PublishedIndex['incidents'][number];
const base: Incident = { id: 'one', disclosure: { earliest: '2024-01-01', latest: '2024-01-01' }, organisations: [], geographies: [{ role: 'affected_geography', country: 'AU', region: null }] };
const unknown: Incident = { ...base, id: 'unknown', disclosure: null };
const headquarters: Incident = { ...base, id: 'hq', geographies: [{ role: 'headquarters', country: 'AU', region: null }] };

describe('published disclosure selection', () => {
  it('uses the UTC cutoff and keeps unnamed incidents when the search is empty', () => {
    const view = { ...defaultView, days: 1 as const };
    expect(snapshotDay('2024-01-02T01:00:00+11:00')).toBe('2024-01-01');
    expect(selectPublishedRecords([base, unknown, headquarters], '2024-01-02T01:00:00+11:00', view).map(item => item.id)).toEqual(['one']);
    expect(selectPublishedRecords([base], '2024-01-02T01:00:00+11:00', { ...view, query: 'name' })).toEqual([]);
  });
  it('keeps unknown dates in all dates but never assigns them to a month', () => {
    const range: Incident = { ...base, id: 'range', disclosure: { earliest: '2023-12-01', latest: '2024-01-01' } };
    const selection = selectPublishedRecords([base, unknown, range], '2024-01-02T00:00:00Z', { ...defaultView, days: 0 });
    expect(selection).toHaveLength(3);
    expect(publishedMonthlyCounts(selection)).toEqual([{ month: '2024-01', count: 1 }]);
  });
  it('filters regions only by explicitly affected geography, never headquarters or country alone', () => {
    const affected: Incident = { ...base, id: 'northland', geographies: [{ role: 'affected_geography', country: 'NZ', region: 'NZ-NTL' }] };
    const countryOnly: Incident = { ...base, id: 'country', geographies: [{ role: 'affected_geography', country: 'NZ', region: null }] };
    const hq: Incident = { ...base, id: 'headquarters', geographies: [{ role: 'headquarters', country: 'NZ', region: 'NZ-NTL' }] };
    const view = { ...defaultView, country: 'NZL', region: 'NZ-REGC-01', days: 0 as const };
    expect(selectPublishedRecords([affected, countryOnly, hq], '2024-01-02T00:00:00Z', view).map(item => item.id)).toEqual(['northland']);
    expect(selectPublishedRecords([affected, countryOnly, hq], '2024-01-02T00:00:00Z', { ...view, region: 'NZ-REGC-99' })).toEqual([]);
  });
  it('filters Australian states only from explicit affected-region associations', () => {
    const affected: Incident = { ...base, id: 'nsw', geographies: [{ role: 'affected_geography', country: 'AU', region: 'AU-NSW' }] };
    const hq: Incident = { ...base, id: 'hq-nsw', geographies: [{ role: 'headquarters', country: 'AU', region: 'AU-NSW' }] };
    const view = { ...defaultView, country: 'AUS', region: 'AU-STE-1', days: 0 as const };
    expect(selectPublishedRecords([affected, base, hq], '2024-01-02T00:00:00Z', view).map(item => item.id)).toEqual(['nsw']);
    expect(selectPublishedRecords([affected, base], '2024-01-02T00:00:00Z', { ...view, region: 'AU-STE-9' })).toEqual([]);
  });
  it('uses calendar-year filters and sorts exact disclosures newest first without guessing uncertain dates', () => {
    const early: Incident = { ...base, id: 'early', disclosure: { earliest: '2023-12-31', latest: '2023-12-31' } };
    const later: Incident = { ...base, id: 'later', disclosure: { earliest: '2024-01-02', latest: '2024-01-02' } };
    const view = { ...defaultView, days: 0 as const };
    expect(selectPublishedRecords([unknown, early, base, later], '2024-01-03T00:00:00Z', view).map(item => item.id)).toEqual(['later', 'one', 'early', 'unknown']);
    expect(selectPublishedRecords([early, unknown, base, later], '2024-01-03T00:00:00Z', { ...view, year: '2024' }).map(item => item.id)).toEqual(['later', 'one']);
  });
  it('includes custom boundaries but excludes imprecise dates and records after the cutoff', () => {
    const future: Incident = { ...base, id: 'future', disclosure: { earliest: '2024-01-02', latest: '2024-01-02' } };
    const view = { ...defaultView, days: 0 as const, range: { from: '2024-01-01', to: '2024-01-02' } };
    const selected = selectPublishedRecords([base, unknown, future], '2024-01-01T12:00:00Z', view);
    expect(selected.map(item => item.id)).toEqual(['one']);
    expect(publishedMonthlyCounts(selected)).toEqual([{ month: '2024-01', count: 1 }]);
  });
  it('counts affected sectors once per incident and preserves partial unknowns without counting suppliers', () => {
    const mixed: Incident = { ...base, organisations: [
      { id: 'v', name: 'Victim', role: 'victim', sector: 'Healthcare' },
      { id: 'd', name: 'Downstream', role: 'downstream' },
      { id: 's', name: 'Supplier', role: 'supplier', sector: 'Technology' },
      { id: 'v2', name: 'Another victim', role: 'victim', sector: 'Healthcare' },
    ] };
    const view = { ...defaultView, days: 0 as const };
    expect(publishedSectorCounts([mixed])).toEqual([{ sector: 'Healthcare', count: 1 }, { sector: '__unknown__', count: 1 }]);
    expect(selectPublishedRecords([mixed], '2024-01-02T00:00:00Z', { ...view, sector: 'Healthcare' })).toHaveLength(1);
    expect(selectPublishedRecords([mixed], '2024-01-02T00:00:00Z', { ...view, sector: '__unknown__' })).toHaveLength(1);
    expect(selectPublishedRecords([mixed], '2024-01-02T00:00:00Z', { ...view, sector: 'Technology' })).toHaveLength(0);
  });
});
