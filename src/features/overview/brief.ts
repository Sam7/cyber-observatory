import type { PublishedIndex } from '../../domain/published-snapshot';

type IndexIncident = PublishedIndex['incidents'][number];
type Development = NonNullable<IndexIncident['latestDevelopment']>;
export type BriefRecord = {
  id: string;
  name: string;
  countries: string[];
  sectors: string[];
  unclassifiedSector?: boolean;
  disclosure: IndexIncident['disclosure'];
  latestEvidence?: IndexIncident['latestEvidence'];
  latestDevelopment?: Development;
  developments?: Development[];
};

export function publishedBriefRecords(records: PublishedIndex['incidents'], mapCodes: Record<string, string>): BriefRecord[] {
  return records.map(({ id, organisations, disclosure, geographies, latestEvidence, latestDevelopment, developments }) => {
    const affected = organisations.filter(org => org.role === 'victim' || org.role === 'downstream');
    const affectedCountries = geographies.flatMap(geo => geo.role === 'affected_geography' && mapCodes[geo.country] ? [mapCodes[geo.country]] : []);
    return {
      id,
      name: (affected.length ? affected : organisations).map(org => org.name).join(' · ') || 'Organisation not established',
      disclosure,
      countries: [...new Set(affectedCountries)],
      sectors: [...new Set(affected.flatMap(org => org.sector ? [org.sector] : []))],
      unclassifiedSector: affected.some(org => !org.sector),
      latestEvidence, latestDevelopment, developments,
    };
  });
}

const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Australia/Sydney', year: 'numeric', month: '2-digit', day: '2-digit' });
const dayMs = 86_400_000;
export const briefDay = (date: Date) => calendar.format(date);
const exactDay = (record: BriefRecord) => record.disclosure?.earliest === record.disclosure?.latest ? record.disclosure?.earliest : null;
const newest = (a: { date: string; key: string }, b: { date: string; key: string }) => b.date.localeCompare(a.date) || a.key.localeCompare(b.key);

export function buildBrief(records: readonly BriefRecord[], evaluationDay: string, snapshotDay: string | null, days: 7 | 30) {
  const from = new Date(Date.parse(evaluationDay) - (days - 1) * dayMs).toISOString().slice(0, 10);
  const cutoff = snapshotDay && snapshotDay < evaluationDay ? snapshotDay : evaluationDay;
  const inWindow = (date: string) => date >= from && date <= cutoff;
  const ordered = [...records].filter(item => !item.disclosure?.earliest || item.disclosure.earliest <= cutoff)
    .sort((a, b) => newest({ date: a.disclosure?.latest ?? a.disclosure?.earliest ?? '', key: a.id }, { date: b.disclosure?.latest ?? b.disclosure?.earliest ?? '', key: b.id }));
  const exact = ordered.flatMap(item => {
    const date = exactDay(item);
    return date && date <= cutoff ? [{ item, date }] : [];
  });
  const recent = exact.filter(row => inWindow(row.date)).map(row => row.item);
  const developments = records.flatMap(item => (item.developments ?? (item.latestDevelopment ? [item.latestDevelopment] : []))
    .filter(development => development.evidence.day <= cutoff)
    .map(development => ({ item, development, date: development.evidence.day, key: item.id + ':' + development.id }))).sort(newest);
  const evidence = records.flatMap(item => item.latestEvidence && item.latestEvidence.day <= cutoff
    ? [{ item, evidence: item.latestEvidence, date: item.latestEvidence.day, key: item.id }] : []).sort(newest);
  const sectors = new Map<string, number>();
  for (const item of recent) {
    const itemSectors = new Set(item.sectors);
    if (!itemSectors.size || item.unclassifiedSector) itemSectors.add('__unknown__');
    for (const sector of itemSectors) {
      sectors.set(sector, (sectors.get(sector) ?? 0) + 1);
    }
  }
  return {
    recent, ordered, evidence, developments, recentDevelopments: developments.filter(row => inWindow(row.date)),
    range: { from, to: cutoff },
    countsAvailable: Boolean(snapshotDay && from <= cutoff),
    completeDevelopmentIndex: records.every(item => item.developments !== undefined),
    dated: exact.length,
    sectors: [...sectors].sort(([a, countA], [b, countB]) => countB - countA || a.localeCompare(b)),
    trend: Array.from({ length: 6 }, (_, index) => {
      const start = new Date(Date.UTC(Number(evaluationDay.slice(0, 4)), Number(evaluationDay.slice(5, 7)) - 6 + index, 1));
      const month = start.toISOString().slice(0, 7);
      return { month, label: new Intl.DateTimeFormat('en-AU', { month: 'short', timeZone: 'UTC' }).format(start), count: exact.filter(row => row.date.startsWith(month)).length };
    }),
  };
}
