import { createHash, randomUUID } from 'node:crypto';
import { lstat, mkdir, open, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { parseNcscNews } from './ncsc-news.ts';

const timestamp = z.iso.datetime({ offset: true });
const revision = z.strictObject({ title: z.string().min(1).max(4096), publishedAt: timestamp, firstObservedAt: timestamp });
const ledgerSchema = z.strictObject({
  schemaVersion: z.literal(1), sourceId: z.literal('nz-ncsc-news'),
  records: z.array(z.strictObject({ sourceRecordId: z.string().regex(/^ncsc-news-[a-f0-9]{64}$/), url: z.string(), revisions: z.array(revision).min(1) })).max(100_000),
});
type Ledger = z.infer<typeof ledgerSchema>;

/** Preserve every observed revision; a missing item in a rolling feed is not a deletion. */
export function mergeNcscObservations(raw: unknown, feed: ReturnType<typeof parseNcscNews>, observedAt: string) {
  const observed = Date.parse(timestamp.parse(observedAt));
  const ledger: Ledger = raw === null ? { schemaVersion: 1, sourceId: 'nz-ncsc-news', records: [] } : ledgerSchema.parse(raw);
  const byId = new Map<string, Ledger['records'][number]>();
  for (const record of ledger.records) {
    const url = new URL(record.url);
    const expected = `ncsc-news-${createHash('sha256').update(record.url).digest('hex')}`;
    if (url.protocol !== 'https:' || url.hostname !== 'www.ncsc.govt.nz' || url.port || url.username || url.password || url.search || url.hash || !url.pathname.startsWith('/news/') || url.href !== record.url || expected !== record.sourceRecordId || byId.has(record.sourceRecordId)) throw new Error('Invalid retained source identity');
    let previous = -Infinity;
    for (const item of record.revisions) {
      const time = Date.parse(item.firstObservedAt);
      if (time < previous || time > observed) throw new Error('Invalid observation history time');
      previous = time;
    }
    byId.set(record.sourceRecordId, record);
  }
  let added = 0; let changed = 0;
  for (const item of feed.items) {
    const record = byId.get(item.sourceRecordId);
    const next = { title: item.title, publishedAt: item.publishedAt, firstObservedAt: new Date(observed).toISOString() };
    if (!record) { byId.set(item.sourceRecordId, { sourceRecordId: item.sourceRecordId, url: item.url, revisions: [next] }); added++; }
    else {
      if (record.url !== item.url) throw new Error('Source identity collision');
      const latest = record.revisions.at(-1)!;
      if (latest.title !== next.title || latest.publishedAt !== next.publishedAt) { record.revisions.push(next); changed++; }
    }
  }
  const seen = new Set(feed.items.map(item => item.sourceRecordId));
  return { ledger: ledgerSchema.parse({ ...ledger, records: [...byId.values()].sort((a, b) => a.sourceRecordId.localeCompare(b.sourceRecordId)) }), added, changed, unchanged: feed.items.length - added - changed, absentFromFeed: ledger.records.filter(item => !seen.has(item.sourceRecordId)).length };
}

/** Caller supplies a trusted private directory; this never changes canonical or public data. */
export async function recordNcscObservations(root: string, bytes: Uint8Array, observedAt: string) {
  const feed = parseNcscNews(bytes);
  await mkdir(root, { recursive: true });
  const lockPath = join(root, '.ncsc-news.lock'); const lock = await open(lockPath, 'wx', 0o600);
  let temp: string | undefined;
  try {
    const path = join(root, 'ncsc-news.json');
    let raw: unknown = null;
    try {
      const info = await lstat(path);
      if (!info.isFile() || info.isSymbolicLink() || info.size > 50_000_000) throw new Error('Invalid retained source ledger');
      raw = JSON.parse(await readFile(path, 'utf8'));
    } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
    const result = mergeNcscObservations(raw, feed, observedAt);
    if (raw === null || result.added || result.changed) {
      temp = join(root, `.ncsc-news-${randomUUID()}.tmp`);
      await writeFile(temp, `${JSON.stringify(result.ledger, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
      await rename(temp, path); temp = undefined;
    }
    return { added: result.added, changed: result.changed, unchanged: result.unchanged, absentFromFeed: result.absentFromFeed, totalRetained: result.ledger.records.length, publication: 'not_authorised' as const };
  } finally {
    if (temp) await unlink(temp).catch(error => { if (error.code !== 'ENOENT') throw error; });
    await lock.close(); await unlink(lockPath);
  }
}
