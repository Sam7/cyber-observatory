import { readFile, writeFile } from 'node:fs/promises';
import { assembleRelease } from '../ingestion/publication/projection.ts';
const [baselinePath,draftPath,outputPath] = process.argv.slice(2);
if (!baselinePath || !draftPath || !outputPath || process.argv.length !== 5) throw new Error('Usage: node scripts/assemble-release.mjs <approved-baseline.json> <reviewed-draft.json> <new-output.json>');
const read = async path => JSON.parse(await readFile(path,'utf8'));
const result = assembleRelease(await read(baselinePath),await read(draftPath));
await writeFile(outputPath,JSON.stringify({dataset:result.dataset,reviews:result.reviews},null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({retained:result.retained,pending:result.pending,incidents:result.dataset.incidents.length}));
