import { readFile } from 'node:fs/promises';
import { reconcileLocalReview } from '../ingestion/reconciliation/local-review.ts';
try {
  const paths = ['data/review/anz-candidates.json', 'data/review/canonical-draft.json', 'data/overrides/reconciliation.json'];
  const values = await Promise.all(paths.map(async path => JSON.parse(await readFile(path, 'utf8'))));
  console.log(JSON.stringify(reconcileLocalReview(...values, new Date().toISOString()), null, 2));
} catch (error) { console.error(`Reconciliation failed: ${error instanceof Error ? error.message : String(error)}`); process.exitCode = 1; }
