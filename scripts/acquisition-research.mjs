import { readFile,writeFile,rename } from 'node:fs/promises';
import { buildAcquisitionResearch } from '../ingestion/acquisition/research.ts';
const read=async p=>JSON.parse(await readFile(p,'utf8'));
const result=buildAcquisitionResearch(await read('data/acquisition/inventory.json'),await read('data/review/canonical-draft.json'),await read('data/review/vcdb-identity-leads.json'),new Date().toISOString().slice(0,10));
const path='data/generated/acquisition-research.json';
await writeFile(path+'.tmp',JSON.stringify(result,null,2)+'\n');
await rename(path+'.tmp',path);
console.log(JSON.stringify({...result.counts,recommended:result.recommended.length}));
