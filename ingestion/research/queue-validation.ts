import { isDeepStrictEqual } from 'node:util';
import { buildResearchQueue } from './queue.ts';

/** Check the entire generated set against its source dataset and attempts. */
export function verifyResearchGeneration(dataset: unknown, asOf: string, attempts: unknown[], queue: unknown, contexts: unknown[], contributions: unknown[] = []) {
  const expected = buildResearchQueue(dataset, asOf, attempts, contributions);
  if (!isDeepStrictEqual(queue, expected.queue)) throw new Error('Research queue differs from the current deterministic generation');
  if (!isDeepStrictEqual(contexts, expected.contexts)) throw new Error('Research contexts differ from the current deterministic generation');
}
