import { writeFile, readFile, mkdir } from 'node:fs/promises';
import { indexVcdbArchive } from '../ingestion/sources/vcdb.ts';
const args = process.argv.slice(2);
const dryRun = args.at(-1) === '--dry-run';
if (dryRun) args.pop();
if (args.length !== 6 || args[0] !== '--source' || args[1] !== 'vcdb' || args[2] !== '--archive' || args[4] !== '--revision') {
  console.error('Usage: npm run data:ingest -- --source vcdb --archive <local-zip> --revision <40-character-commit> [--dry-run]');
  process.exitCode = 2;
} else {
  try {
    const result = await indexVcdbArchive(args[3], args[5]);
    const approved = { revision: '2c5d47e91c646725835bc9f7bec5b810627561ad', archiveSha256: '2a5a68c120b87c8cf90ecb248d80cc8bf8359e65335bbcc19f40d65779340d3a' };
    if (result.source.revision !== approved.revision || result.source.archiveSha256 !== approved.archiveSha256) throw new Error('Archive revision or checksum is not in the recorded source registry');
    const output = 'data/review/vcdb-anz-index.json';
    const content = `${JSON.stringify(result, null, 2)}\n`;
    if (!dryRun) {
      await mkdir('data/review', { recursive: true });
      try { await writeFile(output, content, { flag: 'wx' }); }
      catch (error) {
        if (error?.code !== 'EEXIST' || await readFile(output, 'utf8') !== content) throw new Error('Review index already exists with different content; preserve it and review changes', { cause: error });
      }
    }
    console.log(JSON.stringify({ output: dryRun ? null : output, dryRun, ...result.counts, publication: 'not authorised' }, null, 2));
  } catch (error) {
    console.error(`Ingestion failed: ${error instanceof Error ? error.message : String(error)}`); process.exitCode = 1;
  }
}

