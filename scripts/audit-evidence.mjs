import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { auditEvidence } from '../ingestion/review/evidence.ts';
const args=process.argv.slice(2);
if(args.length !== 0 && args.length !== 2) { console.error('Usage: npm run data:evidence:check -- [<canonical-json> <evidence-directory>]'); process.exitCode=2; }
else {
  try {
    const dataset=JSON.parse(await readFile(args[0] ?? 'data/review/canonical-draft.json','utf8'));
    const report=await auditEvidence(dataset,resolve(args[1] ?? 'data/private/evidence'));
    console.log(JSON.stringify(report,null,2));
    if(report.records.some(item=>item.status === 'hash_mismatch')) process.exitCode=1;
  } catch(error) { console.error(`Evidence audit failed: ${error instanceof Error ? error.message : String(error)}`); process.exitCode=1; }
}
