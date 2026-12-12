import { describe, expect, it } from 'vitest';
import { reconcileIdentities, type ReconciliationInput } from '../../ingestion/reconciliation/identity';

const base = (): ReconciliationInput => ({
  incidentIds: ['incident-a', 'incident-b'],
  observations: [
    { observationId: 'obs-1', sourceId: 'source-a', sourceRecordId: '42', identityScope: 'incident', evidenceIds: ['evidence-original'] },
    { observationId: 'obs-2', sourceId: 'source-b', sourceRecordId: '42', identityScope: 'incident', evidenceIds: ['evidence-other'] },
  ],
  bindings: [{ sourceId: 'source-a', sourceRecordId: '42', incidentId: 'incident-a' }],
  decisions: [],
});

describe('conservative incident identity reconciliation', () => {
  it('matches an existing incident-scoped source ID while leaving a different source for review', () => {
    const result = reconcileIdentities(base());
    expect(result.assignments).toEqual([{ observation: base().observations[0], incidentId: 'incident-a', basis: 'source_binding', decisionId: null }]);
    expect(result.review).toEqual([{ observation: base().observations[1], reason: 'unmapped_source' }]);
  });
  it('uses explicit reviewed decisions and preserves each evidence reference', () => {
    const input = base();
    input.decisions.push({ observationId: 'obs-2', incidentId: 'incident-a', decisionId: 'review-1' });
    const result = reconcileIdentities(input);
    expect(result.assignments[1]).toMatchObject({ incidentId: 'incident-a', basis: 'reviewed_decision', decisionId: 'review-1', observation: { evidenceIds: ['evidence-other'] } });
    expect(input.observations[0].evidenceIds).toEqual(['evidence-original']);
  });
  it('never treats an article ID as an incident identity, even with an existing binding', () => {
    const input = base();
    input.observations[0].identityScope = 'document';
    const result = reconcileIdentities(input);
    expect(result.review[0]).toMatchObject({ reason: 'document_requires_review', observation: { observationId: 'obs-1' } });
    input.decisions.push({ observationId: 'obs-1', incidentId: 'incident-b', decisionId: 'review-2' });
    expect(reconcileIdentities(input).assignments[0]).toMatchObject({ incidentId: 'incident-b', basis: 'reviewed_decision' });
  });
  it('quarantines a decision that would silently remap a stable source identity', () => {
    const input = base();
    input.decisions.push({ observationId: 'obs-1', incidentId: 'incident-b', decisionId: 'review-1' });
    const result = reconcileIdentities(input);
    expect(result.assignments).toEqual([]);
    expect(result.review[0]).toMatchObject({ reason: 'conflicting_decision' });
  });
  it('quarantines all observations when reviewed decisions for one source identity disagree', () => {
    const input = base();
    input.bindings = [];
    input.observations[1].sourceId = 'source-a';
    input.decisions = [
      { observationId: 'obs-1', incidentId: 'incident-a', decisionId: 'review-1' },
      { observationId: 'obs-2', incidentId: 'incident-b', decisionId: 'review-2' },
    ];
    const result = reconcileIdentities(input);
    expect(result.assignments).toEqual([]);
    expect(result.review.map(item => item.reason)).toEqual(['conflicting_source_decisions', 'conflicting_source_decisions']);
  });
  it('does not implicitly turn a decision into a binding for another observation', () => {
    const input = base();
    input.bindings = [];
    input.observations[1].sourceId = 'source-a';
    input.decisions = [{ observationId: 'obs-1', incidentId: 'incident-a', decisionId: 'review-1' }];
    const result = reconcileIdentities(input);
    expect(result.assignments.map(item => item.observation.observationId)).toEqual(['obs-1']);
    expect(result.review.map(item => item.observation.observationId)).toEqual(['obs-2']);
  });
  it('fails closed on duplicate IDs, missing evidence and references to unknown incidents', () => {
    const duplicate = base(); duplicate.observations[1].observationId = 'obs-1';
    expect(() => reconcileIdentities(duplicate)).toThrow('Duplicate observation ID');
    const noEvidence = base(); noEvidence.observations[0].evidenceIds = [];
    expect(() => reconcileIdentities(noEvidence)).toThrow();
    const unknown = base(); unknown.bindings[0].incidentId = 'incident-missing';
    expect(() => reconcileIdentities(unknown)).toThrow('unknown incident');
  });
  it('is deterministic across input order and does not mutate inputs', () => {
    const input = base();
    const copy = structuredClone(input);
    const result = reconcileIdentities(input);
    input.observations.reverse();
    expect(reconcileIdentities(input)).toEqual(result);
    input.observations.reverse();
    expect(input).toEqual(copy);
  });
  it('keeps opaque source IDs exact and collision free', () => {
    const input = base();
    input.observations[0].sourceRecordId = '042';
    expect(reconcileIdentities(input).assignments).toEqual([]);
    expect(reconcileIdentities(input).review).toHaveLength(2);
  });
  it('rejects inconsistent scopes for the same source identifier', () => {
    const input = base();
    input.observations[1].sourceId = 'source-a';
    input.observations[1].identityScope = 'document';
    expect(() => reconcileIdentities(input)).toThrow('Conflicting identity scopes');
  });
});
