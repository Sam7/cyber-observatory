import { createHash } from 'node:crypto';
import { z } from 'zod';
import { CanonicalDatasetSchema } from '../../src/domain/schema.ts';
import { fingerprintDataset } from '../publication/eligibility.ts';
import { stageLocalReviewBundle } from '../sources/local-review.ts';
import { reconcileIdentities } from './identity.ts';

const id = z.string().regex(/^[a-z0-9][a-z0-9._:-]*$/);
const decisionsSchema = z.strictObject({ version: z.literal(1), decisions: z.array(z.strictObject({
  decisionId: id, observationId: id, incidentId: id, reviewer: id,
  reviewedAt: z.iso.datetime({ offset: true }), rationale: z.string().trim().min(1),
  observationHash: z.string().regex(/^[a-f0-9]{64}$/), datasetFingerprint: z.string().regex(/^[a-f0-9]{64}$/),
})) });

/** Read-only review preparation. Decisions are operator supplied and are not authenticated. */
export function reconcileLocalReview(rawBundle: unknown, rawDataset: unknown, rawDecisions: unknown, asOf: string) {
  const cutoff = Date.parse(z.iso.datetime({ offset: true }).parse(asOf));
  const staged = stageLocalReviewBundle(rawBundle);
  const dataset = CanonicalDatasetSchema.parse(rawDataset);
  const controls = decisionsSchema.parse(rawDecisions);
  const fingerprint = fingerprintDataset(dataset);
  const sources = new Map(staged.sources.map(source => [source.id, source]));
  const ids = new Set<string>(); const decisionIds = new Set<string>();
  const decisions = new Map<string, (typeof controls.decisions)[number]>();
  for (const decision of controls.decisions) {
    if (ids.has(decision.observationId) || decisionIds.has(decision.decisionId)) throw new Error('Duplicate reconciliation decision');
    if (!dataset.incidents.some(item => item.id === decision.incidentId)) throw new Error('Decision references unknown incident');
    ids.add(decision.observationId); decisionIds.add(decision.decisionId); decisions.set(decision.observationId, decision);
  }
  const knownObservations = new Set(staged.observations.map(item => item.observationId));
  if (controls.decisions.some(item => !knownObservations.has(item.observationId))) throw new Error('Decision references unknown observation');
  const queue: { observationId: string; candidateId: string; observationHash: string; reason: string }[] = [];
  const ready: Parameters<typeof reconcileIdentities>[0]['observations'] = [];
  const accepted: Parameters<typeof reconcileIdentities>[0]['decisions'] = [];
  for (const item of staged.observations) {
    const source = sources.get(item.sourceId)!;
    const observationHash = createHash('sha256').update(JSON.stringify({ item, source })).digest('hex');
    const matching = dataset.evidence.filter(evidence => evidence.url === source.url && evidence.sourceRecordId === source.sourceRecordId);
    const decision = decisions.get(item.observationId);
    const reason = !matching.length ? 'canonical_evidence_missing' : matching.length > 1 ? 'canonical_evidence_ambiguous' : !decision ? 'decision_required' :
      decision.observationHash !== observationHash || decision.datasetFingerprint !== fingerprint ? 'decision_stale' :
      Date.parse(decision.reviewedAt) > cutoff ? 'review_after_cutoff' :
      Date.parse(decision.reviewedAt) < Date.parse(item.observedAt) ? 'review_predates_observation' :
      Date.parse(decision.reviewedAt) < Date.parse(matching[0].observedAt) ? 'review_predates_evidence' : null;
    if (reason) { queue.push({ observationId: item.observationId, candidateId: item.candidateId, observationHash, reason }); continue; }
    // A decision only links this document-scoped observation; it cannot create a source binding.
    ready.push({ observationId: item.observationId, sourceId: matching[0].sourceId, sourceRecordId: matching[0].sourceRecordId, identityScope: 'document', evidenceIds: [matching[0].id] });
    accepted.push({ observationId: item.observationId, incidentId: decision!.incidentId, decisionId: decision!.decisionId });
  }
  const resolved = reconcileIdentities({ observations: ready, incidentIds: dataset.incidents.map(item => item.id), bindings: [], decisions: accepted });
  return { asOf, datasetFingerprint: fingerprint, assignments: resolved.assignments, review: queue, publication: 'not_authorised' as const };
}

