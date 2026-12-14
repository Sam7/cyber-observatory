import { historicalWindows,splitWindow,windowUrl } from '../ingestion/acquisition/windows.ts';
import { gdeltRawCount } from '../ingestion/sources/gdelt.ts';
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
const history=await read('gdelt-history.json',{version:1,sources:{}});
for(const adapter of adapters.filter(a=>a.id.startsWith('gdelt-'))){
 const roots=historicalWindows(checkedAt);
 const state=history.sources[adapter.id]??{};
 const next={};
 const stats={requests:0,bytes:0,retrieved:0,added:0,changed:0,unchanged:0,errors:0};
 const key=w=>w.start+'/'+w.end;
 const visit=async w=>{
  const k=key(w),old=state[k];
  if(old?.status==='complete'||old?.status==='saturated_minimum'){next[k]=old;return;}
  if(old?.status==='split'){
   next[k]=old;
   for(const child of splitWindow(w))await visit(child);
   return;
  }
  if(stats.requests>=4)return;
  stats.requests++;
  await new Promise(resolve=>setTimeout(resolve,6000));
  try{
   const response=await fetchSource(windowUrl(adapter.url,w),adapter.policy);
   stats.bytes+=response.body.byteLength;
   const rawCount=gdeltRawCount(response.body);
   const result=mergeRecords(inventory,adapter.id,adapter.parse(response.body),checkedAt);
   inventory=result.inventory;
   for(const field of ['retrieved','added','changed','unchanged'])stats[field]+=result.counts[field];
   const children=rawCount===250?splitWindow(w):[];
   next[k]={status:rawCount<250?'complete':children.length?'split':'saturated_minimum',rawCount,checkedAt};
   for(const child of children)await visit(child);
  }catch(e){stats.errors++;next[k]={status:'error',checkedAt,error:String(e.message??e).slice(0,300)};}
 };
 // Oldest first prevents the oldest available week from expiring before collection.
 for(const root of [...roots].reverse())await visit(root);
 history.sources[adapter.id]=next;
 sources.push({id:adapter.id+'-history',status:stats.errors?'error':'ok',checkedAt,...stats,windows:Object.values(next).reduce((a,w)=>(a[w.status]=(a[w.status]??0)+1,a),{}),rootWindows:roots.length,pendingRoots:roots.filter(w=>!next[key(w)]).length});
}
const vcdb=JSON.parse(await readFile('data/review/vcdb-anz-index.json','utf8'));
if(vcdb.source.id!=='vcdb'||vcdb.source.licence!=='CC-BY-SA-4.0'||vcdb.candidates.length!==vcdb.counts.candidates)throw new Error('Invalid VCDB review index');
const enriched=await read('vcdb-enrichment.json',null);
const metadata=new Map((enriched?.sourceRevision===vcdb.source.revision&&enriched.archiveSha256===vcdb.source.archiveSha256?enriched.metadata:[]).map(m=>[m.sourceRecordId,m]));
const result=mergeRecords(inventory,'vcdb',vcdb.candidates.map(c=>({id:c.sourceRecordId,metadata:{...c,structured:metadata.get(c.sourceRecordId)??null,sourceRevision:vcdb.source.revision,licence:vcdb.source.licence,sourceUrl:vcdb.source.sourceUrl}})),checkedAt);
inventory=result.inventory;
sources.push({id:'vcdb',status:'staged_archive',checkedAt,bytes:0,counts:result.counts,revision:vcdb.source.revision,rights:vcdb.source.licence});
await write('inventory.json',inventory);
await write('gdelt-history.json',history);
await write('health.json',{version:1,checkedAt,totalRecords:inventory.records.length,sources});
console.log(JSON.stringify({totalRecords:inventory.records.length,sources},null,2));
if(sources.some(s=>s.status==='error'))process.exitCode=1;
