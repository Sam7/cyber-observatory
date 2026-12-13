export type PilotRecord = { id: string; organisation: string; disclosed: string; sector: string; status: string; countries: string[] };
export type ViewState = { country: string; region: string | null; days: 0 | 1 | 7 | 30 | 365; year: string | null; range: { from: string; to: string } | null; sector: string; query: string; claims: boolean; selected: string | null; pane: 'list' | 'map'; appView: 'overview' | 'explore' | 'trends' | 'coverage' | 'briefings' | 'help' };
export const defaultView: ViewState = { country: 'AUS', region: null, days: 30, year: null, range: null, sector: '', query: '', claims: false, selected: null, pane: 'list', appView: 'explore' };

export function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

export function readView(search: string, hash = ''): ViewState {
  const params = new URLSearchParams(search);
  const requestedCountry = params.get('country');
  const country = requestedCountry && /^[A-Z]{3}$/.test(requestedCountry) ? requestedCountry : 'AUS';
  const rawDays = params.get('days');
  const days = rawDays === null || !/^(0|1|7|30|365)$/.test(rawDays) ? 30 : Number(rawDays);
  const region = params.get('region');
  const year = params.get('year');
  const from = params.get('from'); const to = params.get('to');
  const range = from && to && validDate(from) && validDate(to) && from <= to ? { from, to } : null;
  const requestedView = params.get('view');
  const appView = requestedView === 'overview' || requestedView === 'trends' || requestedView === 'coverage' || requestedView === 'briefings' || requestedView === 'help' ? requestedView : !requestedView && hash === '#threat-briefings' ? 'briefings' : !requestedView && hash === '#protect-yourself' ? 'help' : !params.size && !hash ? 'overview' : 'explore';
  return {
    country,
    region: region && ((country === 'NZL' && /^NZ-REGC-\d{2}$/.test(region)) || (country === 'AUS' && /^AU-STE-[1-9]$/.test(region))) ? region : null,
    days: days === 0 || days === 1 || days === 7 || days === 30 || days === 365 ? days : 30,
    year: !range && year && /^\d{4}$/.test(year) ? year : null, range,
    sector: params.get('sector') ?? '', query: params.get('q') ?? '',
    claims: params.get('claims') === '1', selected: params.get('incident') || null, pane: params.get('pane') === 'map' ? 'map' : 'list', appView,
  };
}
export function writeView(view: ViewState): string {
  const params = new URLSearchParams();
  if (view.country !== defaultView.country) params.set('country', view.country);
  if ((view.country === 'NZL' || view.country === 'AUS') && view.region) params.set('region', view.region);
  if (view.days !== defaultView.days) params.set('days', String(view.days));
  if (view.year) params.set('year', view.year);
  if (view.range) { params.set('from', view.range.from); params.set('to', view.range.to); }
  if (view.sector) params.set('sector', view.sector);
  if (view.query) params.set('q', view.query);
  if (view.claims) params.set('claims', '1');
  if (view.selected) params.set('incident', view.selected);
  if (view.pane === 'map') params.set('pane', 'map');
  if (view.appView !== 'explore' && (view.appView !== 'overview' || params.size)) params.set('view', view.appView);
  if (view.appView === 'explore' && !params.size) params.set('view', 'explore');
  const query = params.toString();
  return query ? `?${query}` : '';
}
/** A share link opens the selected record without inheriting unrelated filters. */
export function incidentView(id: string, includeNonConfirmed = false): ViewState {
  return { ...defaultView, country: 'ALL', days: 0, claims: includeNonConfirmed, selected: id };
}
const dayMs = 86_400_000;
export function selectRecords<T extends PilotRecord>(records: T[], asOf: string, view: ViewState): T[] {
  const end = Date.parse(`${asOf}T00:00:00Z`);
  const start = view.days ? end - (view.days - 1) * dayMs : -Infinity;
  const needle = view.query.trim().toLocaleLowerCase('en-AU');
  return records.filter(item => {
    const disclosed = Date.parse(`${item.disclosed}T00:00:00Z`);
    return (view.range ? item.disclosed >= view.range.from && item.disclosed <= view.range.to : view.year ? item.disclosed.startsWith(`${view.year}-`) : disclosed >= start) && disclosed <= end &&
      (view.country === 'ALL' || item.countries.includes(view.country)) &&
      (view.claims || item.status === 'confirmed') &&
      (!view.sector || item.sector === view.sector) &&
      item.organisation.toLocaleLowerCase('en-AU').includes(needle);
  }).sort((a, b) => b.disclosed.localeCompare(a.disclosed) || a.organisation.localeCompare(b.organisation));
}
export function monthlyCounts(records: PilotRecord[]): { month: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const record of records) { const month = record.disclosed.slice(0, 7); counts.set(month, (counts.get(month) ?? 0) + 1); }
  return [...counts].sort(([a], [b]) => a.localeCompare(b)).map(([month, count]) => ({ month, count }));
}
