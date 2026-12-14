import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { evaluatePublication, fingerprintDataset } from '../../ingestion/publication/eligibility';
import { fingerprintCandidate, reconcileReviewedCandidate } from '../../ingestion/research/candidate-reconcile';
import { buildSnapshot } from '../../ingestion/publication/snapshot';
import { buildIncidentPages } from '../../ingestion/publication/static-pages';

import { reconcileCandidateLink } from '../../ingestion/research/candidate-link';

const bytes = Buffer.from('synthetic evidence');
const hash = createHash('sha256').update(bytes).digest('hex');
function fixture() {
  const dataset = { schemaVersion: 1 as const, sources: [], evidence: [], organisations: [], incidents: [] };
  const candidate = { schemaVersion: 1 as const, kind: 'candidate' as const, contributionId: 'candidate', baseSnapshot: fingerprintDataset(dataset), runId: 'run', researchedAt: '2024-01-02T00:00:00Z', method: 'human' as const, organisation: { name: 'Example organisation', aliases: [], country: 'AU' as const }, sources: [{ id: 'source', name: 'Synthetic', url: 'https://example.org/' }], evidence: [{ id: 'evidence', sourceId: 'source', sourceRecordId: 'doc', url: 'https://example.org/doc', published: null, observedAt: '2024-01-01T00:00:00Z' }], observations: [{ id: 'date', field: 'disclosure' as const, value: { earliest: null, latest: '2024-01-01' }, status: 'reported' as const, evidenceIds: ['evidence'] }, { id: 'type', field: 'classification' as const, value: 'data_breach' as const, status: 'reported' as const, evidenceIds: ['evidence'] }], unresolvedQuestions: [], concerns: [] };
  const decision = { contributionId: 'candidate', contributionHash: fingerprintCandidate(candidate), datasetFingerprint: candidate.baseSnapshot, incidentId: 'incident', organisationId: 'org', role: 'victim' as const, partyEvidenceIds: ['evidence'], approvedObservationIds: ['date', 'type'], reviewer: 'reviewer', reviewedAt: '2024-01-03T00:00:00Z', rationale: 'Synthetic identity review', evidenceHashes: { evidence: hash } };
  return { dataset, candidate, decision };
}
describe('reviewed new-incident candidate', () => {
  it('creates an evidence-linked draft without authorising publication or inferring geography', () => {
    const f = fixture();
    const result = reconcileReviewedCandidate(f.dataset, f.candidate, f.decision, { evidence: bytes }, '2024-01-04T00:00:00Z');
    expect(f.dataset.incidents).toHaveLength(0);
    expect(result.dataset.incidents[0]).toMatchObject({ id: 'incident', status: 'credible_secondary', disclosure: { earliest: null, latest: '2024-01-01' }, dateEvidence: { disclosure: ['evidence'] }, classifications: [{ category: 'data_breach', evidenceIds: ['evidence'] }], geographies: [] });
    expect(result.dataset.evidence[0].contentHash).toBe(hash);
    expect(result.audit).toMatchObject({ researchMethod: 'human', runId: 'run', researchedAt: '2024-01-02T00:00:00Z', proposedCountry: 'AU' });
    expect(result.publication).toBe('not_authorised');
    expect(evaluatePublication({ dataset: result.dataset, reviews: [] }).review[0].reasons).toContain('incident_not_confirmed');
    const confirmed = structuredClone(result.dataset);
    confirmed.incidents[0].status = 'confirmed'; // Separate synthetic editorial decision.
    const review = { incidentId: 'incident', decision: 'approve' as const, reviewer: 'editor', reviewedAt: '2024-01-03T12:00:00Z', notes: 'Synthetic publication review', evidenceIds: ['evidence'], primaryEvidenceIds: ['evidence'], rightsReviewed: true, identityReviewed: true, datasetFingerprint: fingerprintDataset(confirmed) };
    const snapshot = buildSnapshot({ dataset: confirmed, reviews: [review], evidenceBytes: { evidence: bytes }, generatedAt: '2024-01-04T00:00:00Z', coverage: { description: 'Synthetic fixture', countries: ['AU'] }, previousIncidentIds: [], removals: [] });
    expect(Object.values(buildIncidentPages(snapshot.manifest, snapshot.assets))[0]).toContain('Data breach');
  });
  it('rejects stale or altered decisions, evidence and duplicate identity leads', () => {
    const f = fixture();
    expect(() => reconcileReviewedCandidate(f.dataset, f.candidate, f.decision, { evidence: Buffer.from('changed') }, '2024-01-04T00:00:00Z')).toThrow('Evidence revision mismatch');
    expect(() => reconcileReviewedCandidate(f.dataset, f.candidate, { ...f.decision, contributionHash: '0'.repeat(64) }, { evidence: bytes }, '2024-01-04T00:00:00Z')).toThrow('does not match');
    expect(() => reconcileReviewedCandidate(f.dataset, f.candidate, f.decision, { evidence: bytes }, '2024-01-02T00:00:00Z')).toThrow('review time');
    expect(() => reconcileReviewedCandidate(f.dataset, f.candidate, f.decision, { evidence: bytes }, '2024-01-04T00:00:00Z', ['candidate'])).toThrow('Duplicate contribution');
    const result = reconcileReviewedCandidate(f.dataset, f.candidate, f.decision, { evidence: bytes }, '2024-01-04T00:00:00Z');
    expect(() => reconcileReviewedCandidate(result.dataset, f.candidate, f.decision, { evidence: bytes }, '2024-01-04T00:00:00Z')).toThrow('stale');
    const updated = { ...f.candidate, baseSnapshot: fingerprintDataset(result.dataset) };
    expect(() => reconcileReviewedCandidate(result.dataset, updated, f.decision, { evidence: bytes }, '2024-01-04T00:00:00Z')).toThrow('existing identity');
  });
});

describe('reviewed candidate link to existing incident', () => {
  function linkFixture() {
    const f = fixture();
    const initial = reconcileReviewedCandidate(f.dataset, f.candidate, f.decision, { evidence: bytes }, '2024-01-04T00:00:00Z').dataset;
    const candidate = { ...f.candidate, contributionId: 'second-report', baseSnapshot: fingerprintDataset(initial), evidence: [{ ...f.candidate.evidence[0], id: 'second-evidence', sourceRecordId: 'second-doc', url: 'https://example.org/second' }], observations: [{ id: 'new-claim', field: 'claim' as const, value: { subject: 'response', statement: 'Synthetic additional response' }, status: 'reported' as const, evidenceIds: ['second-evidence'] }] };
    const decision = { action: 'link_existing' as const, incidentId: 'incident', contributionId: candidate.contributionId, contributionHash: fingerprintCandidate(candidate), datasetFingerprint: candidate.baseSnapshot, reviewer: 'reviewer', reviewedAt: '2024-01-03T00:00:00Z', rationale: 'Reviewed same event', approvedObservationIds: ['new-claim'], evidenceHashes: { 'second-evidence': hash } };
    return { initial, candidate, decision };
  }
  it('adds a second report without creating a second event or organisation', () => {
    const f = linkFixture();
    const result = reconcileCandidateLink(f.initial, f.candidate, f.decision, { 'second-evidence': bytes }, '2024-01-04T00:00:00Z');
    expect(result.dataset.incidents).toHaveLength(1);
    expect(result.dataset.organisations).toHaveLength(1);
    expect(result.dataset.incidents[0].evidenceIds).toContain('second-evidence');
    expect(result.dataset.incidents[0].claims[0].id).toBe('new-claim');
    expect(result.audit.originalCandidateHash).toBe(f.decision.contributionHash);
    expect(result.publication).toBe('not_authorised');
    expect(f.initial.evidence).toHaveLength(1);
  });
  it('rejects unknown target, changed evidence and replay against changed snapshot', () => {
    const f = linkFixture();
    const evidence = { 'second-evidence': bytes };
    expect(() => reconcileCandidateLink(f.initial, f.candidate, { ...f.decision, incidentId: 'missing' }, evidence, '2024-01-04T00:00:00Z')).toThrow('Unknown target');
    expect(() => reconcileCandidateLink(f.initial, f.candidate, f.decision, { 'second-evidence': Buffer.from('changed') }, '2024-01-04T00:00:00Z')).toThrow('Evidence revision mismatch');
    const result = reconcileCandidateLink(f.initial, f.candidate, f.decision, evidence, '2024-01-04T00:00:00Z');
    expect(() => reconcileCandidateLink(result.dataset, f.candidate, f.decision, evidence, '2024-01-04T00:00:00Z')).toThrow('does not match');
  });
});
