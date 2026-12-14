import { createHash } from 'node:crypto';
import { z } from 'zod';
import { CanonicalDatasetSchema, type CanonicalDataset } from '../../src/domain/schema.ts';

const id = z.string().regex(/^[a-z0-9][a-z0-9._:-]*$/);
export const reviewSchema = z.strictObject({
  incidentId: id, decision: z.enum(['approve', 'reject']), reviewer: id,
  reviewedAt: z.iso.datetime({ offset: true }), notes: z.string().trim().min(1),
  evidenceIds: z.array(id), primaryEvidenceIds: z.array(id),
  rightsReviewed: z.boolean(), identityReviewed: z.boolean(),
  fingerprintScope: z.enum(['dataset-v1', 'incident-v1']).optional(),
  datasetFingerprint: z.string().regex(/^[a-f0-9]{64}$/),
});
const inputSchema = z.strictObject({ dataset: CanonicalDatasetSchema, reviews: z.array(reviewSchema) });
export type PublicationInput = z.input<typeof inputSchema>;

function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${stable(item)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}
/** Review binds to the entire validated snapshot; any change requires re-review. */
export function fingerprintDataset(input: CanonicalDataset): string {
  const dataset = CanonicalDatasetSchema.parse(input);
  return createHash('sha256').update(stable(dataset)).digest('hex');
}

/** Fingerprint only the incident and its complete canonical evidence dependencies.
 * The version tag separates this digest from legacy dataset approvals.
 * External identity decisions must be reviewed before materializing canonical changes.
 */
export function fingerprintIncident(input: CanonicalDataset, incidentId: string): string {
  const dataset = CanonicalDatasetSchema.parse(input);
  return fingerprintValidatedIncident(dataset, incidentId);
}

function fingerprintValidatedIncident(dataset: CanonicalDataset, incidentId: string): string {
  const incident = dataset.incidents.find(item => item.id === incidentId);
  if (!incident) throw new Error('Unknown incident for fingerprint');
  const refs = new Set([
    ...incident.evidenceIds, ...incident.parties.flatMap(p => [...p.evidenceIds, ...(p.sector?.evidenceIds ?? [])]),
    ...incident.claims.flatMap(c => c.evidenceIds), ...incident.geographies.flatMap(g => g.evidenceIds),
    ...incident.impacts.flatMap(i => i.evidenceIds), ...(incident.classifications ?? []).flatMap(c => c.evidenceIds),
    ...Object.values(incident.dateEvidence ?? {}).flatMap(ids => ids ?? []),
  ]);
  const evidence = dataset.evidence.filter(item => refs.has(item.id)).sort((a,b) => a.id.localeCompare(b.id));
  const sourceIds = new Set(evidence.map(item => item.sourceId));
  const organisationIds = new Set(incident.parties.map(item => item.organisationId));
  const sources = dataset.sources.filter(item => sourceIds.has(item.id)).sort((a,b) => a.id.localeCompare(b.id));
  const organisations = dataset.organisations.filter(item => organisationIds.has(item.id)).sort((a,b) => a.id.localeCompare(b.id));
  return createHash('sha256').update(stable({ scope: 'incident-v1', schemaVersion: dataset.schemaVersion, incident, evidence, sources, organisations })).digest('hex');
}

/** This evaluates explicit human reviews; it does not independently verify facts or rights. */
export function evaluatePublication(input: PublicationInput): { eligible: string[]; review: { incidentId: string; reasons: string[] }[] } {
  const { dataset, reviews } = inputSchema.parse(input);
  const hash = fingerprintDataset(dataset);
  const incidents = new Map(dataset.incidents.map(incident => [incident.id, incident]));
  const reviewByIncident = new Map<string, z.output<typeof reviewSchema>>();
  for (const review of reviews) {
    if (!incidents.has(review.incidentId)) throw new Error('Review references unknown incident');
    if (reviewByIncident.has(review.incidentId)) throw new Error('Duplicate review for incident');
    if (new Set(review.evidenceIds).size !== review.evidenceIds.length || new Set(review.primaryEvidenceIds).size !== review.primaryEvidenceIds.length) throw new Error('Duplicate review evidence');
    reviewByIncident.set(review.incidentId, review);
  }
  const eligible: string[] = [];
  const pending: { incidentId: string; reasons: string[] }[] = [];
  for (const incident of [...dataset.incidents].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0)) {
    const reasons: string[] = [];
    const review = reviewByIncident.get(incident.id);
    if ((['disclosure', 'occurrence', 'detection'] as const).some(field => incident[field] && !incident.dateEvidence?.[field]?.length)) reasons.push('date_evidence_missing');
    if (incident.status !== 'confirmed') reasons.push('incident_not_confirmed');
    if (incident.claims.some(claim => claim.status === 'disputed' || claim.status === 'retracted')) reasons.push('disputed_or_retracted_claim');
    if (incident.claims.some(claim => claim.status === 'unverified' || claim.status === 'unknown' || claim.status === 'credible_secondary')) reasons.push('claim_requires_review');
    if (!review) reasons.push('missing_review');
    else {
      if (review.decision !== 'approve') reasons.push('not_approved');
      if (review.datasetFingerprint !== (review.fingerprintScope === 'incident-v1' ? fingerprintValidatedIncident(dataset, incident.id) : hash)) reasons.push('snapshot_changed');
      if (!review.rightsReviewed) reasons.push('rights_not_reviewed');
      if (!review.identityReviewed) reasons.push('identity_not_reviewed');
      const referenced = new Set([...incident.evidenceIds, ...incident.parties.flatMap(p => p.evidenceIds), ...incident.claims.flatMap(c => c.evidenceIds), ...incident.geographies.flatMap(g => g.evidenceIds), ...incident.impacts.flatMap(i => i.evidenceIds)]);
      if ([...referenced].some(ref => !review.evidenceIds.includes(ref)) || review.evidenceIds.some(ref => !referenced.has(ref))) reasons.push('evidence_not_reviewed');
      if (!review.primaryEvidenceIds.some(ref => incident.evidenceIds.includes(ref) && review.evidenceIds.includes(ref)) || review.primaryEvidenceIds.some(ref => !incident.evidenceIds.includes(ref))) reasons.push('missing_primary_evidence');
      if (dataset.evidence.some(evidence => referenced.has(evidence.id) && Date.parse(evidence.observedAt) > Date.parse(review.reviewedAt))) reasons.push('review_predates_evidence');
      if (dataset.evidence.some(evidence => referenced.has(evidence.id) && !evidence.contentHash)) reasons.push('source_revision_unverified');
    }
    if (reasons.length) pending.push({ incidentId: incident.id, reasons });
    else eligible.push(incident.id);
  }
  return { eligible, review: pending };
}
