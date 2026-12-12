import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { fingerprintDataset } from '../../ingestion/publication/eligibility';
import { buildSnapshot } from '../../ingestion/publication/snapshot';
import { buildIncidentPages } from '../../ingestion/publication/static-pages';
import { fingerprintContribution, reconcileReviewedResearch } from '../../ingestion/research/reconcile';

const bytes = new TextEncoder().encode('synthetic source bytes');
const hash = createHash('sha256').update(bytes).digest('hex');
function fixture() {
  const dataset = { schemaVersion: 1 as const, sources: [{ id: 'source', name: 'Synthetic', url: 'https://example.org/' }], evidence: [{ id: 'evidence', sourceId: 'source', sourceRecordId: 'doc', url: 'https://example.org/doc', published: null, observedAt: '2024-01-02T00:00:00Z', contentHash: hash }], organisations: [{ id: 'org', name: 'Example organisation', aliases: [] }], incidents: [{ id: 'incident', status: 'confirmed' as const, disclosure: { earliest: '2024-01-01', latest: '2024-01-01' }, occurrence: null, detection: null, dateEvidence: { disclosure: ['evidence'] }, parties: [{ organisationId: 'org', role: 'victim' as const, evidenceIds: ['evidence'] }], claims: [], geographies: [], impacts: [], evidenceIds: ['evidence'] }] };
  const proposal = { schemaVersion: 1 as const, contributionId: 'proposal', taskId: 'research-incident', incidentId: 'incident', baseSnapshot: fingerprintDataset(dataset), runId: 'run', researchedAt: '2024-01-03T00:00:00Z', method: 'human' as const, outcome: 'partial' as const, sources: [], evidence: [], observations: [{ id: 'impact-observation', field: 'impact' as const, value: { metric: 'Affected accounts', minimum: 10, maximum: 20, unit: 'accounts', qualifier: 'estimated' as const }, status: 'reported' as const, evidenceIds: ['evidence'] }], questionsResolved: [], questionsUnresolved: [], sourceCategoriesChecked: ['official'], concerns: [] };
  const decision = { contributionId: 'proposal', contributionHash: fingerprintContribution(proposal), datasetFingerprint: fingerprintDataset(dataset), reviewer: 'reviewer', reviewedAt: '2024-01-04T00:00:00Z', rationale: 'Synthetic review', approvedObservationIds: ['impact-observation'], evidenceHashes: { evidence: hash } };
  return { dataset, proposal, decision, evidenceBytes: { evidence: bytes } };
}
describe('reviewed research candidate', () => {
  it('flows from a reviewed proposal into a newly approved snapshot and source-linked static page', () => {
    const f = fixture();
    const result = reconcileReviewedResearch(f.dataset, f.proposal, f.decision, f.evidenceBytes, '2024-01-05T00:00:00Z');
    expect(f.dataset.incidents[0].impacts).toHaveLength(0);
    expect(result.dataset.incidents[0].impacts[0]).toMatchObject({ minimum: 10, maximum: 20, unit: 'accounts' });
    expect(result.publication).toBe('not_authorised');
    const review = { incidentId: 'incident', decision: 'approve' as const, reviewer: 'reviewer', reviewedAt: '2024-01-04T12:00:00Z', notes: 'Synthetic publication review', evidenceIds: ['evidence'], primaryEvidenceIds: ['evidence'], rightsReviewed: true, identityReviewed: true, datasetFingerprint: fingerprintDataset(result.dataset) };
    const snapshot = buildSnapshot({ dataset: result.dataset, reviews: [review], evidenceBytes: f.evidenceBytes, generatedAt: '2024-01-05T00:00:00Z', coverage: { description: 'Synthetic fixture only', countries: ['AU'] }, previousIncidentIds: [], removals: [] });
    const pages = Object.values(buildIncidentPages(snapshot.manifest, snapshot.assets));
    expect(pages[0]).toContain('10–20 accounts · estimated');
    expect(pages[0]).toContain('https://example.org/doc');
  });
  it('rejects stale decisions, duplicate imports, changed evidence and conflicting existing observations', () => {
    const f = fixture();
    expect(() => reconcileReviewedResearch(f.dataset, f.proposal, f.decision, { evidence: new Uint8Array([1]) }, '2024-01-05T00:00:00Z')).toThrow('Evidence revision mismatch');
    expect(() => reconcileReviewedResearch(f.dataset, f.proposal, f.decision, f.evidenceBytes, '2024-01-05T00:00:00Z', ['proposal'])).toThrow('Duplicate contribution');
    expect(() => reconcileReviewedResearch(f.dataset, { ...f.proposal, baseSnapshot: '0'.repeat(64) }, f.decision, f.evidenceBytes, '2024-01-05T00:00:00Z')).toThrow('stale');
    const updated = reconcileReviewedResearch(f.dataset, f.proposal, f.decision, f.evidenceBytes, '2024-01-05T00:00:00Z').dataset;
    const proposal = { ...f.proposal, contributionId: 'other', baseSnapshot: fingerprintDataset(updated) };
    const decision = { ...f.decision, contributionId: 'other', contributionHash: fingerprintContribution(proposal), datasetFingerprint: fingerprintDataset(updated) };
    expect(() => reconcileReviewedResearch(updated, proposal, decision, f.evidenceBytes, '2024-01-05T00:00:00Z')).toThrow('Existing impact');
  });
  it('binds a new source revision and requires explicit review of its assertion', () => {
    const f = fixture();
    const extraBytes = new TextEncoder().encode('second synthetic source');
    const extraHash = createHash('sha256').update(extraBytes).digest('hex');
    const proposal = { ...f.proposal, sources: [{ id: 'source-two', name: 'Second synthetic source', url: 'https://example.org/' }], evidence: [{ id: 'evidence-two', sourceId: 'source-two', sourceRecordId: 'doc-two', url: 'https://example.org/two', title: 'Notice <review>', locator: 'Page 2', published: null, observedAt: '2024-01-02T00:00:00Z' }], observations: [{ id: 'claim-two', field: 'claim' as const, value: { subject: 'incident', statement: 'Synthetic reviewed observation.' }, status: 'reported' as const, evidenceIds: ['evidence-two'] }] };
    const decision = { ...f.decision, contributionHash: fingerprintContribution(proposal), approvedObservationIds: ['claim-two'], evidenceHashes: { 'evidence-two': extraHash } };
    const result = reconcileReviewedResearch(f.dataset, proposal, decision, { 'evidence-two': extraBytes }, '2024-01-05T00:00:00Z');
    expect(result.dataset.evidence.find(item => item.id === 'evidence-two')).toMatchObject({ contentHash: extraHash, title: 'Notice <review>', locator: 'Page 2' });
    expect(() => fingerprintContribution({ ...proposal, evidence: [{ ...proposal.evidence[0], locator: '   ' }] })).toThrow();
    const review = { incidentId: 'incident', decision: 'approve' as const, reviewer: 'reviewer', reviewedAt: '2024-01-04T12:00:00Z', notes: 'Synthetic review', evidenceIds: ['evidence', 'evidence-two'], primaryEvidenceIds: ['evidence'], rightsReviewed: true, identityReviewed: true, datasetFingerprint: fingerprintDataset(result.dataset) };
    const snapshot = buildSnapshot({ dataset: result.dataset, reviews: [review], evidenceBytes: { evidence: bytes, 'evidence-two': extraBytes }, generatedAt: '2024-01-05T00:00:00Z', coverage: { description: 'Synthetic fixture', countries: ['AU'] }, previousIncidentIds: [], removals: [] });
    const html = Object.values(buildIncidentPages(snapshot.manifest, snapshot.assets))[0];
    expect(html).toContain('Notice &lt;review&gt;');
    expect(html).toContain('Page 2');
    expect(result.dataset.incidents[0].claims[0]).toMatchObject({ statement: 'Synthetic reviewed observation.', status: 'confirmed', evidenceIds: ['evidence-two'] });
    const disputed = { ...proposal, observations: [{ ...proposal.observations[0], status: 'disputed' as const }] };
    expect(() => reconcileReviewedResearch(f.dataset, disputed, { ...decision, contributionHash: fingerprintContribution(disputed) }, { 'evidence-two': extraBytes }, '2024-01-05T00:00:00Z')).toThrow('separate reconciliation workflow');
  });
  it('carries a reviewed incident type through publication with its source, and rejects unsupported or duplicate types', () => {
    const f = fixture();
    const proposal = { ...f.proposal, observations: [{ id: 'type-observation', field: 'classification' as const, value: 'service_disruption' as const, status: 'reported' as const, evidenceIds: ['evidence'] }] };
    const decision = { ...f.decision, contributionHash: fingerprintContribution(proposal), approvedObservationIds: ['type-observation'] };
    const result = reconcileReviewedResearch(f.dataset, proposal, decision, f.evidenceBytes, '2024-01-05T00:00:00Z');
    expect(result.dataset.incidents[0].classifications).toEqual([{ category: 'service_disruption', evidenceIds: ['evidence'] }]);
    const review = { incidentId: 'incident', decision: 'approve' as const, reviewer: 'reviewer', reviewedAt: '2024-01-04T12:00:00Z', notes: 'Synthetic publication review', evidenceIds: ['evidence'], primaryEvidenceIds: ['evidence'], rightsReviewed: true, identityReviewed: true, datasetFingerprint: fingerprintDataset(result.dataset) };
    const snapshot = buildSnapshot({ dataset: result.dataset, reviews: [review], evidenceBytes: f.evidenceBytes, generatedAt: '2024-01-05T00:00:00Z', coverage: { description: 'Synthetic fixture only', countries: ['AU'] }, previousIncidentIds: [], removals: [] });
    expect(Object.values(buildIncidentPages(snapshot.manifest, snapshot.assets))[0]).toContain('Service disruption');
    const duplicate = { ...proposal, baseSnapshot: fingerprintDataset(result.dataset) };
    expect(() => reconcileReviewedResearch(result.dataset, duplicate, { ...decision, contributionHash: fingerprintContribution(duplicate), datasetFingerprint: duplicate.baseSnapshot }, f.evidenceBytes, '2024-01-05T00:00:00Z')).toThrow('Existing classification');
    expect(() => fingerprintContribution({ ...proposal, observations: [{ ...proposal.observations[0], value: 'invented-type' }] })).toThrow();
    expect(() => fingerprintDataset({ ...result.dataset, incidents: [{ ...result.dataset.incidents[0], classifications: [{ category: 'service_disruption', evidenceIds: ['missing'] }] }] })).toThrow();
  });
});
