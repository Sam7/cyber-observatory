import { readFile } from 'node:fs/promises';
import { discoverVcdbLeads } from '../ingestion/reconciliation/vcdb-discovery.ts';
const args = process.argv.slice(2);
if (args.length !== 2 || args[0] !== '--archive') {
  console.error('Usage: npm run data:discover:vcdb -- --archive <local-zip>');
  process.exitCode = 2;
} else {
  try {
    const index = JSON.parse(await readFile('data/review/vcdb-anz-index.json', 'utf8'));
    const dataset = JSON.parse(await readFile('data/review/canonical-draft.json', 'utf8'));
    console.log(JSON.stringify(await discoverVcdbLeads(args[1], index, dataset), null, 2));
  } catch (error) {
    console.error(`VCDB discovery failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
