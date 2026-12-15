import { auState } from './auStates';
import { nzRegionIso } from './nzRegionCodes';
import { incidentActivityDay, type PublishedIndex } from '../../domain/published-snapshot';
import type { ViewState } from './view';

type Incident = PublishedIndex['incidents'][number];
const countryCodes: Record<string, string> = { AUS: 'AU', NZL: 'NZ' };

/** Publication dates and periods are interpreted in UTC, including offset timestamps. */
export function snapshotDay(timestamp: string): string {
  return new Date(timestamp).toISOString().slice(0, 10);
}
export function selectPublishedRecords(incidents: Incident[], generatedAt: string, view: ViewState): Incident[] {
  const cutoff = Date.parse(`${snapshotDay(generatedAt)}T00:00:00Z`);
  const start = view.days ? cutoff - (view.days - 1) * 86_400_000 : -Infinity;
  const needle = view.query.trim().toLocaleLowerCase('en-AU');
  return incidents.filter(item => {
    const country = countryCodes[view.country];
    const matchesCountry = view.country === 'ALL' || (country && item.geographies.some(geo => geo.role === 'affected_geography' && geo.country === country));
    const selectedRegion = view.country === 'NZL' ? nzRegionIso[view.region ?? ''] : view.country === 'AUS' ? auState(view.region)?.iso : null;
    const matchesRegion = !view.region || Boolean(selectedRegion && item.geographies.some(geo => geo.role === 'affected_geography' && geo.country === country && geo.region === selectedRegion));
    const exact = item.disclosure?.earliest && item.disclosure.earliest === item.disclosure.latest ? Date.parse(`${item.disclosure.earliest}T00:00:00Z`) : null;
    const matchesDate = view.range ? exact !== null && item.disclosure!.earliest! >= view.range.from && item.disclosure!.earliest! <= view.range.to && exact <= cutoff : view.year ? exact !== null && item.disclosure!.earliest!.startsWith(`${view.year}-`) && exact <= cutoff : !view.days || (exact !== null && exact >= start && exact <= cutoff);
    const affected = item.organisations.filter(org => org.role === 'victim' || org.role === 'downstream');
    const matchesSector = !view.sector || (view.sector === '__unknown__' ? !affected.length || affected.some(org => !org.sector) : affected.some(org => org.sector === view.sector));
    return matchesCountry && matchesRegion && matchesDate && matchesSector && (!needle || item.organisations.some(org => org.name.toLocaleLowerCase('en-AU').includes(needle)));
  }).sort((a, b) => {
    if (!view.range && !view.year && !view.days) return incidentActivityDay(b).localeCompare(incidentActivityDay(a)) || a.id.localeCompare(b.id);
    const exactDate = (item: Incident) => item.disclosure?.earliest && item.disclosure.earliest === item.disclosure.latest ? item.disclosure.earliest : '';
    return exactDate(b).localeCompare(exactDate(a)) || a.id.localeCompare(b.id);
  });
}
/** Do not assign an uncertain disclosure to a particular month. */
export function publishedMonthlyCounts(records: Incident[]): { month: string; count: number }[] {
  return disclosureCounts(records, day => day.slice(0, 7)).map(({ period, count }) => ({ month: period, count }));
}

export function publishedWeeklyCounts(records: Incident[]): { week: string; count: number }[] {
  return disclosureCounts(records, day => {
    const date = new Date(day + 'T00:00:00Z');
    date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7);
    return date.toISOString().slice(0, 10);
  }).map(({ period, count }) => ({ week: period, count }));
}

function disclosureCounts(records: Incident[], periodFor: (day: string) => string): { period: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const { disclosure } of records) {
    if (!disclosure?.earliest || disclosure.earliest !== disclosure.latest) continue;
    const period = periodFor(disclosure.earliest);
    counts.set(period, (counts.get(period) ?? 0) + 1);
  }
  return [...counts].sort(([a], [b]) => a.localeCompare(b)).map(([period, count]) => ({ period, count }));
}

/** Count an incident once per affected sector; unclassified parties remain visible. */
export function publishedSectorCounts(records: Incident[]): { sector: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const incident of records) {
    const affected = incident.organisations.filter(org => org.role === 'victim' || org.role === 'downstream');
    const sectors = new Set<string>(affected.flatMap(org => org.sector ? [org.sector] : []));
    if (!affected.length || affected.some(org => !org.sector)) sectors.add('__unknown__');
    for (const sector of sectors) counts.set(sector, (counts.get(sector) ?? 0) + 1);
  }
  return [...counts].sort(([a], [b]) => a === '__unknown__' ? 1 : b === '__unknown__' ? -1 : a.localeCompare(b)).map(([sector, count]) => ({ sector, count }));
}
