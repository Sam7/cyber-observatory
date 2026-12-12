import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { buildSnapshot } from '../../ingestion/publication/snapshot';
import { fingerprintDataset } from '../../ingestion/publication/eligibility';
const bytes = new TextEncoder().encode('source evidence');
const hash = createHash('sha256').update(bytes).digest('hex');
const example = () => {
  const dataset = { schemaVersion: 1 as const, sources: [{ id: 'source', name: 'Official', url: 'https://example.org/' }], evidence: [{ id: 'evidence', sourceId: 'source', sourceRecordId: 'doc', url: 'https://example.org/doc', published: null, observedAt: '2024-01-02T00:00:00Z', contentHash: hash }], organisations: [{ id: 'org', name: 'Example', aliases: [] }], incidents: [{ id: 'incident', status: 'confirmed' as const, disclosure: { earliest: '2024-01-01', latest: '2024-01-01' }, occurrence: null, detection: null, dateEvidence: { disclosure: ['evidence'] }, parties: [{ organisationId: 'org', role: 'victim' as const, evidenceIds: ['evidence'] }], claims: [], geographies: [], impacts: [], evidenceIds: ['evidence'] }] };
  return { dataset, reviews: [{ incidentId: 'incident', decision: 'approve' as const, reviewer: 'reviewer', reviewedAt: '2024-01-03T00:00:00Z', notes: 'Reviewed', evidenceIds: ['evidence'], primaryEvidenceIds: ['evidence'], rightsReviewed: true, identityReviewed: true, datasetFingerprint: fingerprintDataset(dataset) }], evidenceBytes: { evidence: bytes } as Record<string, Uint8Array>, generatedAt: '2024-01-04T00:00:00Z', coverage: { description: 'Incomplete reviewed pilot', countries: ['AU'] }, previousIncidentIds: [] as string[], removals: [] as { incidentId: string; reason: string; reviewer: string; reviewedAt: string; evidenceIds: string[] }[] };
};
describe('static snapshot generation', () => {
  it('publishes a sector only when its source is linked to the affected party', () => {
    const input = example();
    Object.assign(input.dataset.incidents[0].parties[0], { sector: { category: 'Healthcare', evidenceIds: ['evidence'] } });
    input.reviews[0].datasetFingerprint = fingerprintDataset(input.dataset);
    const result = buildSnapshot(input);
    expect(result.assets[result.manifest.assets.index]).toContain('"sector":"Healthcare"');
    Object.assign(input.dataset.incidents[0].parties[0], { sector: { category: 'Healthcare', evidenceIds: ['unrelated'] } });
    expect(() => buildSnapshot(input)).toThrow('Sector evidence must be unique and included in party evidence');
  });
  it('creates reproducible content-addressed assets and a manifest', () => {
    const input = example(); const first = buildSnapshot(input); const second = buildSnapshot(input);
    expect(first).toEqual(second);
    expect(first.manifest.assets.index).toMatch(/^index-[a-f0-9]{64}\.json$/);
    expect(first.assets[first.manifest.assets.index]).toContain('"incident"');
    expect(first.manifest.coverage.description).toBe('Incomplete reviewed pilot');
  });
  it('does not create a snapshot for missing, altered or unapproved evidence', () => {
    const input = example(); input.evidenceBytes = {}; expect(() => buildSnapshot(input)).toThrow('Missing evidence');
    input.evidenceBytes = { evidence: new TextEncoder().encode('changed') }; expect(() => buildSnapshot(input)).toThrow('hash mismatch');
    input.evidenceBytes = { evidence: bytes }; input.reviews = []; expect(() => buildSnapshot(input)).toThrow('ineligible');
  });
  it('rejects review or observation after the snapshot cutoff', () => {
    const input = example(); input.generatedAt = '2024-01-01T00:00:00Z';
    expect(() => buildSnapshot(input)).toThrow('after snapshot cutoff');
  });
  it('requires explicit evidence for destructive removal', () => {
    const input = example(); input.previousIncidentIds = ['incident', 'old'];
    expect(() => buildSnapshot(input)).toThrow('removal');
    input.removals = [{ incidentId: 'old', reason: 'Verified correction', reviewer: 'reviewer', reviewedAt: '2024-01-03T00:00:00Z', evidenceIds: ['evidence'] }];
    expect(() => buildSnapshot(input)).toThrow('correction workflow');
  });
  it('includes coverage in semantic version but excludes generation time', () => {
    const input = example(); const original = buildSnapshot(input).manifest.datasetVersion;
    input.generatedAt = '2024-01-05T00:00:00Z'; expect(buildSnapshot(input).manifest.datasetVersion).toBe(original);
    input.coverage.description = 'Different coverage'; expect(buildSnapshot(input).manifest.datasetVersion).not.toBe(original);
  });
  it('rejects incident dates beyond the snapshot cutoff', () => {
    const input = example();
    input.dataset.incidents[0].disclosure.earliest = '2025-01-01';
    input.dataset.incidents[0].disclosure.latest = '2025-01-01';
    input.reviews[0].datasetFingerprint = fingerprintDataset(input.dataset);
    expect(() => buildSnapshot(input)).toThrow('Date after snapshot cutoff');
  });
});
