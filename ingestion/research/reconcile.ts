import { createHash } from 'node:crypto';
import { z } from 'zod';
import { CanonicalDatasetSchema } from '../../src/domain/schema.ts';
import { fingerprintDataset } from '../publication/eligibility.ts';
import { ResearchContributionSchema } from './schema.ts';
import { reviewResearch } from './review.ts';

const id = z.string().regex(/^[a-z0-9][a-z0-9._:-]*$/);
const hash = z.string().regex(/^[a-f0-9]{64}$/);
export const researchDecisionSchema = z.strictObject({
  contributionId: id, contributionHash: hash, datasetFingerprint: hash,
  reviewer: id, reviewedAt: z.iso.datetime({ offset: true }), rationale: z.string().trim().min(1),
  approvedObservationIds: z.array(id).min(1), evidenceHashes: z.record(id, hash),
});
const digest = (value: Uint8Array | string) => createHash('sha256').update(value).digest('hex');
/** Exact bytes of this validated JSON structure bind a decision to the proposal. */
export function fingerprintContribution(input: unknown): string {
  return digest(JSON.stringify(ResearchContributionSchema.parse(input)));
}

/**
 * Produce an in-memory candidate only. Inputs and decision must be protected and
 * independently reviewed; this function cannot authenticate a reviewer or publish.
 */
export function reconcileReviewedResearch(rawDataset: unknown, rawContribution: unknown, rawDecision: unknown, evidenceBytes: Record<string, Uint8Array>, asOf: string, priorContributionIds: readonly string[] = []) {
  const dataset = CanonicalDatasetSchema.parse(rawDataset);
  const contribution = ResearchContributionSchema.parse(rawContribution);
  const decision = researchDecisionSchema.parse(rawDecision);
  const cutoff = Date.parse(z.iso.datetime({ offset: true }).parse(asOf));
  const checked = reviewResearch(contribution, dataset, [`research-${contribution.incidentId}`], priorContributionIds);
  if (checked.stale) throw new Error('Research contribution is stale');
  if (decision.contributionId !== contribution.contributionId || decision.contributionHash !== fingerprintContribution(contribution) || decision.datasetFingerprint !== fingerprintDataset(dataset)) throw new Error('Research decision does not match reviewed inputs');
  if (Date.parse(decision.reviewedAt) < Date.parse(contribution.researchedAt) || Date.parse(decision.reviewedAt) > cutoff) throw new Error('Invalid research decision time');
  if (new Set(decision.approvedObservationIds).size !== decision.approvedObservationIds.length) throw new Error('Duplicate approved observation');
  const observations = contribution.observations.filter(item => decision.approvedObservationIds.includes(item.id));
  if (observations.length !== decision.approvedObservationIds.length) throw new Error('Unknown approved observation');
  if (observations.some(item => item.status !== 'reported' || item.supersedesObservationId)) throw new Error('Claims, disputes and corrections require a separate reconciliation workflow');
  const refs = new Set(observations.flatMap(item => item.evidenceIds));
  if (Object.keys(decision.evidenceHashes).length !== refs.size || [...refs].some(ref => !decision.evidenceHashes[ref])) throw new Error('Decision must bind each referenced evidence revision');
  const allEvidence = new Map([...dataset.evidence, ...contribution.evidence].map(item => [item.id, item]));
  for (const id of refs) {
    const evidence = allEvidence.get(id); const bytes = evidenceBytes[id];
    if (!evidence || !bytes || digest(bytes) !== decision.evidenceHashes[id] || ('contentHash' in evidence && evidence.contentHash && evidence.contentHash !== decision.evidenceHashes[id])) throw new Error(`Evidence revision mismatch: ${id}`);
    if (Date.parse(evidence.observedAt) > Date.parse(decision.reviewedAt)) throw new Error('Evidence observed after review');
  }
  const candidate = structuredClone(dataset);
  const incident = candidate.incidents.find(item => item.id === contribution.incidentId)!;
  const existingSources = new Set(candidate.sources.map(source => source.id));
  for (const item of contribution.evidence.filter(item => refs.has(item.id))) {
    const source = contribution.sources.find(source => source.id === item.sourceId);
    if (source && !existingSources.has(source.id)) { candidate.sources.push(source); existingSources.add(source.id); }
    candidate.evidence.push({ ...item, contentHash: decision.evidenceHashes[item.id] });
  }
  for (const id of refs) if (!incident.evidenceIds.includes(id)) incident.evidenceIds.push(id);
  for (const item of observations) {
    if (item.field === 'disclosure' || item.field === 'occurrence' || item.field === 'detection') {
      if (incident[item.field] !== null) throw new Error('Existing date requires correction review');
      incident[item.field] = item.value;
      incident.dateEvidence = { ...incident.dateEvidence, [item.field]: item.evidenceIds };
    } else if (item.field === 'impact') {
      if (incident.impacts.some(old => old.metric === item.value.metric && old.unit === item.value.unit)) throw new Error('Existing impact requires reconciliation review');
      incident.impacts.push({ ...item.value, evidenceIds: item.evidenceIds });
    } else if (item.field === 'claim') {
      if (incident.claims.some(old => old.id === item.id || (old.subject === item.value.subject && old.statement === item.value.statement))) throw new Error('Duplicate claim requires reconciliation review');
      if (item.value.development === 'correction') throw new Error('Corrections require a separate reconciliation workflow');
      incident.claims.push({ id: item.id, ...item.value, status: 'confirmed', evidenceIds: item.evidenceIds, supersedesClaimId: null });
    } else if (item.field === 'classification') {
      if (incident.classifications?.some(old => old.category === item.value)) throw new Error('Existing classification requires reconciliation review');
      incident.classifications ??= [];
      incident.classifications.push({ category: item.value, evidenceIds: item.evidenceIds });
    }
  }
  const validated = CanonicalDatasetSchema.parse(candidate);
  return { dataset: validated, audit: { contributionId: contribution.contributionId, contributionHash: decision.contributionHash, baseSnapshot: contribution.baseSnapshot, resultSnapshot: fingerprintDataset(validated), method: contribution.method, researchedAt: contribution.researchedAt, reviewer: decision.reviewer, reviewedAt: decision.reviewedAt, rationale: decision.rationale, approvedObservationIds: decision.approvedObservationIds, evidenceHashes: decision.evidenceHashes }, publication: 'not_authorised' as const };
}
