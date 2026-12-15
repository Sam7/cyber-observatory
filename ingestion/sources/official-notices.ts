import { OfficialNoticesSchema, type OfficialNotices } from '../../src/domain/official-notices.ts';
import { fetchSource } from '../http/fetch.ts';
import { parseNcscNews } from './ncsc-news.ts';
import { nswNoticesUrl, parseNswNotices } from './nsw-ipc-notices.ts';

const sources = [
  {
    id: 'nz-ncsc-news', url: 'https://www.ncsc.govt.nz/rss/news/', host: 'www.ncsc.govt.nz', type: 'application/rss+xml', maxBytes: 1_000_000,
    parse: (bytes: Uint8Array) => parseNcscNews(bytes).items.filter(item => /\b(?:cyber.?attack|breach|incident|ransomware)\b/i.test(item.title))
      .map(item => ({ id: item.sourceRecordId, day: item.publishedAt.slice(0, 10), label: item.title, url: item.url })),
  },
  {
    id: 'nsw-ipc-notices', url: nswNoticesUrl, host: 'www.ipc.nsw.gov.au', type: 'text/html', maxBytes: 500_000,
    parse: (bytes: Uint8Array) => parseNswNotices(bytes).map(item => ({ id: item.day + ':' + item.agency, day: item.day, label: item.agency, url: nswNoticesUrl })),
  },
] as const;

export async function collectOfficialNotices(previous: OfficialNotices, checkedAt: string, retrieve = fetchSource): Promise<OfficialNotices> {
  const results = await Promise.all(sources.map(async source => {
    const old = previous.sources.find(item => item.id === source.id);
    try {
      const response = await retrieve(source.url, { allowedHosts: [source.host], allowedContentTypes: [source.type], maxBytes: source.maxBytes, timeoutMs: 10_000, maxRedirects: 0, maxRetries: 1 });
      const records = new Map((old?.records ?? []).map(item => [item.id, item]));
      for (const item of source.parse(response.body)) records.set(item.id, item);
      const next = {
        id: source.id, checkedAt, lastSuccess: checkedAt, status: 'ok',
        records: [...records.values()].sort((a, b) => b.day.localeCompare(a.day) || a.id.localeCompare(b.id)).slice(0, 250),
      } as const;
      return OfficialNoticesSchema.parse({ version: 1, sources: [next] }).sources[0];
    } catch {
      return { id: source.id, checkedAt, lastSuccess: old?.lastSuccess ?? null, status: 'error' as const, records: old?.records ?? [] };
    }
  }));
  return OfficialNoticesSchema.parse({ version: 1, sources: results });
}
