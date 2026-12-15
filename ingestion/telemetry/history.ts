import { createHash,randomUUID } from 'node:crypto';
import { mkdir,readFile,writeFile,link,unlink,rename,realpath } from 'node:fs/promises';
import { join,resolve } from 'node:path';
import { z } from 'zod';
import { metrics,query } from './registry.ts';
import { parseRadar } from './parse.ts';
import type { collect } from './collect.ts';

export type Batch = Awaited<ReturnType<typeof collect>>;
const digest=(s:string)=>createHash('sha256').update(s).digest('hex');
const hashSchema=z.string().regex(/^[a-f0-9]{64}$/);
const entrySchema=z.object({day:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),days:z.number().int(),revision:hashSchema,receipt:hashSchema});
const indexSchema=z.object({schemaVersion:z.literal(1),entries:z.array(entrySchema)});
type Entry=z.infer<typeof entrySchema>;
export const windows=[1,7,30,90,364] as const;

export function project(batch:Batch){
  if(batch.status!=='private_unapproved'||batch.source!=='cloudflare-radar'||batch.schemaVersion!==1)throw new Error('Invalid batch');
  const registry=metrics();
  if(batch.observations.length!==registry.length)throw new Error('Incomplete batch');
  const observations=registry.map(metric=>{
    const matches=batch.observations.filter(o=>o.metricId===metric.id);
    if(matches.length!==1)throw new Error('Duplicate or missing metric');
    const o=matches[0];
    if(o.query!==query(metric,batch.day,batch.days).href||!hashSchema.safeParse(o.responseHash).success||!Number.isFinite(Date.parse(o.retrievedAt)))throw new Error('Invalid provenance');
    const raw=metric.shape==='series'?{serie_0:{timestamps:o.rows.map(r=>'timestamp' in r?r.timestamp:null),values:o.rows.map(r=>r.value)}}:{top_0:o.rows};
    const parsed=parseRadar({success:true,result:{meta:o.meta,...raw}},metric);
    const rows=[...parsed.rows].sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b),'en'));
    return {metricId:metric.id,query:o.query,normalization:metric.normalization,shape:metric.shape,scope:metric.scope??null,range:parsed.meta.dateRange,rows};
  });
  return {schemaVersion:1,source:'cloudflare-radar',status:'private_unapproved',day:batch.day,days:batch.days,observations};
}
async function immutable(root:string,body:string){
  const hash=digest(body),target=join(root,hash+'.json'),temp=join(root,'.'+randomUUID());
  try{
    await writeFile(temp,body,{flag:'wx',mode:0o600});
    try{await link(temp,target);}catch(e){if((e as NodeJS.ErrnoException).code!=='EEXIST')throw e;if(await readFile(target,'utf8')!==body)throw new Error('Corrupt immutable object',{cause:e});}
  }finally{await unlink(temp).catch(()=>{});}
  return hash;
}
async function verified(root:string,hash:string){
  const body=await readFile(join(root,hash+'.json'),'utf8');
  if(digest(body)!==hash)throw new Error('History integrity failure');
  return body;
}
/** Trusted private directory, single writer; immutable objects precede atomic index switch. */
export async function appendHistory(directory:string,batches:Batch[]){
  if(!batches.length)throw new Error('Empty collection');
  const projections=batches.map(project);
  const day=batches[0].day;
  if(batches.some(b=>b.day!==day)||new Set(batches.map(b=>b.days)).size!==batches.length)throw new Error('Mixed or duplicate windows');
  const root=resolve(directory);
  await mkdir(root,{recursive:true,mode:0o700});
  if(await realpath(root)!==root)throw new Error('Unexpected archive path');
  const lock=join(root,'.lock'),indexPath=join(root,'index.json'),temp=join(root,'.index-'+randomUUID());
  await writeFile(lock,'locked',{flag:'wx',mode:0o600});
  try{
    let entries:Entry[]=[];
    try{entries=indexSchema.parse(JSON.parse(await readFile(indexPath,'utf8'))).entries;}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;}
    for(const e of entries){await verified(root,e.revision);await verified(root,e.receipt);}
    let revisions=0;
    for(let i=0;i<batches.length;i++){
      const b=batches[i],revision=await immutable(root,JSON.stringify(projections[i]));
      const receipt=await immutable(root,JSON.stringify({revision,observations:b.observations.map(o=>({metricId:o.metricId,retrievedAt:o.retrievedAt,responseHash:o.responseHash}))}));
      const previous=entries.filter(e=>e.day===b.day&&e.days===b.days).at(-1);
      if(previous?.revision!==revision)revisions++;
      if(!entries.some(e=>e.receipt===receipt))entries.push({day:b.day,days:b.days,revision,receipt});
    }
    await writeFile(temp,JSON.stringify({schemaVersion:1,entries}),{flag:'wx',mode:0o600});
    await rename(temp,indexPath);
    return {revisions,entries:entries.length,windows:batches.length};
  }finally{await unlink(temp).catch(()=>{});await unlink(lock);}
}
