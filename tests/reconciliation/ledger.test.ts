import { describe,it,expect } from 'vitest';
import { replayLedger, resolveLedgerObservations } from '../../ingestion/reconciliation/ledger.ts';
const now = '2026-12-14T00:00:00Z';
const base = {decisionId:'d1',sourceId:'regulator',sourceRecordId:'Case-1',identityScope:'incident',revision:null,action:'bind',incidentId:'a',supersedes:null,reviewer:'editor',reviewedAt:now,rationale:'Verified reference',evidenceIds:['e1']};
const replay = (decisions: unknown[]) => replayLedger({version:1,decisions},['a','b'],['e1'],now);
describe('persistent identity ledger',()=>{
  it('reuses incident-scoped bindings across revisions',()=>{
    const active = replay([base]);
    const result = resolveLedgerObservations(active,[{observationId:'o1',sourceId:'regulator',sourceRecordId:'Case-1',identityScope:'incident',revision:'a'.repeat(64),evidenceIds:['e1']}],['a','b']);
    expect(result.assignments[0].incidentId).toBe('a');
  });
  it('revokes and supersedes without deleting history',()=>{
    expect(replay([base,{...base,decisionId:'d2',action:'revoke',supersedes:'d1'}])).toEqual([]);
    expect(replay([base,{...base,decisionId:'d2',incidentId:'b',supersedes:'d1'}])[0].incidentId).toBe('b');
    expect(()=>replay([base,{...base,decisionId:'d2',incidentId:'b'}])).toThrow('Conflicting');
  });
  it('never reuses a document decision for changed content',()=>{
    const active = replay([{...base,identityScope:'document',revision:'a'.repeat(64)}]);
    const observation = {observationId:'o1',sourceId:'regulator',sourceRecordId:'Case-1',identityScope:'document' as const,evidenceIds:['e1']};
    expect(resolveLedgerObservations(active,[{...observation,revision:'a'.repeat(64)}],['a','b']).assignments).toHaveLength(1);
    expect(resolveLedgerObservations(active,[{...observation,revision:'b'.repeat(64)}],['a','b']).review).toHaveLength(1);
  });
  it('rejects unknown evidence and future decisions',()=>{
    expect(()=>replay([{...base,evidenceIds:['missing']}])).toThrow('reference');
    expect(()=>replay([{...base,reviewedAt:'2027-01-01T00:00:00Z'}])).toThrow('time');
  });
});
