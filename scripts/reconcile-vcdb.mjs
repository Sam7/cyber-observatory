import { readFile } from 'node:fs/promises';
import { reviewVcdbIdentities } from '../ingestion/reconciliation/vcdb-review.ts';
try {
  const paths = ['data/review/vcdb-anz-index.json', 'data/review/canonical-draft.json', 'data/review/vcdb-identity-leads.json', 'data/overrides/vcdb-identities.json'];
  const values = await Promise.all(paths.map(async path => JSON.parse(await readFile(path, 'utf8'))));
  console.log(JSON.stringify(reviewVcdbIdentities(...values, new Date().toISOString()), null, 2));
} catch (error) { console.error(`VCDB identity review failed: ${error instanceof Error ? error.message : String(error)}`); process.exitCode = 1; }
