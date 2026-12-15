import countryCodes from 'i18n-iso-countries';
import { ThreatActivitySchema } from '../../src/domain/threat-activity.ts';
import { collect } from './collect.ts';
import { metrics } from './registry.ts';

const dayMs = 86_400_000;
const targetMetric = metrics().find(item => item.id === 'http-ddos-target')!;

export async function collectCountryActivity(now: Date, token: string, fetcher: typeof fetch = fetch) {
  const day = new Date(now.getTime() - 6 * 3_600_000).toISOString().slice(0, 10);
  const end = Date.parse(day);
  const from = new Date(end - 7 * dayMs).toISOString().slice(0, 10);
  const to = new Date(end - dayMs).toISOString().slice(0, 10);
  const { observations: [data] } = await collect(day, 7, token, fetcher, async () => {}, [targetMetric]);
  const [range] = data.meta.dateRange;
  if (data.meta.dateRange.length !== 1 || Date.parse(range.startTime) !== Date.parse(from) ||
      Date.parse(range.endTime) < end - 3_600_000 || Date.parse(range.endTime) >= end) {
    throw new Error('Radar did not return the requested closed UTC window: ' + JSON.stringify({
      requestedFrom: from, requestedTo: to, returned: data.meta.dateRange,
    }));
  }
  const rows = data.rows.flatMap(row => {
    if (!('targetCountryAlpha2' in row) || !row.targetCountryAlpha2) return [];
    const country = countryCodes.alpha2ToAlpha3(row.targetCountryAlpha2);
    return country ? [{ country, share: row.value }] : [];
  });
  return ThreatActivitySchema.parse({
    version: 1, provider: 'cloudflare-radar', updatedAt: now.toISOString(),
    distributions: [{ direction: 'target', days: 7, from, to, observedThrough: new Date(range.endTime).toISOString(), rows }],
  });
}
