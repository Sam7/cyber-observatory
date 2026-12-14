import { describe, expect, it } from 'vitest';
import { buildIdentityIndex } from '../../ingestion/reconciliation/candidates.ts';
import { buildSourceReview } from '../../ingestion/reconciliation/source-review.ts';
import { CanonicalDatasetSchema } from '../../src/domain/schema.ts';
const evidence = { id: 'e1', sourceId: 's1', sourceRecordId: 'report', url: 'https://example.org/report', published: null, observedAt: '2026-12-01T00:00:00Z' };
const dataset = CanonicalDatasetSchema.parse({ schemaVersion: 1, sources: [{ id: 's1', name: 'Example', url: 'https://example.org' }], evidence: [evidence], organisations: [{ id: 'org', name: 'Example Retail', aliases: ['Example Shops'] }], incidents: ['a','b'].map(id => ({ id, status: 'confirmed', disclosure: null, occurrence: null, detection: null, parties: [{ organisationId: 'org', role: 'victim', evidenceIds: ['e1'] }], claims: [], geographies: [], impacts: [], evidenceIds: ['e1'] })) });
describe('shared identity candidate retrieval', () => {
  it('keeps two events at the same organisation ambiguous', () => {
    expect(buildIdentityIndex(dataset)({ names: ['example shops'], evidence: [] }).matchReasons.map(x => x.incidentId)).toEqual(['a','b']);
  });
  it('does not equate a shared document with an incident', () => {
    expect(buildIdentityIndex(dataset)({ names: [], evidence: [evidence] }).matchReasons).toEqual(['a','b'].map(incidentId => ({ incidentId, reasons: ['evidence_url','source_record'] })));
  });
  it('matches whole title phrases, not substrings', () => {
    const match = buildIdentityIndex(dataset);
    expect(match({ names: [], title: 'Example Shops breach', evidence: [] }).matchReasons).toHaveLength(2);
    expect(match({ names: [], title: 'Example Shopshire breach', evidence: [] }).matchReasons).toHaveLength(0);
  });
  it('retains unresolved official notices without creating incidents', () => {
    const feed = { version: 1, sources: [{ id: 'nsw-ipc-notices', records: [{ id: 'notice', day: '2026-12-01', label: 'Example Retail', url: 'https://example.org/register' }] }] };
    const result = buildSourceReview(feed, dataset);
    expect(result.leads[0].status).toBe('review_required');
    expect(result.leads[0].matchReasons).toHaveLength(2);
    expect(buildSourceReview(feed, dataset)).toEqual(result);
    expect(dataset.incidents).toHaveLength(2);
  });
});
