import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fetchSource } from '../ingestion/http/fetch.ts';
import { parseNcscNews } from '../ingestion/sources/ncsc-news.ts';
import { nswNoticesUrl, parseNswNotices } from '../ingestion/sources/nsw-ipc-notices.ts';

const path = 'public/data/source-leads.json';
const previous = JSON.parse(await readFile(path, 'utf8'));
const checkedAt = new Date().toISOString();
const sources = [
  { id: 'nz-ncsc-news', url: 'https://www.ncsc.govt.nz/rss/news/', host: 'www.ncsc.govt.nz', type: 'application/rss+xml', maxBytes: 1_000_000,
    parse: bytes => parseNcscNews(bytes).items.filter(item => /\b(?:cyber.?attack|breach|incident|ransomware)\b/i.test(item.title)).map(item => ({ id: item.sourceRecordId, day: item.publishedAt.slice(0, 10), label: item.title, url: item.url })) },
  { id: 'nsw-ipc-notices', url: nswNoticesUrl, host: 'www.ipc.nsw.gov.au', type: 'text/html', maxBytes: 500_000,
    parse: bytes => parseNswNotices(bytes).map(item => ({ id: item.day + ':' + item.agency, day: item.day, label: item.agency, url: nswNoticesUrl })) },
];
const results = await Promise.all(sources.map(async source => {
  const old = previous.sources.find(item => item.id === source.id);
  try {
    const response = await fetchSource(source.url, { allowedHosts: [source.host], allowedContentTypes: [source.type], maxBytes: source.maxBytes, timeoutMs: 15_000, maxRedirects: 0, maxRetries: 0 });
    const records = new Map((old?.records ?? []).map(item => [item.id, item]));
    for (const item of source.parse(response.body)) records.set(item.id, item);
    return { id: source.id, checkedAt, lastSuccess: checkedAt, status: 'ok', records: [...records.values()].sort((a,b) => b.day.localeCompare(a.day) || a.id.localeCompare(b.id)).slice(0, 250) };
  } catch (error) {
    console.error(source.id, error instanceof Error ? error.message : String(error));
    return { id: source.id, checkedAt, lastSuccess: old?.lastSuccess ?? null, status: 'error', records: old?.records ?? [] };
  }
}));
await mkdir('public/data', { recursive: true });
await writeFile(path, JSON.stringify({ version: 1, sources: results }, null, 2) + '\n');
if (results.some(source => source.status === 'error')) process.exitCode = 1;
