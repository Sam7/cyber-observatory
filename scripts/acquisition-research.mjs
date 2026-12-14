import { readFile,writeFile,rename,readdir,lstat } from 'node:fs/promises';
import { buildAcquisitionResearch } from '../ingestion/acquisition/research.ts';
const read=async p=>JSON.parse(await readFile(p,'utf8'));
const dir='data/research/contributions';
const names=(await readdir(dir)).filter(n=>n.endsWith('.json')).sort();
if(names.length>1000)throw new Error('Too many contributions');
const submissions=[];
for(const name of names){const path=dir+'/'+name;const info=await lstat(path);if(!info.isFile()||info.size>100000)throw new Error('Invalid contribution file');submissions.push(await read(path));}
const result=buildAcquisitionResearch(await read('data/acquisition/inventory.json'),await read('data/review/canonical-draft.json'),await read('data/review/vcdb-identity-leads.json'),new Date().toISOString().slice(0,10),submissions,await read('data/resolution/acquisition-reviews.json'));
const path='data/generated/acquisition-research.json';
await writeFile(path+'.tmp',JSON.stringify(result,null,2)+'\n');
await rename(path+'.tmp',path);
console.log(JSON.stringify({...result.counts,recommended:result.recommended.length}));
