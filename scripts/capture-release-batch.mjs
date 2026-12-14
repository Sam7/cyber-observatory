import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import {CanonicalDatasetSchema} from '../src/domain/schema.ts';
import {fetchSource} from '../ingestion/http/fetch.ts';
import {fingerprintIncident} from '../ingestion/publication/eligibility.ts';
const [destination]=process.argv.slice(2);
if(!destination||process.argv.length!==3)throw new Error('Usage: node scripts/capture-release-batch.mjs <new-private-directory>');
const root=resolve(destination),repo=resolve('.');
if(root===repo||root.startsWith(repo+'/')||root.startsWith(repo+'\\'))throw new Error('Capture directory must be outside repository');
const dataset=CanonicalDatasetSchema.parse(JSON.parse(await readFile('data/review/release-batch-001.json','utf8')));
await mkdir(root,{mode:0o700});
await mkdir(join(root,'evidence'),{mode:0o700});
for(const e of dataset.evidence){
 const response=await fetchSource(e.url,{allowedHosts:['www.oaic.gov.au','www.privacy.org.nz'],allowedContentTypes:['text/html'],maxBytes:2000000,timeoutMs:20000,maxRedirects:0,maxRetries:1});
 if(response.status!==200||!response.body.length)throw new Error('Empty evidence: '+e.id);
 e.observedAt=new Date().toISOString();
 e.contentHash=createHash('sha256').update(response.body).digest('hex');
 await writeFile(join(root,'evidence',e.id+'.bin'),response.body,{flag:'wx',mode:0o600});
}
await writeFile(join(root,'captured.json'),JSON.stringify({dataset,reviews:[]},null,2)+'\n',{flag:'wx',mode:0o600});
console.log(JSON.stringify({directory:root,incidents:dataset.incidents.map(i=>({id:i.id,fingerprint:fingerprintIncident(dataset,i.id)})),status:'captured_not_approved'},null,2));
