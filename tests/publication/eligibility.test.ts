import { describe, expect, it } from 'vitest';
import { evaluatePublication, fingerprintDataset } from '../../ingestion/publication/eligibility';
const sample = () => { const input = ({
  dataset: {
    schemaVersion: 1 as const,
    sources: [{ id: 'source', name: 'Official source', url: 'https://example.org/' }],
    evidence: [{ id: 'evidence', sourceId: 'source', sourceRecordId: 'document-1', url: 'https://example.org/document', published: null, observedAt: '2024-01-02T00:00:00Z', contentHash: 'a'.repeat(64) }],
    organisations: [{ id: 'org', name: 'Example', aliases: [] }],
    incidents: [{ id: 'incident', status: 'confirmed' as const, disclosure: { earliest: '2024-01-01', latest: '2024-01-01' }, occurrence: null, detection: null, dateEvidence: { disclosure: ['evidence'] }, parties: [{ organisationId: 'org', role: 'victim' as const, evidenceIds: ['evidence'] }], claims: [], geographies: [], impacts: [], evidenceIds: ['evidence'] }],
  },
  reviews: [{ incidentId: 'incident', decision: 'approve' as const, reviewer: 'reviewer-1', reviewedAt: '2024-01-03T00:00:00Z', evidenceIds: ['evidence'], primaryEvidenceIds: ['evidence'], rightsReviewed: true, identityReviewed: true, notes: 'Primary notice and identity reviewed.', datasetFingerprint: '' }],
}); input.reviews[0].datasetFingerprint = fingerprintDataset(input.dataset); return input; };
describe('publication eligibility', () => {
  it('requires explicit reviewed evidence, rights and identity for each incident', () => {
    expect(evaluatePublication(sample()).eligible).toEqual(['incident']);
    const input = sample(); input.reviews = [];
    expect(evaluatePublication(input).review[0].reasons).toContain('missing_review');
  });
  it('does not treat unverified or disputed records as confirmed', () => {
    const input = sample(); Object.assign(input.dataset.incidents[0], { status: 'disputed' }); input.reviews[0].datasetFingerprint = fingerprintDataset(input.dataset);
    expect(evaluatePublication(input).review[0].reasons).toContain('incident_not_confirmed');
  });
  it('quarantines unresolved disputed or retracted assertions', () => {
    const input = sample(); Object.assign(input.dataset.incidents[0], { claims: [{ id: 'claim', subject: 'incident', statement: 'Disputed claim', status: 'disputed', evidenceIds: ['evidence'], supersedesClaimId: null }] }); input.reviews[0].datasetFingerprint = fingerprintDataset(input.dataset);
    expect(evaluatePublication(input).review[0].reasons).toContain('disputed_or_retracted_claim');
  });
  it('holds unverified assertions even when the incident itself is confirmed', () => {
    const input = sample();
    Object.assign(input.dataset.incidents[0], { claims: [{ id: 'claim', subject: 'actor', statement: 'Unverified actor claim', status: 'unverified', evidenceIds: ['evidence'], supersedesClaimId: null }] });
    input.reviews[0].datasetFingerprint = fingerprintDataset(input.dataset);
    expect(evaluatePublication(input).review[0].reasons).toContain('claim_requires_review');
  });
  it('detects changed or unreviewed evidence and missing primary support', () => {
    const input = sample(); input.reviews[0].evidenceIds = []; input.reviews[0].primaryEvidenceIds = [];
    const reasons = evaluatePublication(input).review[0].reasons;
    expect(reasons).toContain('evidence_not_reviewed'); expect(reasons).toContain('missing_primary_evidence');
  });
  it('rejects duplicate or orphan review controls and invalid evidence references', () => {
    const duplicate = sample(); duplicate.reviews.push(structuredClone(duplicate.reviews[0]));
    expect(() => evaluatePublication(duplicate)).toThrow('Duplicate review');
    const orphan = sample(); orphan.reviews[0].incidentId = 'missing';
    expect(() => evaluatePublication(orphan)).toThrow('unknown incident');
    const unsafe = sample(); unsafe.dataset.evidence[0].url = 'javascript:alert(1)';
    expect(() => evaluatePublication(unsafe)).toThrow();
  });
  it('holds records when rights or identity are unreviewed or review is rejected', () => {
    const input = sample(); input.reviews[0].rightsReviewed = false; input.reviews[0].identityReviewed = false;
    const reasons = evaluatePublication(input).review[0].reasons;
    expect(reasons).toContain('rights_not_reviewed'); expect(reasons).toContain('identity_not_reviewed');
    Object.assign(input.reviews[0], { decision: 'reject' });
    expect(evaluatePublication(input).review[0].reasons).toContain('not_approved');
  });
});



it('invalidates review after snapshot changes and requires source revision evidence', () => {
  const changed = sample(); changed.dataset.organisations[0].name = 'Changed';
  expect(evaluatePublication(changed).review[0].reasons).toContain('snapshot_changed');
  const noHash = sample(); Object.assign(noHash.dataset.evidence[0], { contentHash: undefined });
  noHash.reviews[0].datasetFingerprint = fingerprintDataset(noHash.dataset);
  expect(evaluatePublication(noHash).review[0].reasons).toContain('source_revision_unverified');
  const tooEarly = sample(); tooEarly.reviews[0].reviewedAt = '2023-01-01T00:00:00Z';
  expect(evaluatePublication(tooEarly).review[0].reasons).toContain('review_predates_evidence');
});

it('holds a known date until its field-specific evidence is recorded', () => {
  const input = sample();
  Object.assign(input.dataset.incidents[0], { dateEvidence: undefined });
  input.reviews[0].datasetFingerprint = fingerprintDataset(input.dataset);
  expect(evaluatePublication(input).review[0].reasons).toContain('date_evidence_missing');
});
