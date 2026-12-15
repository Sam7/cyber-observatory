import type { PublishedIndex } from '../../domain/published-snapshot';
import type { ViewState } from './view';

type Incident = PublishedIndex['incidents'][number];
export type Grain = 'month' | 'week';
const dayMs = 86_400_000;
const isoDay = (date: Date) => date.toISOString().slice(0, 10);
const shiftDays = (day: string, amount: number) => isoDay(new Date(Date.parse(day) + amount * dayMs));
const earlier = (a: string, b: string) => a < b ? a : b;

function periodStart(day: string, grain: Grain) {
  if (grain === 'month') return day.slice(0, 7) + '-01';
  const daysSinceMonday = (new Date(day).getUTCDay() + 6) % 7;
  return shiftDays(day, -daysSinceMonday);
}

function shiftPeriod(day: string, grain: Grain, amount: number) {
  if (grain === 'week') return shiftDays(day, 7 * amount);
  const date = new Date(day);
  date.setUTCMonth(date.getUTCMonth() + amount);
  return isoDay(date);
}

export function disclosureDateQuality(records: readonly Incident[]) {
  const counts = { exact: 0, range: 0, upperBound: 0, lowerBound: 0, unknown: 0 };
  for (const { disclosure } of records) {
    const { earliest, latest } = disclosure ?? {};
    if (earliest && latest) counts[earliest === latest ? 'exact' : 'range']++;
    else if (earliest) counts.lowerBound++;
    else if (latest) counts.upperBound++;
    else counts.unknown++;
  }
  return counts;
}

export function chartDisclosurePeriods(records: readonly Incident[], view: Pick<ViewState, 'range' | 'days' | 'year'>, cutoff: string, grain: Grain, before?: string) {
  const scopeStart = view.range?.from ?? (view.year ? view.year + '-01-01' : view.days ? shiftDays(cutoff, 1 - view.days) : null);
  const scopeEnd = earlier(cutoff, view.range?.to ?? (view.year ? view.year + '-12-31' : cutoff));
  const dates = records.flatMap(({ disclosure }) => {
    const day = disclosure?.earliest;
    return day && day === disclosure.latest && (!scopeStart || day >= scopeStart) && day <= scopeEnd ? [day] : [];
  }).sort();
  const first = scopeStart ?? dates[0];
  const last = scopeStart ? scopeEnd : dates.at(-1);
  if (!first || !last || first > last || !dates.length) return { periods: [], earlierPage: null };

  const counts = new Map<string, number>();
  for (const day of dates) {
    const period = periodStart(day, grain);
    counts.set(period, (counts.get(period) ?? 0) + 1);
  }
  const firstPeriod = periodStart(first, grain);
  let period = periodStart(last, grain);
  if (before) period = earlier(period, shiftPeriod(before, grain, -1));
  const periods = [];
  while (period >= firstPeriod && periods.length < 12) {
    const end = shiftDays(shiftPeriod(period, grain, 1), -1);
    periods.push({ start: period, count: counts.get(period) ?? null, partial: end > scopeEnd || Boolean(scopeStart && period < scopeStart) });
    period = shiftPeriod(period, grain, -1);
  }
  periods.reverse();
  return { periods, earlierPage: period >= firstPeriod ? periods[0].start : null };
}
