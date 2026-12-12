import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { reconcileLocalReview } from '../../ingestion/reconciliation/local-review';
const cutoff = '2026-12-12T00:00:00Z';
const load = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
it('requires explicit, current decisions and retains canonical evidence identity', () => {
  const bundle = load('data/review/anz-candidates.json'); const dataset = load('data/review/canonical-draft.json');
  const empty = { version: 1, decisions: [] as object[] };
  const pending = reconcileLocalReview(bundle, dataset, empty, cutoff);
  expect(pending.assignments).toHaveLength(0); expect(pending.review).toHaveLength(9);
  const item = pending.review.find(entry => entry.candidateId === 'candidate-optus-2022')!;
  const decision = { decisionId: 'synthetic-decision', observationId: item.observationId, incidentId: 'incident-optus-2022', reviewer: 'synthetic-reviewer', reviewedAt: '2026-12-11T15:00:00Z', rationale: 'Synthetic test only', observationHash: item.observationHash, datasetFingerprint: pending.datasetFingerprint };
  const resolved = reconcileLocalReview(bundle, dataset, { version: 1, decisions: [decision] }, cutoff);
  expect(resolved.assignments).toHaveLength(1);
  expect(resolved.assignments[0]).toMatchObject({ incidentId: 'incident-optus-2022', basis: 'reviewed_decision', observation: { identityScope: 'document', evidenceIds: ['oaic-optus-2025'] } });
  expect(resolved.publication).toBe('not_authorised');
  bundle.sources[0].rights.notes += ' changed';
  const changed = reconcileLocalReview(bundle, dataset, { version: 1, decisions: [decision] }, cutoff);
  expect(changed.assignments).toHaveLength(0);
  expect(changed.review.find(entry => entry.observationId === item.observationId)?.reason).toBe('decision_stale');
  const withoutEvidence = structuredClone(dataset); withoutEvidence.evidence = withoutEvidence.evidence.filter((e: { id: string }) => e.id !== 'oaic-optus-2025');
  // Canonical integrity is checked before reconciliation, even when no decision exists.
  expect(() => reconcileLocalReview(bundle, withoutEvidence, empty, cutoff)).toThrow();
  expect(() => reconcileLocalReview(bundle, dataset, { version: 1, decisions: [decision, decision] }, cutoff)).toThrow('Duplicate reconciliation decision');
});


it('holds decisions before the matched evidence revision or after the review cutoff', () => {
  const bundle = load('data/review/anz-candidates.json'); const dataset = load('data/review/canonical-draft.json');
  const evidence = dataset.evidence.find((item: { id: string }) => item.id === 'oaic-optus-2025');
  evidence.observedAt = '2026-12-11T16:00:00Z';
  const pending = reconcileLocalReview(bundle, dataset, { version: 1, decisions: [] }, cutoff);
  const item = pending.review.find(entry => entry.candidateId === 'candidate-optus-2022')!;
  const decision = { decisionId: 'synthetic-decision', observationId: item.observationId, incidentId: 'incident-optus-2022', reviewer: 'synthetic-reviewer', reviewedAt: '2026-12-11T15:00:00Z', rationale: 'Synthetic test only', observationHash: item.observationHash, datasetFingerprint: pending.datasetFingerprint };
  const reason = (reviewedAt: string, asOf = cutoff) => reconcileLocalReview(bundle, dataset, { version: 1, decisions: [{ ...decision, reviewedAt }] }, asOf).review.find(entry => entry.observationId === item.observationId)?.reason;
  expect(reason('2026-12-11T15:00:00Z')).toBe('review_predates_evidence');
  expect(reason('2026-12-12T00:00:01Z')).toBe('review_after_cutoff');
  expect(reason('2026-12-11T04:00:00Z')).toBe('review_predates_observation');
  expect(reason('2026-12-11T16:00:00Z')).toBeUndefined();
  expect(reason('2026-12-11T17:00:00+01:00')).toBeUndefined();
  expect(() => reason('2026-12-11T16:00:00Z', 'not-a-time')).toThrow();
});
