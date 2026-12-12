import { randomUUID } from 'node:crypto';
import { lstat, mkdir, open, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { parseNcscNews } from './ncsc-news.ts';
import { recordNcscObservations } from './ncsc-ledger.ts';

const time = z.iso.datetime({ offset: true });
const healthSchema = z.strictObject({
  schemaVersion: z.literal(1), sourceId: z.literal('nz-ncsc-news'), lastAttemptAt: time,
  lastSuccessAt: time.nullable(), outcome: z.enum(['success', 'failure']),
  failureStage: z.enum(['fetch', 'parse', 'record']).nullable(), consecutiveFailures: z.number().int().nonnegative(),
}).superRefine((health, ctx) => {
  if ((health.outcome === 'success') !== (health.failureStage === null) || (health.outcome === 'success') !== (health.consecutiveFailures === 0) || (health.outcome === 'success' && health.lastSuccessAt !== health.lastAttemptAt) || (health.lastSuccessAt && Date.parse(health.lastSuccessAt) > Date.parse(health.lastAttemptAt))) ctx.addIssue({ code: 'custom', message: 'Inconsistent source health' });
});

export async function readNcscHealth(root: string) {
  const path = join(root, 'health.json');
  try {
    const info = await lstat(path);
    if (!info.isFile() || info.isSymbolicLink() || info.size > 10_000) throw new Error('Invalid source health file');
    return healthSchema.parse(JSON.parse(await readFile(path, 'utf8')));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

/** Serialize local checks and keep operational health separate from discovery data. */
export async function runNcscRecorded(root: string, fetchBytes: () => Promise<Uint8Array>, now: () => string) {
  await mkdir(root, { recursive: true });
  const lockPath = join(root, '.ncsc-run.lock'); const lock = await open(lockPath, 'wx', 0o600);
  let temp: string | undefined;
  try {
    const previous = await readNcscHealth(root);
    const started = new Date(time.parse(now())).toISOString();
    if (previous && Date.parse(started) < Date.parse(previous.lastAttemptAt)) throw new Error('Source check time moved backwards');
    let stage: 'fetch' | 'parse' | 'record' = 'fetch';
    let result: Awaited<ReturnType<typeof recordNcscObservations>> | undefined;
    let failure: unknown; let failed = false; let latestClock = started;
    try {
      const bytes = await fetchBytes();
      stage = 'parse'; parseNcscNews(bytes);
      const observed = new Date(time.parse(now())).toISOString();
      if (Date.parse(observed) < Date.parse(started)) throw new Error('Source check time moved backwards');
      latestClock = observed;
      stage = 'record'; result = await recordNcscObservations(root, bytes, observed);
    } catch (error) { failure = error; failed = true; }
    const completed = new Date(time.parse(now())).toISOString();
    if (Date.parse(completed) < Date.parse(latestClock)) throw new Error('Source check time moved backwards');
    const health = healthSchema.parse({ schemaVersion: 1, sourceId: 'nz-ncsc-news', lastAttemptAt: completed, lastSuccessAt: failed ? previous?.lastSuccessAt ?? null : completed, outcome: failed ? 'failure' : 'success', failureStage: failed ? stage : null, consecutiveFailures: failed ? (previous?.consecutiveFailures ?? 0) + 1 : 0 });
    temp = join(root, `.health-${randomUUID()}.tmp`);
    try {
      await writeFile(temp, `${JSON.stringify(health, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
      await rename(temp, join(root, 'health.json')); temp = undefined;
    } catch (error) {
      throw new Error('Source health could not be saved; the discovery ledger may have changed', { cause: error });
    }
    if (failed) throw failure;
    return { health, result };
  } finally {
    if (temp) await unlink(temp).catch(error => { if (error.code !== 'ENOENT') throw error; });
    await lock.close(); await unlink(lockPath);
  }
}
