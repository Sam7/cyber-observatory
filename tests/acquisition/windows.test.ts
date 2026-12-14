import {describe,it,expect} from 'vitest';
import {historicalWindows,splitWindow,windowUrl} from '../../ingestion/acquisition/windows.ts';
describe('historical search windows',()=>{
 it('covers 84 days with adjacent weekly windows',()=>{
  const windows=historicalWindows('2026-12-14T01:00:00Z');
  expect(windows).toHaveLength(12);
  expect(windows[0].end).toBe('2026-12-14T00:00:00.000Z');
  expect(windows[11].start).toBe('2026-09-21T00:00:00.000Z');
  expect(windows[0].start).toBe(windows[1].end);
 });
 it('keeps checkpoints stable throughout a UTC week',()=>{
  expect(historicalWindows('2026-12-15T01:00:00Z')).toEqual(historicalWindows('2026-12-14T01:00:00Z'));
  const next=historicalWindows('2026-12-21T01:00:00Z');
  expect(next.slice(1)).toEqual(historicalWindows('2026-12-14T01:00:00Z').slice(0,11));
 });
 it('splits saturated windows and stops below an hour',()=>{
  const w=historicalWindows('2026-12-14T01:00:00Z')[0];
  const [a,b]=splitWindow(w);
  expect(a.start).toBe(w.start);expect(a.end).toBe(b.start);expect(b.end).toBe(w.end);
  expect(splitWindow({start:'2026-12-14T00:00:00Z',end:'2026-12-14T00:30:00Z'})).toEqual([]);
  const url=new URL(windowUrl('https://api.gdeltproject.org/api/v2/doc/doc?timespan=7d',w));
  expect(url.searchParams.has('timespan')).toBe(false);
  expect(url.searchParams.get('enddatetime')).toBe('20261214000000');
 });
});
