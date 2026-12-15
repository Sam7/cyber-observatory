import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildBrief, briefDay, type BriefRecord } from '../src/features/overview/brief';
import { OfficialNoticesSchema } from '../src/domain/official-notices';
import { ThreatActivitySchema } from '../src/domain/threat-activity';
import { collectOfficialNotices } from '../ingestion/sources/official-notices';

const record: BriefRecord = {
  id: 'archive',
  name: 'Archive organisation',
  countries: ['AUS'],
  sectors: ['Healthcare'],
  disclosure: { earliest: '2026-11-01', latest: '2026-11-02' },
  developments: [
    { id: 'recovery', kind: 'recovery', statement: 'One service restored.', evidence: { id: 'notice', day: '2026-12-14', publisher: 'Issuer' } },
    { id: 'response', kind: 'response', statement: 'Response reported.', evidence: { id: 'response', day: '2026-12-10', publisher: 'Issuer' } },
  ],
};

describe('automatic morning brief', () => {
  it('ages the same public inputs without a new release or scheduled prompt', () => {
    const first = buildBrief([record], '2026-12-15', '2026-12-14', 7);
    expect(first.recent).toEqual([]);
    expect(first.dated).toBe(0);
    expect(first.recentDevelopments.map(row => row.development.id)).toEqual(['recovery', 'response']);
    expect(first.trackRecord).toHaveLength(1);
    expect(first.trackRecord[0].updates).toHaveLength(2);
    const next = buildBrief([record], '2026-12-22', '2026-12-14', 7);
    expect(next.recentDevelopments).toEqual([]);
    expect(next.ordered).toEqual([record]);
    expect(next.countsAvailable).toBe(false);
    expect(next.trackRecord).toEqual([]);
    expect(buildBrief([record], '2026-12-22', '2026-12-14', 0).trackRecord).toHaveLength(1);
    expect(briefDay(new Date('2026-12-14T14:00:00Z'))).toBe('2026-12-15');
  });

  it('retains the last successful results on independent source failures', async () => {
    const previous = OfficialNoticesSchema.parse(JSON.parse(readFileSync('public/data/source-leads.json', 'utf8')));
    const next = await collectOfficialNotices(previous, '2026-12-15T00:00:00Z', async () => { throw new Error('Source rate limited'); });
    expect(next.sources.every(item => item.status === 'error')).toBe(true);
    expect(next.sources.map(item => item.records)).toEqual(previous.sources.map(item => item.records));
    expect(next.sources.map(item => item.lastSuccess)).toEqual(previous.sources.map(item => item.lastSuccess));
    const unsafe = structuredClone(previous);
    unsafe.sources[0].records[0].url = 'https://example.net/news/other';
    expect(OfficialNoticesSchema.safeParse(unsafe).success).toBe(false);
  });

  it('requires a valid period and unique country in a Radar projection', () => {
    const distribution = { days: 7, from: '2026-12-08', to: '2026-12-14', direction: 'target', rows: [{ country: 'AUS', share: 3 }] };
    const feed = { version: 1, provider: 'cloudflare-radar', updatedAt: '2026-12-15T00:00:00Z', distributions: [distribution] };
    expect(ThreatActivitySchema.safeParse(feed).success).toBe(true);
    expect(ThreatActivitySchema.safeParse({ ...feed, distributions: [{ ...distribution, rows: [...distribution.rows, ...distribution.rows] }] }).success).toBe(false);
  });
});
