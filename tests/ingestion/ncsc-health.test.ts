import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { readNcscHealth, runNcscRecorded } from '../../ingestion/sources/ncsc-health';

const roots: string[] = [];
afterEach(async () => { for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true }); });
const url = 'https://www.ncsc.govt.nz/news/example/';
const feed = new TextEncoder().encode(`<rss><channel><item><title>Example</title><link>${url}</link><guid>${url}</guid><pubDate>Fri, 04 Dec 2026 09:00:00 +1300</pubDate></item></channel></rss>`);

it('records fetch and parse failures without changing the last successful ledger', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ncsc-health-')); roots.push(root);
  const run = (day: string, fetcher: () => Promise<Uint8Array>) => runNcscRecorded(root, fetcher, () => `2026-12-${day}T00:00:00Z`);
  expect(await readNcscHealth(root)).toBeNull();
  await run('12', async () => feed);
  const before = await readFile(join(root, 'ncsc-news.json'), 'utf8');
  await expect(run('13', async () => { throw new Error('untrusted failure detail'); })).rejects.toThrow();
  expect(await readNcscHealth(root)).toMatchObject({ outcome: 'failure', failureStage: 'fetch', consecutiveFailures: 1, lastSuccessAt: '2026-12-12T00:00:00.000Z' });
  await expect(run('14', async () => new TextEncoder().encode('<broken'))).rejects.toThrow();
  expect(await readNcscHealth(root)).toMatchObject({ failureStage: 'parse', consecutiveFailures: 2 });
  expect(await readFile(join(root, 'ncsc-news.json'), 'utf8')).toBe(before);
  expect(await readFile(join(root, 'health.json'), 'utf8')).not.toContain('untrusted failure detail');
  await run('15', async () => feed);
  expect(await readNcscHealth(root)).toMatchObject({ outcome: 'success', failureStage: null, consecutiveFailures: 0, lastSuccessAt: '2026-12-15T00:00:00.000Z' });
  await writeFile(join(root, '.ncsc-run.lock'), 'held');
  await expect(run('16', async () => feed)).rejects.toMatchObject({ code: 'EEXIST' });
});
