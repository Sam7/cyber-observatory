import {z} from 'zod';
const decision=z.strictObject({
 decisionId:z.string().min(1).max(160),sourceId:z.string().min(1),sourceRecordId:z.string().min(1),
 revision:z.string().regex(/^[a-f0-9]{64}$/),observedAt:z.iso.datetime(),reviewedAt:z.iso.datetime(),
 reviewer:z.string().min(1).max(160),rationale:z.string().min(1).max(2000),
 outcome:z.enum(['linked','out_of_scope','reopen']),incidentId:z.string().min(1).nullable(),
 supersedes:z.string().nullable()
});
const ledger=z.strictObject({version:z.literal(1),decisions:z.array(decision).max(100000)});
type Decision=z.infer<typeof decision>;
export function acquisitionReviews(raw:unknown,rows:{sourceId:string;sourceRecordId:string;revision:string;observedAt:string}[],incidentIds:Set<string>,asOf:string){
 const entries=ledger.parse(raw).decisions;
 const active=new Map<string,Decision>(),seen=new Set<string>();
 const key=(r:{sourceId:string;sourceRecordId:string})=>JSON.stringify([r.sourceId,r.sourceRecordId]);
 const cutoff=Date.parse(asOf+'T23:59:59.999Z');
 for(const d of entries){
  const old=active.get(key(d)),time=Date.parse(d.reviewedAt);
  if(seen.has(d.decisionId)||d.supersedes!==(old?.decisionId??null)||time>cutoff||time<Date.parse(d.observedAt)||(old&&time<Date.parse(old.reviewedAt)))throw new Error('Invalid acquisition review history: '+d.decisionId);
  if(d.outcome==='linked'?(!d.incidentId||!incidentIds.has(d.incidentId)):d.incidentId!==null)throw new Error('Invalid acquisition review target: '+d.decisionId);
  seen.add(d.decisionId);active.set(key(d),d);
 }
 return rows.map(r=>{
  const d=active.get(key(r));
  if(!d||d.revision!==r.revision||d.observedAt!==r.observedAt)return null;
  return {status:d.outcome==='reopen'?'due' as const:d.outcome==='linked'?'reviewed_linked' as const:'reviewed_out_of_scope' as const,decisionId:d.decisionId,incidentId:d.incidentId};
 });
}
