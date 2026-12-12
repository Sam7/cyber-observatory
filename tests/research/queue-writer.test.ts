import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { buildResearchQueue } from '../../ingestion/research/queue';
import { writeResearchQueue } from '../../ingestion/research/queue-writer';

const roots: string[] = [];
afterEach(async () => { for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true }); });
const dataset = JSON.parse(readFileSync('data/review/canonical-draft.json', 'utf8'));

it('serializes writers and leaves a detectable mismatch if interrupted before the index swap', async () => {
  const root = await mkdtemp(join(tmpdir(), 'research-queue-')); roots.push(root);
  const first = buildResearchQueue(dataset, '2026-12-12');
  const next = buildResearchQueue(dataset, '2026-12-13');
  await writeResearchQueue(root, async () => first);
  await expect(writeResearchQueue(root, async () => next, async () => { throw new Error('interrupted'); })).rejects.toThrow('interrupted');
  const index = JSON.parse(await readFile(join(root, 'research-queue.json'), 'utf8'));
  const packet = JSON.parse(await readFile(join(root, 'research-context', `${next.contexts[0].taskId}.json`), 'utf8'));
  expect(index.generationId).toBe(first.queue.generationId);
  expect(packet.generationId).toBe(next.queue.generationId);
  expect(packet.generationId).not.toBe(index.generationId);
  await writeResearchQueue(root, async () => next);
  await writeFile(join(root, '.research-queue.lock'), 'held');
  await expect(writeResearchQueue(root, async () => first)).rejects.toMatchObject({ code: 'EEXIST' });
  expect(JSON.parse(await readFile(join(root, 'research-queue.json'), 'utf8')).generationId).toBe(next.queue.generationId);
});
