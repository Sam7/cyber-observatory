import {readFile,writeFile,lstat,mkdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {CanonicalDatasetSchema} from '../src/domain/schema.ts';
import {PublishedManifestSchema} from '../src/domain/published-snapshot.ts';
import {appendNewIncidents} from '../ingestion/publication/additions.ts';
const [approved,evidenceDir,destination]=process.argv.slice(2);
if(!destination||process.argv.length!==5)throw new Error('Usage: node scripts/publish-additions.mjs <approved-json> <evidence-dir> <new-output-dir>');
const read=async(path,max=30000000)=>{const info=await lstat(path);if(!info.isFile()||info.size>max)throw new Error('Invalid input: '+path);return readFile(path);};
const manifest=PublishedManifestSchema.parse(JSON.parse(await read('public/data/manifest.json')));
const previousAssets={};
for(const name of Object.values(manifest.assets))previousAssets[name]=(await read(join('public/data',name))).toString('utf8');
const input=JSON.parse(await read(approved,10000000));
const dataset=CanonicalDatasetSchema.parse(input.dataset),evidenceBytes={};
let total=0;
for(const e of dataset.evidence){
 if(!/^[a-z0-9][a-z0-9._-]*$/.test(e.id))throw new Error('Unsafe evidence ID');
 const bytes=await read(join(evidenceDir,e.id+'.bin'),10000000);
 total+=bytes.length;if(total>100000000)throw new Error('Evidence exceeds aggregate limit');
 evidenceBytes[e.id]=bytes;
}
const result=appendNewIncidents(manifest,previousAssets,{dataset,reviews:input.reviews,evidenceBytes,generatedAt:new Date().toISOString(),coverage:manifest.coverage,previousIncidentIds:[],removals:[]});
const root=resolve(destination);
await mkdir(root,{mode:0o700});
for(const [name,content] of Object.entries(result.assets))await writeFile(join(root,name),content,{flag:'wx'});
await writeFile(join(root,'manifest.json'),JSON.stringify(result.manifest)+'\n',{flag:'wx'});
console.log(JSON.stringify({added:result.added,manifest:result.manifest,output:root},null,2));
