import { resolve } from 'node:path';
import { compareSnapshots } from '../ingestion/publication/writer.ts';
const args = process.argv.slice(2);
if (args.length !== 2 || args.some(arg => arg.startsWith('-'))) {
  console.error('Usage: npm run data:compare -- <before-directory> <after-directory>'); process.exitCode = 2;
} else {
  try { console.log(JSON.stringify(await compareSnapshots(resolve(args[0]), resolve(args[1])), null, 2)); }
  catch (error) { console.error(`Snapshot comparison failed: ${error instanceof Error ? error.message : String(error)}`); process.exitCode = 1; }
}
