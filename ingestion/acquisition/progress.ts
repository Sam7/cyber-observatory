import {z} from 'zod';
const submission=z.object({contributionId:z.string(),researchedAt:z.iso.datetime({offset:true}),baseSnapshot:z.string(),evidence:z.array(z.object({sourceId:z.string(),sourceRecordId:z.string(),url:z.string()})),observations:z.array(z.object({evidenceIds:z.array(z.string())})).optional()});
export function researchProgress(rows: {sourceId:string;sourceRecordId:string;observedAt:string}[],raw:unknown[],snapshot:string,asOf:string){
 const end=Date.parse(asOf+'T23:59:59.999Z');
 const byKey=new Map<string,{contributionId:string;researchedAt:string}>();
 const key=(sourceId:string,recordId:string)=>JSON.stringify([sourceId,recordId]);
 for(const input of raw){
  const p=submission.parse(input);
  const time=Date.parse(p.researchedAt);
  if(p.baseSnapshot!==snapshot||time>end||end-time>14*86400000||!p.observations?.length)continue;
  for(const e of p.evidence){
   const k=key(e.sourceId,e.sourceRecordId),old=byKey.get(k);
   if(!old||Date.parse(old.researchedAt)<time)byKey.set(k,{contributionId:p.contributionId,researchedAt:p.researchedAt});
  }
 }
 return rows.map(r=>{
  const p=byKey.get(key(r.sourceId,r.sourceRecordId));
  return p&&Date.parse(p.researchedAt)>=Date.parse(r.observedAt)?{status:'proposal_pending' as const,...p}:{status:'due' as const};
 });
}
