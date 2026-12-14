import {acquisitionReviews} from './review.ts';
import {researchProgress} from './progress.ts';
import { z } from 'zod';
import { inventorySchema } from './store.ts';
import { CanonicalDatasetSchema } from '../../src/domain/schema.ts';
import { buildIdentityIndex } from '../reconciliation/candidates.ts';
import { fingerprintDataset } from '../publication/eligibility.ts';
const historical=z.object({sourceRecordId:z.string(),incidentRecordId:z.string(),countries:z.array(z.enum(['AU','NZ'])),occurrence:z.object({year:z.number().int().nullable(),month:z.number().int().nullable(),day:z.number().int().nullable()}).nullable(),hasNameField:z.boolean(),hasReferenceField:z.boolean(),sourceRevision:z.string(),structured:z.object({sourceRecordId:z.string(),actions:z.array(z.string()),attributes:z.array(z.string()),industryCode:z.string().nullable()}).nullable().optional()});
const news=z.object({title:z.string(),url:z.url(),publishedAt:z.iso.datetime()});
const notice=z.object({agency:z.string(),day:z.iso.date(),url:z.url()});
const hints=z.object({version:z.literal(1),leads:z.array(z.object({sourceRecordId:z.string(),incidentId:z.string(),basis:z.string()}))});
export function buildAcquisitionResearch(raw:unknown,rawDataset:unknown,rawHints:unknown,asOf:string,submissions:unknown[]=[],reviews:unknown={version:1,decisions:[]}){
 const inventory=inventorySchema.parse(raw),dataset=CanonicalDatasetSchema.parse(rawDataset),known=hints.parse(rawHints);
 const day=z.iso.date().parse(asOf), match=buildIdentityIndex(dataset),ids=new Set(dataset.incidents.map(i=>i.id));
 const rows=inventory.records.map(r=>{
  const revision=r.revisions.at(-1)!;
  const base={sourceId:r.sourceId,sourceRecordId:r.id,revision:revision.hash,observedAt:revision.observedAt};
  if(r.sourceId==='vcdb'){
   const m=historical.parse(revision.metadata);
   const identityHints=known.leads.filter(h=>h.sourceRecordId===r.id&&ids.has(h.incidentId));
   return {...base,kind:'historical' as const,metadata:m,identityHints,matchReasons:[],priority:identityHints.length?2:3};
  }
  if(r.sourceId==='au-oaic-media'){
   const m=z.object({title:z.string(),url:z.url()}).parse(revision.metadata);
   const matches=match({names:[],title:m.title,evidence:[{url:m.url,sourceId:r.sourceId,sourceRecordId:r.id}]});
   return {...base,kind:'news' as const,metadata:{...m,publishedAt:null},identityHints:[],matchReasons:matches.matchReasons,priority:/\b(?:breach|cyber|ransomware|incident)\b/i.test(m.title)?1:4};
  }
  if(r.sourceId==='nz-ncsc-news'||r.sourceId==='nz-opc-news'){
   const m=news.parse(revision.metadata);
   const matches=match({names:[],title:m.title,evidence:[{url:m.url,sourceId:r.sourceId,sourceRecordId:r.id}]});
   const relevant=/\b(?:cyber.?attack|breach|incident|ransomware|compromis\w*|extortion)\b/i.test(m.title);
   return {...base,kind:'news' as const,metadata:m,identityHints:[],matchReasons:matches.matchReasons,priority:relevant?1:4};
  }
  if(r.sourceId==='gdelt-australia'||r.sourceId==='gdelt-newzealand'){
   const m=z.object({url:z.url(),seenAt:z.iso.datetime(),domain:z.string(),sourceCountry:z.string(),language:z.string()}).parse(revision.metadata);
   const matches=match({names:[],evidence:[{url:m.url,sourceId:r.sourceId,sourceRecordId:r.id}]});
   return {...base,kind:'media' as const,metadata:m,identityHints:[],matchReasons:matches.matchReasons,priority:1};
  }
  if(r.sourceId==='nsw-ipc-notices'){
   const m=notice.parse(revision.metadata);
   const matches=match({names:[m.agency],evidence:[{url:m.url,sourceId:r.sourceId,sourceRecordId:r.id}]});
   return {...base,kind:'notice' as const,metadata:m,identityHints:[],matchReasons:matches.matchReasons,priority:1};
  }
  throw new Error('Unsupported acquisition source: '+r.sourceId);
 });
 rows.sort((a,b)=>a.priority-b.priority||a.sourceId.localeCompare(b.sourceId)||a.sourceRecordId.localeCompare(b.sourceRecordId));
 const snapshot=fingerprintDataset(dataset);
 const progress=researchProgress(rows,submissions,snapshot,day);
 const dispositions=acquisitionReviews(reviews,rows,ids,day);
 const tracked=rows.map((r,i)=>({...r,research:dispositions[i]??progress[i]}));
 const due=tracked.filter(r=>r.research.status==='due');
 const historicalRows=due.filter(r=>r.kind==='historical'&&r.priority===3);
 const offset=Math.floor(Date.parse(day)/86400000)%Math.max(1,historicalRows.length);
 const rotating=[...historicalRows.slice(offset),...historicalRows.slice(0,offset)].slice(0,5);
 return {version:1,asOf:day,baseSnapshot:snapshot,counts:{due:due.length,proposalPending:tracked.filter(r=>r.research.status==='proposal_pending').length,reviewedLinked:tracked.filter(r=>r.research.status==='reviewed_linked').length,reviewedOutOfScope:tracked.filter(r=>r.research.status==='reviewed_out_of_scope').length,total:rows.length,historical:rows.filter(r=>r.kind==='historical').length,news:rows.filter(r=>r.kind==='news').length,media:rows.filter(r=>r.kind==='media').length,notices:rows.filter(r=>r.kind==='notice').length},recommended:[...due.filter(r=>r.priority===1&&r.kind!=='media').slice(0,10),...due.filter(r=>r.kind==='media').sort((a,b)=>String(b.metadata.seenAt).localeCompare(String(a.metadata.seenAt))).slice(0,10),...due.filter(r=>r.priority===2).slice(0,5),...rotating],records:tracked};
}
