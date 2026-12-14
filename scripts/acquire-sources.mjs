import { readFile,writeFile,mkdir,rename } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { adapters } from '../ingestion/acquisition/registry.ts';
import { inventorySchema,mergeRecords } from '../ingestion/acquisition/store.ts';
import { fetchSource } from '../ingestion/http/fetch.ts';
const dir='data/acquisition';
await mkdir(dir,{recursive:true});
const read=async(name,fallback)=>{try{return JSON.parse(await readFile(dir+'/'+name,'utf8'));}catch(e){if(e.code==='ENOENT')return fallback;throw e;}};
const write=async(name,value)=>{const path=dir+'/'+name;await writeFile(path+'.tmp',JSON.stringify(value,null,2)+'\n');await rename(path+'.tmp',path);};
let inventory=inventorySchema.parse(await read('inventory.json',{version:1,records:[]}));
const previous=await read('health.json',{sources:[]});
const checkedAt=new Date().toISOString();
const sources=[];
for(const adapter of adapters){
  const old=previous.sources.find(s=>s.id===adapter.id);
  if(adapter.id.startsWith('gdelt-')) await new Promise(resolve=>setTimeout(resolve,6000));
  let bytes=0;
  try {
    const response=await fetchSource(adapter.url,adapter.policy,{etag:inventory.records.some(r=>r.sourceId===adapter.id)?old?.etag??undefined:undefined,lastModified:inventory.records.some(r=>r.sourceId===adapter.id)?old?.lastModified??undefined:undefined});
    bytes=response.body.byteLength;
    if(response.status===304){
      sources.push({...old,id:adapter.id,checkedAt,lastSuccess:checkedAt,status:'ok',httpStatus:304,bytes,counts:{retrieved:0,added:0,changed:0,unchanged:0}});
      continue;
    }
    const result=mergeRecords(inventory,adapter.id,adapter.parse(response.body),checkedAt);
    inventory=result.inventory;
    sources.push({id:adapter.id,url:adapter.url,rights:adapter.rights,checkedAt,lastSuccess:checkedAt,status:'ok',httpStatus:200,bytes,bodyHash:createHash('sha256').update(response.body).digest('hex'),etag:response.etag,lastModified:response.lastModified,counts:result.counts,...(adapter.id.startsWith('gdelt-')?{coverage:'bounded_query_not_exhaustive'}:{})});
  } catch(e){
    sources.push({...old,id:adapter.id,url:adapter.url,rights:adapter.rights,checkedAt,status:'error',bytes,counts:{retrieved:0,added:0,changed:0,unchanged:0},error:String(e.message??e).slice(0,300)});
  }
}
const vcdb=JSON.parse(await readFile('data/review/vcdb-anz-index.json','utf8'));
if(vcdb.source.id!=='vcdb'||vcdb.source.licence!=='CC-BY-SA-4.0'||vcdb.candidates.length!==vcdb.counts.candidates)throw new Error('Invalid VCDB review index');
const result=mergeRecords(inventory,'vcdb',vcdb.candidates.map(c=>({id:c.sourceRecordId,metadata:{...c,sourceRevision:vcdb.source.revision,licence:vcdb.source.licence,sourceUrl:vcdb.source.sourceUrl}})),checkedAt);
inventory=result.inventory;
sources.push({id:'vcdb',status:'staged_archive',checkedAt,bytes:0,counts:result.counts,revision:vcdb.source.revision,rights:vcdb.source.licence});
await write('inventory.json',inventory);
await write('health.json',{version:1,checkedAt,totalRecords:inventory.records.length,sources});
console.log(JSON.stringify({totalRecords:inventory.records.length,sources},null,2));
if(sources.some(s=>s.status==='error'))process.exitCode=1;
