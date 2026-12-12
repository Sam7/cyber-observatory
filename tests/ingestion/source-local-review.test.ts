import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { stageLocalReviewBundle } from '../../ingestion/sources/local-review';
import { reconcileIdentities } from '../../ingestion/reconciliation/identity';

const fixture = () => JSON.parse(readFileSync('data/review/anz-candidates.json', 'utf8'));
describe('local evidence review adapter', () => {
  it('stages the existing local bundle with preserved uncertainty and provenance', () => {
    const input = fixture(); const result = stageLocalReviewBundle(input);
    expect(result.candidates).toHaveLength(2); expect(result.sources).toHaveLength(3);
    expect(result.observations).toHaveLength(9);
    expect(result.observations.every(item => item.identityScope === 'document' && item.publicationStatus === 'review_required')).toBe(true);
    const date = result.observations.find(item => item.originalObservationId === 'optus-occurrence-month-oaic');
    expect(date?.observation.value).toEqual({ earliest: '2022-09-01', latest: '2022-09-30', precision: 'month' });
    expect(result.candidates.find(item => item.candidateId === 'candidate-latitude-2023')?.unknowns).toContain('First public disclosure');
    const crossSource = result.observations.filter(item => item.originalObservationId === 'latitude-incident-oaic-opc');
    expect(crossSource.map(item => item.sourceId).sort()).toEqual(['nz-opc-latitude-2023-05-10', 'oaic-latitude-2023-03-27']);
    expect(result.sources.find(item => item.id === 'nz-opc-latitude-2023-05-10')?.rights.licenceUrl).toBeNull();
    expect(result.bundle.reviewStatus).toBe('pending_independent_review');
  });
  it('hands every document-scoped observation to reconciliation for review', () => {
    const staged = stageLocalReviewBundle(fixture());
    const observations = staged.observations.map(({ observationId, sourceId, sourceRecordId, identityScope, evidenceIds }) => ({ observationId, sourceId, sourceRecordId, identityScope, evidenceIds }));
    const result = reconcileIdentities({ observations, incidentIds: [], bindings: [], decisions: [] });
    expect(result.assignments).toHaveLength(0);
    expect(result.review).toHaveLength(9);
    expect(result.review.every(item => item.reason === 'document_requires_review')).toBe(true);
  });
  it('is deterministic across runs and input ordering, and does not mutate input', () => {
    const input = fixture(); const copy = structuredClone(input);
    const result = stageLocalReviewBundle(input);
    expect(stageLocalReviewBundle(input)).toEqual(result); expect(input).toEqual(copy);
    input.sources.reverse(); input.candidates.reverse();
    for (const candidate of input.candidates) { candidate.observations.reverse(); for (const observation of candidate.observations) observation.sourceIds.reverse(); }
    expect(stageLocalReviewBundle(input)).toEqual(result);
  });
  it('rejects unknown or repeated evidence references and duplicate identities', () => {
    const missing = fixture(); missing.candidates[0].observations[0].sourceIds = ['unknown'];
    expect(() => stageLocalReviewBundle(missing)).toThrow('Unknown source');
    const duplicated = fixture(); duplicated.candidates[0].observations[0].sourceIds.push(duplicated.candidates[0].observations[0].sourceIds[0]);
    expect(() => stageLocalReviewBundle(duplicated)).toThrow('Duplicate source reference');
    const duplicateId = fixture(); duplicateId.candidates[1].observations[0].id = duplicateId.candidates[0].observations[0].id;
    expect(() => stageLocalReviewBundle(duplicateId)).toThrow('Duplicate observation ID');
  });
  it('rejects invalid URLs, invented fields, malformed and inconsistent date ranges', () => {
    const url = fixture(); url.sources[0].url = 'javascript:alert(1)'; expect(() => stageLocalReviewBundle(url)).toThrow();
    const extra = fixture(); extra.candidates[0].observations[0].attackerCountry = 'AU'; expect(() => stageLocalReviewBundle(extra)).toThrow();
    const invalid = fixture(); invalid.candidates[0].observations[1].value.earliest = '2022-02-30'; expect(() => stageLocalReviewBundle(invalid)).toThrow();
    const reverse = fixture(); reverse.candidates[0].observations[1].value.earliest = '2022-09-30'; reverse.candidates[0].observations[1].value.latest = '2022-09-01'; expect(() => stageLocalReviewBundle(reverse)).toThrow();
  });
  it('does not accept a changed review status as publication approval', () => {
    const input = fixture(); input.candidates[0].reviewStatus = 'approved';
    expect(() => stageLocalReviewBundle(input)).toThrow();
  });
});
