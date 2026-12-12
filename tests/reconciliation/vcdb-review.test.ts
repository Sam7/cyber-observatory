import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { reviewVcdbIdentities } from '../../ingestion/reconciliation/vcdb-review';
const load = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
const cutoff = '2026-12-12T00:00:00Z';
const fixtures = () => ({ index: load('data/review/vcdb-anz-index.json'), dataset: load('data/review/canonical-draft.json'), leads: load('data/review/vcdb-identity-leads.json') });

describe('VCDB identity review', () => {
  it('holds unreviewed leads and binds explicit decisions to evidence and source revisions', () => {
    const { index, dataset, leads } = fixtures(); const empty = { version: 1, decisions: [] };
    const initial = reviewVcdbIdentities(index, dataset, leads, empty, cutoff);
    expect(initial.entries).toHaveLength(leads.leads.length);
    expect(initial.entries.every(item => item.reason === 'decision_required')).toBe(true);
    const lead = initial.entries.find(item => item.incidentId === 'incident-medibank-2022')!;
    const decision = { leadId: lead.leadId, relationship: 'same_incident', reviewer: 'synthetic-reviewer', sourceRecordReviewed: true, reviewedAt: '2026-12-11T23:00:00Z', rationale: 'Synthetic test decision', evidenceIds: ['apra-medibank-2022'], leadHash: lead.leadHash, datasetFingerprint: initial.datasetFingerprint, indexFingerprint: initial.indexFingerprint };
    const inspect = (changes: object = {}, source = index, draft = dataset) => reviewVcdbIdentities(source, draft, leads, { version: 1, decisions: [{ ...decision, ...changes }] }, cutoff).entries.find(item => item.leadId === lead.leadId)!;
    expect(inspect().reason).toBeNull();
    expect(inspect({ reviewedAt: '2026-12-12T00:00:01Z' }).reason).toBe('review_after_cutoff');
    expect(inspect({ reviewedAt: '2026-12-11T00:00:00Z' }).reason).toBe('review_predates_evidence');
    expect(inspect({ evidenceIds: ['nz-opc-rbnz-2021'] }).reason).toBe('evidence_not_linked_to_incident');
    expect(inspect({ evidenceIds: ['oaic-medibank-2024'] }).reason).toBe('evidence_hash_missing');
    const changed = structuredClone(index); changed.candidates[0].sourceStatus = null;
    if (changed.candidates[0].sourceStatus === index.candidates[0].sourceStatus) changed.candidates[0].sourceStatus = 'Reviewed';
    expect(inspect({}, changed).reason).toBe('decision_stale');
    expect(initial.publication).toBe('not_authorised');
  });
  it('holds conflicting same-incident decisions and rejects invalid decision references', () => {
    const { index, dataset, leads } = fixtures();
    const original = leads.leads.find((item: { incidentId: string }) => item.incidentId === 'incident-medibank-2022');
    leads.leads.push({ ...original, leadId: 'synthetic-conflict', incidentId: 'incident-latitude-2023' });
    const initial = reviewVcdbIdentities(index, dataset, leads, { version: 1, decisions: [] }, cutoff);
    const ids = ['lead-vcdb-medibank-2022', 'synthetic-conflict'];
    const decisions = ids.map((leadId, n) => ({ leadId, relationship: 'same_incident', reviewer: 'synthetic-reviewer', sourceRecordReviewed: true, reviewedAt: '2026-12-11T23:00:00Z', rationale: 'Synthetic test only', evidenceIds: [n ? 'nz-opc-latitude-2023' : 'apra-medibank-2022'], leadHash: initial.entries.find(item => item.leadId === leadId)!.leadHash, datasetFingerprint: initial.datasetFingerprint, indexFingerprint: initial.indexFingerprint }));
    const result = reviewVcdbIdentities(index, dataset, leads, { version: 1, decisions }, cutoff);
    expect(result.entries.filter(item => ids.includes(item.leadId)).map(item => item.reason)).toEqual(['conflicting_identity_decisions', 'conflicting_identity_decisions']);
    expect(() => reviewVcdbIdentities(index, dataset, leads, { version: 1, decisions: [decisions[0], decisions[0]] }, cutoff)).toThrow('Duplicate');
    expect(() => reviewVcdbIdentities(index, dataset, leads, { version: 1, decisions: [{ ...decisions[0], leadId: 'missing' }] }, cutoff)).toThrow('unknown lead');
  });
});
