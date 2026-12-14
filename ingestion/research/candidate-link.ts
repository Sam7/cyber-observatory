import { z } from 'zod';
import { CanonicalDatasetSchema } from '../../src/domain/schema.ts';
import { fingerprintDataset } from '../publication/eligibility.ts';
import { ResearchCandidateSchema, reviewCandidate } from './candidate.ts';
import { fingerprintCandidate } from './candidate-reconcile.ts';
import { fingerprintContribution, reconcileReviewedResearch, researchDecisionSchema } from './reconcile.ts';

export const candidateLinkDecisionSchema = researchDecisionSchema.extend({
  action: z.literal('link_existing'),
  incidentId: z.string().regex(/^[a-z0-9][a-z0-9._:-]*$/),
});

/** Explicit reviewed identity link; reuse existing assertion reconciliation and publication gates. */
export function reconcileCandidateLink(rawDataset: unknown, rawCandidate: unknown, rawDecision: unknown, evidenceBytes: Record<string, Uint8Array>, asOf: string, priorIds: readonly string[] = []) {
  const dataset = CanonicalDatasetSchema.parse(rawDataset);
  const candidate = ResearchCandidateSchema.parse(rawCandidate);
  const decision = candidateLinkDecisionSchema.parse(rawDecision);
  const checked = reviewCandidate(candidate, dataset, priorIds);
  if (checked.stale || decision.datasetFingerprint !== fingerprintDataset(dataset) || decision.contributionHash !== fingerprintCandidate(candidate) || decision.contributionId !== candidate.contributionId) throw new Error('Candidate link decision does not match current inputs');
  if (!dataset.incidents.some(item => item.id === decision.incidentId)) throw new Error('Unknown target incident');
  // A reviewer may establish identity even when automated retrieval missed it.
  // No source ID collision may silently change source metadata.
  const sources = candidate.sources.filter(source => {
    const existing = dataset.sources.find(item => item.id === source.id);
    if (existing && (existing.name !== source.name || existing.url !== source.url)) throw new Error('Source ID conflicts');
    return !existing;
  });
  const proposal = { schemaVersion: 1 as const, contributionId: candidate.contributionId, taskId: 'research-' + decision.incidentId, incidentId: decision.incidentId, baseSnapshot: candidate.baseSnapshot, runId: candidate.runId, researchedAt: candidate.researchedAt, method: candidate.method, outcome: 'partial' as const, sources, evidence: candidate.evidence, observations: candidate.observations, questionsResolved: [], questionsUnresolved: candidate.unresolvedQuestions, sourceCategoriesChecked: ['reviewed candidate identity'], concerns: candidate.concerns };
  const mapped = { contributionId: decision.contributionId, contributionHash: fingerprintContribution(proposal), datasetFingerprint: decision.datasetFingerprint, reviewer: decision.reviewer, reviewedAt: decision.reviewedAt, rationale: decision.rationale, approvedObservationIds: decision.approvedObservationIds, evidenceHashes: decision.evidenceHashes };
  const result = reconcileReviewedResearch(dataset, proposal, mapped, evidenceBytes, asOf, priorIds);
  return { ...result, audit: { ...result.audit, action: decision.action, incidentId: decision.incidentId, originalCandidateHash: decision.contributionHash, proposedOrganisation: candidate.organisation, identityMatchReasons: checked.matchReasons } };
}
