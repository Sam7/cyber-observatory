import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { recordNcscObservations } from '../../ingestion/sources/ncsc-ledger';

const roots: string[] = [];
afterEach(async () => { for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true }); });
const item = (slug: string, title: string) => `<item><title>${title}</title><link>https://www.ncsc.govt.nz/news/${slug}/</link><pubDate>Fri, 04 Dec 2026 09:00:00 +1300</pubDate><guid>https://www.ncsc.govt.nz/news/${slug}/</guid></item>`;
const feed = (...items: string[]) => new TextEncoder().encode(`<rss><channel>${items.join('')}</channel></rss>`);

it('retains revisions, avoids timestamp-only writes and preserves the ledger on failure', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ncsc-ledger-')); roots.push(root);
  const first = feed(item('first', 'Original'), item('second', 'Second'));
  expect(await recordNcscObservations(root, first, '2026-12-12T00:00:00Z')).toMatchObject({ added: 2, changed: 0, totalRetained: 2 });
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
});
