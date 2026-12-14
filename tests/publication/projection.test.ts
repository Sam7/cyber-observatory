import { describe,it,expect } from 'vitest';
import { assembleRelease } from '../../ingestion/publication/projection.ts';
import { fingerprintIncident, type PublicationInput } from '../../ingestion/publication/eligibility.ts';
function fixture(): PublicationInput {
  const dataset: PublicationInput['dataset'] = {schemaVersion:1,sources:[{id:'s',name:'Source',url:'https://example.org/'}],evidence:[{id:'e',sourceId:'s',sourceRecordId:'1',url:'https://example.org/1',published:null,observedAt:'2024-01-01T00:00:00Z',contentHash:'a'.repeat(64)}],organisations:[{id:'o',name:'Org',aliases:[]}],incidents:[{id:'a',status:'confirmed',disclosure:null,occurrence:null,detection:null,parties:[{organisationId:'o',role:'victim',evidenceIds:['e']}],claims:[],geographies:[],impacts:[],evidenceIds:['e']}]};
  return {dataset,reviews:[{incidentId:'a',decision:'approve',reviewer:'editor',reviewedAt:'2024-01-02T00:00:00Z',notes:'Reviewed',evidenceIds:['e'],primaryEvidenceIds:['e'],rightsReviewed:true,identityReviewed:true,fingerprintScope:'incident-v1',datasetFingerprint:fingerprintIncident(dataset,'a')}]};
}
describe('incremental release assembly',()=>{
  it('retains an approved version and excludes pending new incidents',()=>{
    const baseline=fixture(), draft=structuredClone(baseline);
    draft.dataset.incidents[0].claims.push({id:'c',subject:'incident',statement:'Pending fact',status:'unverified',evidenceIds:['e'],supersedesClaimId:null});
    draft.dataset.incidents.push({...structuredClone(baseline.dataset.incidents[0]),id:'b'});
    const result=assembleRelease(baseline,draft);
    expect(result.dataset).toEqual(baseline.dataset);
    expect(result.retained).toEqual(['a']);
    expect(result.pending.map(p=>p.incidentId)).toEqual(['a','b']);
  });
  it('adds a separately approved incident',()=>{
    const baseline=fixture(),draft=structuredClone(baseline);
    draft.dataset.incidents.push({...structuredClone(draft.dataset.incidents[0]),id:'b'});
    draft.reviews.push({...draft.reviews[0],incidentId:'b',datasetFingerprint:fingerprintIncident(draft.dataset,'b')});
    expect(assembleRelease(baseline,draft).dataset.incidents.map(i=>i.id)).toEqual(['a','b']);
  });
  it('blocks withdrawal and conflicting shared dependencies',()=>{
    const baseline=fixture(),draft=structuredClone(baseline);
    draft.reviews[0].decision='reject';
    expect(()=>assembleRelease(baseline,draft)).toThrow('withdrawal');
    const changed=structuredClone(baseline);
    changed.dataset.organisations[0].name='Changed';
    changed.dataset.incidents.push({...structuredClone(changed.dataset.incidents[0]),id:'b'});
    changed.reviews.push({...changed.reviews[0],incidentId:'b',datasetFingerprint:fingerprintIncident(changed.dataset,'b')});
    expect(()=>assembleRelease(baseline,changed)).toThrow('Conflicting shared dependency');
  });
});
