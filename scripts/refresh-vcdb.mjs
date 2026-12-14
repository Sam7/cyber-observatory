import { readFile,mkdtemp,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { VcdbIndexSchema } from '../ingestion/sources/vcdb.ts';
import { fingerprintDataset } from '../ingestion/publication/eligibility.ts';
const read=async p=>JSON.parse(await readFile(p,'utf8'));
const index=VcdbIndexSchema.parse(await read('data/review/vcdb-anz-index.json'));
const datasetFingerprint=fingerprintDataset(await read('data/review/canonical-draft.json'));
const indexFingerprint=createHash('sha256').update(JSON.stringify(index)).digest('hex');
const revision='2c5d47e91c646725835bc9f7bec5b810627561ad';
const sha='2a5a68c120b87c8cf90ecb248d80cc8bf8359e65335bbcc19f40d65779340d3a';
if(index.source.revision!==revision||index.source.archiveSha256!==sha)throw new Error('Unapproved archive revision');
let previous;
try{previous=await read('data/acquisition/vcdb-enrichment.json');}catch(e){if(e.code!=='ENOENT')throw e;}
if(previous?.sourceRevision===revision&&previous.archiveSha256===sha&&previous.datasetFingerprint===datasetFingerprint&&previous.indexFingerprint===indexFingerprint&&previous.metadata?.length===index.candidates.length){console.log('VCDB enrichment already current');process.exit(0);}
const dir=await mkdtemp(join(tmpdir(),'vcdb-'));
try{
 const archive=join(dir,'archive.zip');
 execFileSync('curl',['--fail','--silent','--show-error','--proto','=https','--max-time','120','--max-filesize','200000000','--output',archive,'https://codeload.github.com/vz-risk/VCDB/zip/'+revision],{stdio:'inherit',timeout:130000});
 const bytes=await readFile(archive);
 if(bytes.length>200000000||createHash('sha256').update(bytes).digest('hex')!==sha)throw new Error('Archive integrity check failed');
 execFileSync(process.execPath,['scripts/enrich-vcdb.mjs',archive],{stdio:'inherit',timeout:120000});
 console.log(JSON.stringify({archiveBytes:bytes.length,revision}));
}finally{await rm(dir,{recursive:true,force:true});}
