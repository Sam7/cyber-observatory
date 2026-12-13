import { describe, expect, it } from 'vitest';
import { defaultView, monthlyCounts, readView, selectRecords, writeView } from '../../src/features/explore/view';
const records = [
  { id: 'a', organisation: 'Alpha', disclosed: '2026-12-11', sector: 'Retail', status: 'confirmed', countries: ['AUS'] },
  { id: 'b', organisation: 'Beta', disclosed: '2026-12-05', sector: 'Finance', status: 'claimed', countries: ['NZL'] },
  { id: 'c', organisation: 'Alpha', disclosed: '2026-12-04', sector: 'Retail', status: 'confirmed', countries: ['AUS', 'NZL'] },
  { id: 'future', organisation: 'Gamma', disclosed: '2026-12-12', sector: 'Retail', status: 'confirmed', countries: ['AUS'] },
];
describe('exploration state', () => {
  it('uses inclusive UTC disclosure windows anchored to the snapshot, never future records', () => {
    expect(selectRecords(records, '2026-12-11', { ...defaultView, days: 7 }).map(r => r.id)).toEqual(['a']);
    expect(selectRecords(records, '2026-12-11', { ...defaultView, days: 0 }).map(r => r.id)).toEqual(['a', 'c']);
  });
  it('applies country, sector, claim and search together and counts each selected incident once', () => {
    const selected = selectRecords(records, '2026-12-11', { ...defaultView, days: 0, country: 'NZL', sector: 'Retail', query: 'ALP', claims: true });
    expect(selected.map(r => r.id)).toEqual(['c']);
    expect(monthlyCounts(selected)).toEqual([{ month: '2026-12', count: 1 }]);
  });
  it('round trips addressable state and safely defaults invalid parameters', () => {
    const state = { ...defaultView, country: 'NZL' as const, days: 0 as const, query: 'A & B', claims: true, selected: 'a' };
    expect(readView(writeView(state))).toEqual(state);
    expect(readView('?country=XX&days=bogus')).toEqual(defaultView);
    expect(readView(writeView({ ...state, pane: 'map' })).pane).toBe('map');
    expect(readView('?pane=unexpected').pane).toBe('list');
    expect(readView(writeView({ ...state, appView: 'trends' })).appView).toBe('trends');
    expect(readView(writeView({ ...state, appView: 'coverage' })).appView).toBe('coverage');
    expect(readView(writeView({ ...state, appView: 'briefings' })).appView).toBe('briefings');
    expect(readView(writeView({ ...state, appView: 'help' })).appView).toBe('help');
    expect(readView('', '#threat-briefings').appView).toBe('briefings');
    expect(readView('', '#protect-yourself').appView).toBe('help');
    expect(readView('?view=trends', '#protect-yourself').appView).toBe('trends');
    expect(readView('?view=unknown').appView).toBe('explore');
    expect(readView('').appView).toBe('overview');
    expect(readView(writeView(defaultView))).toEqual(defaultView);
    expect(readView(writeView({ ...state, appView: 'overview' }))).toEqual({ ...state, appView: 'overview' });
  });
  it('only restores NZ regional selection in NZ and preserves it in links', () => {
    const state = { ...defaultView, country: 'NZL', region: 'NZ-REGC-02' };
    expect(readView(writeView(state))).toEqual(state);
    expect(readView('?country=AUS&region=NZ-REGC-02').region).toBeNull();
  });
  it('round trips calendar years and respects the snapshot cutoff', () => {
    const view = { ...defaultView, year: '2026' };
    expect(readView(writeView(view))).toEqual(view);
    expect(readView('?year=20xx').year).toBeNull();
    expect(selectRecords(records, '2026-12-11', view).map(record => record.id)).toEqual(['a', 'c']);
  });
  it('round trips inclusive custom dates and rejects invalid ranges', () => {
    const view = { ...defaultView, days: 0 as const, range: { from: '2026-12-04', to: '2026-12-12' } };
    expect(readView(writeView(view))).toEqual(view);
    expect(selectRecords(records, '2026-12-11', view).map(record => record.id)).toEqual(['a', 'c']);
    expect(readView('?from=2026-02-30&to=2026-03-01').range).toBeNull();
    expect(readView('?from=2026-03-02&to=2026-03-01').range).toBeNull();
  });
});
