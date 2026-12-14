import {describe,it,expect} from 'vitest';
import {researchProgress} from '../../ingestion/acquisition/progress.ts';
const row={sourceId:'official',sourceRecordId:'one',observedAt:'2026-12-10T00:00:00Z'};
const proposal={contributionId:'p1',baseSnapshot:'snapshot',researchedAt:'2026-12-11T00:00:00Z',evidence:[{sourceId:'official',sourceRecordId:'one',url:'https://example.org/one'}],observations:[{evidenceIds:['e1']}]};
describe('acquisition research progress',()=>{
 it('temporarily holds exact source identity matches',()=>expect(researchProgress([row],[proposal],'snapshot','2026-12-14')[0].status).toBe('proposal_pending'));
 it('reopens changed, stale or unrelated records',()=>{
  expect(researchProgress([{...row,observedAt:'2026-12-12T00:00:00Z'}],[proposal],'snapshot','2026-12-14')[0].status).toBe('due');
  expect(researchProgress([row],[proposal],'different','2026-12-14')[0].status).toBe('due');
  expect(researchProgress([row],[proposal],'snapshot','2027-01-01')[0].status).toBe('due');
  expect(researchProgress([{...row,sourceRecordId:'two'}],[proposal],'snapshot','2026-12-14')[0].status).toBe('due');
 });
});
