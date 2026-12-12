import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { auditNcscCaptures, recordNcscObservations } from '../../ingestion/sources/ncsc-ledger';

const roots: string[] = [];
afterEach(async () => { for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true }); });
const item = (slug: string, title: string) => `<item><title>${title}</title><link>https://www.ncsc.govt.nz/news/${slug}/</link><pubDate>Fri, 04 Dec 2026 09:00:00 +1300</pubDate><guid>https://www.ncsc.govt.nz/news/${slug}/</guid></item>`;
const feed = (...items: string[]) => new TextEncoder().encode(`<rss><channel>${items.join('')}</channel></rss>`);

it('retains revisions, avoids timestamp-only writes and preserves the ledger on failure', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ncsc-ledger-')); roots.push(root);
  const first = feed(item('first', 'Original'), item('second', 'Second'));
  expect(await recordNcscObservations(root, first, '2026-12-12T00:00:00Z')).toMatchObject({ added: 2, changed: 0, totalRetained: 2 });
  expect(await auditNcscCaptures(root)).toMatchObject({ records: 2, captures: 1, unboundRevisions: 0 });
  const path = join(root, 'ncsc-news.json'); const before = await readFile(path, 'utf8');
  expect(await recordNcscObservations(root, first, '2026-12-13T00:00:00Z')).toMatchObject({ added: 0, changed: 0, unchanged: 2 });
  expect(await readFile(path, 'utf8')).toBe(before);
  expect(await recordNcscObservations(root, feed(item('first', 'Revised')), '2026-12-14T00:00:00Z')).toMatchObject({ added: 0, changed: 1, absentFromFeed: 1, totalRetained: 2 });
  const revised = await readFile(path, 'utf8'); const ledger = JSON.parse(revised);
  expect(ledger.records.find((record: { url: string }) => record.url.includes('/first/')).revisions.map((entry: { title: string }) => entry.title)).toEqual(['Original', 'Revised']);
  await expect(recordNcscObservations(root, new TextEncoder().encode('<broken'), '2026-12-15T00:00:00Z')).rejects.toThrow();
  expect(await readFile(path, 'utf8')).toBe(revised);
  await writeFile(join(root, '.ncsc-news.lock'), 'held');
  await expect(recordNcscObservations(root, first, '2026-12-15T00:00:00Z')).rejects.toMatchObject({ code: 'EEXIST' });
  expect(await readFile(path, 'utf8')).toBe(revised);
  const hash = ledger.records[0].revisions[0].capture.sha256;
  await writeFile(join(root, 'captures', `${hash}.xml`), 'corrupt');
  await expect(auditNcscCaptures(root)).rejects.toThrow('Invalid source capture');
});

it('binds a later capture to an older unbound revision without changing its original observation time', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ncsc-legacy-')); roots.push(root);
  const contents = feed(item('first', 'Original'));
  await recordNcscObservations(root, contents, '2026-12-12T00:00:00Z');
  const path = join(root, 'ncsc-news.json'); const ledger = JSON.parse(await readFile(path, 'utf8'));
  delete ledger.records[0].revisions[0].capture;
  await writeFile(path, JSON.stringify(ledger));
  expect(await recordNcscObservations(root, contents, '2026-12-13T00:00:00Z')).toMatchObject({ captured: 1, changed: 0 });
  const updated = JSON.parse(await readFile(path, 'utf8')).records[0].revisions[0];
  expect(updated.firstObservedAt).toBe('2026-12-12T00:00:00.000Z');
  expect(updated.capture.observedAt).toBe('2026-12-13T00:00:00.000Z');
});

it('rejects a ledger revision that its cited capture does not contain', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ncsc-mismatch-')); roots.push(root);
  const contents = feed(item('first', 'Original'));
  await recordNcscObservations(root, contents, '2026-12-12T00:00:00Z');
  const path = join(root, 'ncsc-news.json'); const ledger = JSON.parse(await readFile(path, 'utf8'));
  ledger.records[0].revisions[0].title = 'Unsupported change';
  const altered = JSON.stringify(ledger); await writeFile(path, altered);
  await expect(auditNcscCaptures(root)).rejects.toThrow('does not support');
  await expect(recordNcscObservations(root, contents, '2026-12-13T00:00:00Z')).rejects.toThrow('does not support');
  expect(await readFile(path, 'utf8')).toBe(altered);
});

it('retains a new revision when only the feed description changes', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ncsc-description-')); roots.push(root);
  const base = item('first', 'Original');
  const original = feed(base.replace('</item>', '<description><![CDATA[first text]]></description></item>'));
  const updated = feed(base.replace('</item>', '<description><![CDATA[updated text]]></description></item>'));
  await recordNcscObservations(root, original, '2026-12-12T00:00:00Z');
  expect(await recordNcscObservations(root, updated, '2026-12-13T00:00:00Z')).toMatchObject({ changed: 1 });
  const ledger = JSON.parse(await readFile(join(root, 'ncsc-news.json'), 'utf8'));
  expect(ledger.records[0].revisions).toHaveLength(2);
  expect(JSON.stringify(ledger)).not.toContain('updated text');
  expect(await auditNcscCaptures(root)).toMatchObject({ captures: 2, unboundRevisions: 0 });
});

it('distinguishes a newly introduced description baseline from a source change', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ncsc-baseline-')); roots.push(root);
  const contents = feed(item('first', 'Original'));
  await recordNcscObservations(root, contents, '2026-12-12T00:00:00Z');
  const path = join(root, 'ncsc-news.json'); const ledger = JSON.parse(await readFile(path, 'utf8'));
  delete ledger.records[0].revisions[0].descriptionHash;
  await writeFile(path, JSON.stringify(ledger));
  expect(await recordNcscObservations(root, contents, '2026-12-13T00:00:00Z')).toMatchObject({ changed: 0, baselined: 1, unchanged: 0 });
  expect(JSON.parse(await readFile(path, 'utf8')).records[0].revisions).toHaveLength(2);
});
