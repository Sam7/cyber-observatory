import { createHash, randomUUID } from 'node:crypto';
import { link, lstat, mkdir, open, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { parseNcscNews } from './ncsc-news.ts';

const timestamp = z.iso.datetime({ offset: true });
const captureSchema = z.strictObject({ sha256: z.string().regex(/^[a-f0-9]{64}$/), observedAt: timestamp });
const revision = z.strictObject({ title: z.string().min(1).max(4096), publishedAt: timestamp, firstObservedAt: timestamp, descriptionHash: z.string().regex(/^[a-f0-9]{64}$/).nullable().optional(), capture: captureSchema.optional() });
const ledgerSchema = z.strictObject({
  schemaVersion: z.literal(1), sourceId: z.literal('nz-ncsc-news'),
  records: z.array(z.strictObject({ sourceRecordId: z.string().regex(/^ncsc-news-[a-f0-9]{64}$/), url: z.string(), revisions: z.array(revision).min(1) })).max(100_000),
});
type Ledger = z.infer<typeof ledgerSchema>;

/** Preserve every observed revision; a missing item in a rolling feed is not a deletion. */
export function mergeNcscObservations(raw: unknown, feed: ReturnType<typeof parseNcscNews>, observedAt: string, sourceHash?: string) {
  const observed = Date.parse(timestamp.parse(observedAt));
  const capture = sourceHash ? captureSchema.parse({ sha256: sourceHash, observedAt: new Date(observed).toISOString() }) : undefined;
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
      if (item.capture && (Date.parse(item.capture.observedAt) < time || Date.parse(item.capture.observedAt) > observed)) throw new Error('Invalid capture time');
      previous = time;
    }
    byId.set(record.sourceRecordId, record);
  }
  let added = 0; let changed = 0; let captured = 0; let baselined = 0;
  for (const item of feed.items) {
    const record = byId.get(item.sourceRecordId);
    const next = { title: item.title, publishedAt: item.publishedAt, descriptionHash: item.descriptionHash, firstObservedAt: new Date(observed).toISOString(), ...(capture ? { capture } : {}) };
    if (!record) { byId.set(item.sourceRecordId, { sourceRecordId: item.sourceRecordId, url: item.url, revisions: [next] }); added++; }
    else {
      if (record.url !== item.url) throw new Error('Source identity collision');
      const latest = record.revisions.at(-1)!;
      if (latest.title !== next.title || latest.publishedAt !== next.publishedAt) { record.revisions.push(next); changed++; }
      else if (latest.descriptionHash === undefined) { record.revisions.push(next); baselined++; }
      else if (latest.descriptionHash !== next.descriptionHash) { record.revisions.push(next); changed++; }
      else if (!latest.capture && capture) { latest.capture = capture; captured++; }
    }
  }
  const seen = new Set(feed.items.map(item => item.sourceRecordId));
  return { ledger: ledgerSchema.parse({ ...ledger, records: [...byId.values()].sort((a, b) => a.sourceRecordId.localeCompare(b.sourceRecordId)) }), added, changed, captured, baselined, unchanged: feed.items.length - added - changed - baselined, absentFromFeed: ledger.records.filter(item => !seen.has(item.sourceRecordId)).length };
}

async function retainCapture(root: string, bytes: Uint8Array, hash: string) {
  const directory = join(root, 'captures'); await mkdir(directory, { recursive: true });
  const target = join(directory, `${hash}.xml`); const temp = join(directory, `.${randomUUID()}.tmp`);
  try {
    await writeFile(temp, bytes, { flag: 'wx', mode: 0o600 });
    try { await link(temp, target); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
      const info = await lstat(target);
      if (!info.isFile() || info.isSymbolicLink() || info.size > 1_000_000 || createHash('sha256').update(await readFile(target)).digest('hex') !== hash) throw new Error('Existing source capture is invalid', { cause: error });
    }
  } finally { await unlink(temp).catch(error => { if (error.code !== 'ENOENT') throw error; }); }
}

/** Check retained bytes, not source truth, rights or publication approval. */
export async function auditNcscCaptures(root: string) {
  const path = join(root, 'ncsc-news.json'); const info = await lstat(path);
  if (!info.isFile() || info.isSymbolicLink() || info.size > 50_000_000) throw new Error('Invalid retained source ledger');
  const ledger = ledgerSchema.parse(JSON.parse(await readFile(path, 'utf8')));
  const captures = new Set(ledger.records.flatMap(record => record.revisions.flatMap(item => item.capture ? [item.capture.sha256] : [])));
  const capturedItems = new Map<string, Map<string, ReturnType<typeof parseNcscNews>['items'][number]>>();
  let unbound = 0;
  for (const record of ledger.records) for (const item of record.revisions) if (!item.capture) unbound++;
  for (const hash of captures) {
    const file = join(root, 'captures', `${hash}.xml`); const stat = await lstat(file);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 1_000_000) throw new Error(`Invalid source capture: ${hash}`);
    const bytes = await readFile(file);
    if (createHash('sha256').update(bytes).digest('hex') !== hash) throw new Error(`Invalid source capture: ${hash}`);
    capturedItems.set(hash, new Map(parseNcscNews(bytes).items.map(item => [item.sourceRecordId, item])));
  }
  const ids = new Set<string>();
  for (const record of ledger.records) {
    const url = new URL(record.url);
    if (url.protocol !== 'https:' || url.hostname !== 'www.ncsc.govt.nz' || url.port || url.username || url.password || url.search || url.hash || !url.pathname.startsWith('/news/') || url.href !== record.url || record.sourceRecordId !== `ncsc-news-${createHash('sha256').update(record.url).digest('hex')}` || ids.has(record.sourceRecordId)) throw new Error('Invalid retained source identity');
    ids.add(record.sourceRecordId);
    let previous = -Infinity;
    for (const revision of record.revisions) {
      const observed = Date.parse(revision.firstObservedAt);
      if (observed < previous || (revision.capture && Date.parse(revision.capture.observedAt) < observed)) throw new Error('Invalid observation history time');
      previous = observed;
      if (revision.capture) {
        const item = capturedItems.get(revision.capture.sha256)?.get(record.sourceRecordId);
        if (!item || item.url !== record.url || item.title !== revision.title || item.publishedAt !== revision.publishedAt || (revision.descriptionHash !== undefined && item.descriptionHash !== revision.descriptionHash)) throw new Error('Source capture does not support retained metadata');
      }
    }
  }
  return { records: ledger.records.length, captures: captures.size, unboundRevisions: unbound, publication: 'not_authorised' as const };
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
    if (raw !== null) await auditNcscCaptures(root);
    const hash = createHash('sha256').update(bytes).digest('hex');
    const result = mergeNcscObservations(raw, feed, observedAt, hash);
    if (raw === null || result.added || result.changed || result.captured || result.baselined) {
      await retainCapture(root, bytes, hash);
      temp = join(root, `.ncsc-news-${randomUUID()}.tmp`);
      await writeFile(temp, `${JSON.stringify(result.ledger, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
      await rename(temp, path); temp = undefined;
    }
    return { added: result.added, changed: result.changed, captured: result.captured, baselined: result.baselined, unchanged: result.unchanged, absentFromFeed: result.absentFromFeed, totalRetained: result.ledger.records.length, publication: 'not_authorised' as const };
  } finally {
    if (temp) await unlink(temp).catch(error => { if (error.code !== 'ENOENT') throw error; });
    await lock.close(); await unlink(lockPath);
  }
}
