import {describe,it,expect} from 'vitest';
import {acquisitionReviews} from '../../ingestion/acquisition/review.ts';
const row={sourceId:'source',sourceRecordId:'record',revision:'a'.repeat(64),observedAt:'2026-12-10T00:00:00Z'};
const d={...row,decisionId:'d1',reviewedAt:'2026-12-11T00:00:00Z',reviewer:'reviewer',rationale:'Reviewed official document',outcome:'linked',incidentId:'incident',supersedes:null};
const run=(decisions:unknown[],rows=[row])=>acquisitionReviews({version:1,decisions},rows,new Set(['incident']),'2026-12-14');
describe('acquisition review ledger',()=>{
 it('links only exact reviewed revisions',()=>{
  expect(run([d])[0]?.status).toBe('reviewed_linked');
  expect(run([d],[{...row,revision:'b'.repeat(64)}])[0]).toBeNull();
  expect(run([d],[{...row,observedAt:'2026-12-12T00:00:00Z'}])[0]).toBeNull();
 });
 it('supports explicit reopening',()=>expect(run([d,{...d,decisionId:'d2',supersedes:'d1',outcome:'reopen',incidentId:null}])[0]?.status).toBe('due'));
 it('rejects unknown targets, duplicate IDs and broken history',()=>{
  expect(()=>run([{...d,incidentId:'missing'}])).toThrow();
  expect(()=>run([d,d])).toThrow();
  expect(()=>run([{...d,supersedes:'missing'}])).toThrow();
 });
});
