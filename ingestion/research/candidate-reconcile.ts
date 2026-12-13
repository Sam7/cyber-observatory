import { createHash } from 'node:crypto';
import { z } from 'zod';
import { CanonicalDatasetSchema, IncidentPartySchema } from '../../src/domain/schema.ts';
import { fingerprintDataset } from '../publication/eligibility.ts';
import { ResearchCandidateSchema, reviewCandidate } from './candidate.ts';
import { fingerprintContribution, reconcileReviewedResearch } from './reconcile.ts';

const id = z.string().regex(/^[a-z0-9][a-z0-9._:-]*$/);
const hash = z.string().regex(/^[a-f0-9]{64}$/);
export const candidateDecisionSchema = z.strictObject({
  contributionId: id, contributionHash: hash, datasetFingerprint: hash,
  incidentId: id, organisationId: id, role: IncidentPartySchema.shape.role,
  partyEvidenceIds: z.array(id).min(1), approvedObservationIds: z.array(id).min(1),
  reviewer: id, reviewedAt: z.iso.datetime({ offset: true }), rationale: z.string().trim().min(1), evidenceHashes: z.record(id, hash),
});
export const fingerprintCandidate = (input: unknown) => createHash('sha256').update(JSON.stringify(ResearchCandidateSchema.parse(input))).digest('hex');

/** Construct an unapproved in-memory draft for a distinct, explicitly reviewed identity. */
export function reconcileReviewedCandidate(rawDataset: unknown, rawCandidate: unknown, rawDecision: unknown, evidenceBytes: Record<string, Uint8Array>, asOf: string, priorContributionIds: readonly string[] = []) {
  const dataset = CanonicalDatasetSchema.parse(rawDataset);
  const input = ResearchCandidateSchema.parse(rawCandidate);
  const decision = candidateDecisionSchema.parse(rawDecision);
  const checked = reviewCandidate(input, dataset, priorContributionIds);
  if (checked.stale) throw new Error('Candidate is stale');
  if (checked.possibleMatches.length || checked.possibleOrganisationMatches.length) throw new Error('Possible existing identity requires separate reconciliation');
  if (decision.contributionId !== input.contributionId || decision.contributionHash !== fingerprintCandidate(input) || decision.datasetFingerprint !== fingerprintDataset(dataset)) throw new Error('Candidate decision does not match reviewed inputs');
  const cutoff = Date.parse(z.iso.datetime({ offset: true }).parse(asOf));
  if (Date.parse(decision.reviewedAt) < Date.parse(input.researchedAt) || Date.parse(decision.reviewedAt) > cutoff) throw new Error('Invalid candidate review time');
  if (dataset.incidents.some(item => item.id === decision.incidentId) || dataset.organisations.some(item => item.id === decision.organisationId)) throw new Error('Identity already exists');
  if (new Set(decision.approvedObservationIds).size !== decision.approvedObservationIds.length || new Set(decision.partyEvidenceIds).size !== decision.partyEvidenceIds.length) throw new Error('Duplicate decision reference');
  const observations = input.observations.filter(item => decision.approvedObservationIds.includes(item.id));
  if (observations.length !== decision.approvedObservationIds.length || observations.some(item => item.status !== 'reported' || item.supersedesObservationId)) throw new Error('Unsupported candidate observation');
  const refs = new Set([...decision.partyEvidenceIds, ...observations.flatMap(item => item.evidenceIds)]);
  if (Object.keys(decision.evidenceHashes).length !== refs.size || [...refs].some(ref => !decision.evidenceHashes[ref])) throw new Error('Decision must bind each evidence revision');
  const draft = structuredClone(dataset);
  for (const ref of refs) {
    const item = input.evidence.find(entry => entry.id === ref); const bytes = evidenceBytes[ref];
    if (!item || !bytes || createHash('sha256').update(bytes).digest('hex') !== decision.evidenceHashes[ref] || Date.parse(item.observedAt) > Date.parse(decision.reviewedAt)) throw new Error(`Evidence revision mismatch: ${ref}`);
    if (draft.evidence.some(existing => existing.id === ref)) throw new Error('Evidence ID already exists');
    const source = input.sources.find(entry => entry.id === item.sourceId)!;
    const existing = draft.sources.find(entry => entry.id === source.id);
    if (existing && (existing.name !== source.name || existing.url !== source.url)) throw new Error('Source ID conflicts');
    if (!existing) draft.sources.push(source);
    draft.evidence.push({ ...item, contentHash: decision.evidenceHashes[ref] });
  }
  draft.organisations.push({ id: decision.organisationId, name: input.organisation.name, aliases: input.organisation.aliases });
  draft.incidents.push({ id: decision.incidentId, status: 'credible_secondary', disclosure: null, occurrence: null, detection: null, parties: [{ organisationId: decision.organisationId, role: decision.role, evidenceIds: decision.partyEvidenceIds }], claims: [], geographies: [], impacts: [], evidenceIds: [...refs] });
  const seeded = CanonicalDatasetSchema.parse(draft);
  const proposal = { schemaVersion: 1 as const, contributionId: input.contributionId, taskId: `research-${decision.incidentId}`, incidentId: decision.incidentId, baseSnapshot: fingerprintDataset(seeded), runId: input.runId, researchedAt: input.researchedAt, method: input.method, outcome: 'partial' as const, sources: [], evidence: [], observations, questionsResolved: [], questionsUnresolved: input.unresolvedQuestions, sourceCategoriesChecked: ['reviewed candidate'], concerns: input.concerns };
  const observationRefs = new Set(observations.flatMap(item => item.evidenceIds));
  const mappedDecision = { contributionId: input.contributionId, contributionHash: fingerprintContribution(proposal), datasetFingerprint: proposal.baseSnapshot, reviewer: decision.reviewer, reviewedAt: decision.reviewedAt, rationale: decision.rationale, approvedObservationIds: decision.approvedObservationIds, evidenceHashes: Object.fromEntries([...observationRefs].map(ref => [ref, decision.evidenceHashes[ref]])) };
  const result = reconcileReviewedResearch(seeded, proposal, mappedDecision, evidenceBytes, asOf);
  const incident = result.dataset.incidents.find(item => item.id === decision.incidentId)!;
  incident.claims.forEach(claim => { claim.status = 'credible_secondary'; });
  const validated = CanonicalDatasetSchema.parse(result.dataset);
  return { dataset: validated, audit: { ...decision, baseSnapshot: input.baseSnapshot, resultSnapshot: fingerprintDataset(validated), researchMethod: input.method, runId: input.runId, researchedAt: input.researchedAt, proposedCountry: input.organisation.country }, publication: 'not_authorised' as const };
}
