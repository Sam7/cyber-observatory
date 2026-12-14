import { describe,it,expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { mergeRecords } from '../../ingestion/acquisition/store.ts';
import { buildAcquisitionResearch } from '../../ingestion/acquisition/research.ts';
const read=(p:string)=>JSON.parse(readFileSync(p,'utf8'));
describe('acquisition research handoff',()=>{
 it('includes all real historical records without inventing disclosure dates or identities',()=>{
  const index=read('data/review/vcdb-anz-index.json');
  const inventory=mergeRecords({version:1,records:[]},'vcdb',index.candidates.map((c:Record<string,unknown>)=>({id:String(c.sourceRecordId),metadata:{...c,sourceRevision:index.source.revision}})),'2026-12-14T00:00:00Z').inventory;
  const result=buildAcquisitionResearch(inventory,read('data/review/canonical-draft.json'),read('data/review/vcdb-identity-leads.json'),'2026-12-14');
  expect(result.counts.historical).toBe(index.candidates.length);
  expect(result.records.every(r=>r.kind==='historical'&&r.matchReasons.length===0)).toBe(true);
  expect(result.recommended.length).toBeGreaterThan(0);
 });
});
