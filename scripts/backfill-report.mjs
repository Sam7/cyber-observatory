import { readFile } from 'node:fs/promises';
import { buildBackfillReport } from '../ingestion/review/report.ts';
try {
  const [vcdb, draft] = await Promise.all([readFile('data/review/vcdb-anz-index.json'), readFile('data/review/canonical-draft.json')]);
  console.log(JSON.stringify(buildBackfillReport(vcdb, draft), null, 2));
} catch (error) {
  console.error(`Backfill report failed: ${error instanceof Error ? error.message : String(error)}`); process.exitCode = 1;
}
