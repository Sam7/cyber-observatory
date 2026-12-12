import { readFile } from 'node:fs/promises';
import { PilotDatasetSchema } from '../src/domain/pilot.ts';
import { CanonicalDatasetSchema } from '../src/domain/schema.ts';
import { VcdbIndexSchema } from '../ingestion/sources/vcdb.ts';

const args = process.argv.slice(2);
const schemas = { pilot: PilotDatasetSchema, canonical: CanonicalDatasetSchema, vcdb: VcdbIndexSchema };
let inputs = [['pilot', 'data/incidents.json'], ['vcdb', 'data/review/vcdb-anz-index.json'], ['canonical', 'data/review/canonical-draft.json']];
if (args.length > 0) {
  if (args.length !== 2 || !['--pilot', '--canonical', '--vcdb'].includes(args[0])) {
    console.error('Usage: node scripts/validate-data.mjs [--pilot|--canonical|--vcdb path]');
    process.exitCode = 2;
    inputs = [];
  } else inputs = [[args[0].slice(2), args[1]]];
}
for (const [mode, path] of inputs) {
  try {
    const input = JSON.parse(await readFile(path, 'utf8'));
    const result = schemas[mode].safeParse(input);
    if (!result.success) {
      for (const issue of result.error.issues) console.error(`${path}: ${issue.path.join('.') || '(root)'}: ${issue.message}`);
      process.exitCode = 1;
    } else {
      const count = mode === 'vcdb' ? result.data.candidates.length : result.data.incidents.length;
      console.log(`Validated ${count} ${mode} records in ${path}. Schema validation does not verify evidence or authorise publication.`);
    }
  } catch (error) {
    console.error(`Could not read or parse ${path}: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}

