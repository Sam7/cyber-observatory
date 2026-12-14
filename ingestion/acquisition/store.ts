import { createHash } from 'node:crypto';
import { z } from 'zod';
import type { RecordInput } from './registry.ts';
const hash=z.string().regex(/^[a-f0-9]{64}$/);
const revision=z.object({hash,observedAt:z.iso.datetime(),metadata:z.record(z.string(),z.unknown())}).strict();
const record=z.object({sourceId:z.string().min(1),id:z.string().min(1),revisions:z.array(revision).min(1)}).strict();
export const inventorySchema=z.object({version:z.literal(1),records:z.array(record)}).strict();
export type Inventory=z.infer<typeof inventorySchema>;
function stable(value:unknown):unknown {
  if(Array.isArray(value)) return value.map(stable);
  if(value!==null && typeof value==='object') return Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>[k,stable(v)]));
  return value;
}
export function digest(value:unknown) { return createHash('sha256').update(JSON.stringify(stable(value))).digest('hex'); }
export function mergeRecords(raw:unknown,sourceId:string,items:RecordInput[],observedAt:string) {
  const inventory=inventorySchema.parse(raw);
  z.iso.datetime().parse(observedAt);
  const key=(s:string,id:string)=>JSON.stringify([s,id]);
  const records=new Map(inventory.records.map(r=>[key(r.sourceId,r.id),r]));
  if(records.size!==inventory.records.length) throw new Error('Duplicate stored record');
  const seen=new Set<string>();
  let added=0,changed=0,unchanged=0;
  for(const item of items){
    if(!item.id || seen.has(item.id)) throw new Error('Duplicate or empty incoming source identity');
    seen.add(item.id);
    const k=key(sourceId,item.id), previous=records.get(k), hash=digest(item.metadata);
    if(previous?.revisions.at(-1)?.hash===hash){unchanged++;continue;}
    const next={hash,observedAt,metadata:item.metadata};
    if(previous){previous.revisions.push(next);changed++;}
    else {records.set(k,{sourceId,id:item.id,revisions:[next]});added++;}
  }
  return {inventory:inventorySchema.parse({version:1,records:[...records.values()].sort((a,b)=>key(a.sourceId,a.id).localeCompare(key(b.sourceId,b.id)))}),counts:{retrieved:items.length,added,changed,unchanged}};
}
