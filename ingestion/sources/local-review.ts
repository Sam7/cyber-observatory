import { createHash } from 'node:crypto';
import { z } from 'zod';

// This is an adapter for the locally curated review file, not a network source.
// Its output is always queued for review and cannot be published as canonical data.
const id = z.string().regex(/^[a-z0-9][a-z0-9._:-]*$/);
const text = z.string().min(1).refine(value => value.trim().length > 0, 'Expected non-blank text');
const https = z.url().refine(value => {
  try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password; } catch { return false; }
}, 'Expected an HTTPS URL without credentials');
const dateRange = z.strictObject({ earliest: z.iso.date(), latest: z.iso.date(), precision: z.enum(['day', 'month']) }).superRefine((value, ctx) => {
  if (value.earliest > value.latest) ctx.addIssue({ code: 'custom', message: 'Date interval is reversed' });
  if (value.precision === 'day' && value.earliest !== value.latest) ctx.addIssue({ code: 'custom', message: 'Day precision must be an exact date' });
  if (value.precision === 'month' && value.earliest.slice(0, 7) !== value.latest.slice(0, 7)) ctx.addIssue({ code: 'custom', message: 'Month precision must remain within one month' });
});
const rights = z.strictObject({ websiteLicence: text, policyUrl: https, licenceUrl: https.nullable(), attribution: text, notes: text });
const sourceRecordId = text.refine(value => value === value.trim(), 'Source record ID must not have surrounding whitespace');
const source = z.strictObject({ id, publisher: text, sourceRecordId, url: https, publishedDate: z.iso.date(), rights });
const base = { id, sourceIds: z.array(id).min(1), status: z.enum(['reported_by_regulator', 'organisation_estimate_reported_by_regulator']), note: text.optional() };
const observation = z.discriminatedUnion('kind', [
  z.strictObject({ ...base, kind: z.literal('incident_assertion'), value: text }),
  z.strictObject({ ...base, kind: z.enum(['occurrence_date', 'public_announcement_date', 'public_evidence_date']), value: dateRange }),
  z.strictObject({ ...base, kind: z.literal('affected_geography'), value: z.array(z.string().regex(/^[A-Z]{2}$/)).min(1) }),
  z.strictObject({ ...base, kind: z.literal('impact_observation'), value: z.strictObject({ amount: z.number().finite().nonnegative(), unit: text, qualifier: text, scope: text }) }),
]);
const candidate = z.strictObject({ candidateId: id, organisation: text, reviewStatus: z.literal('pending_independent_review'), observations: z.array(observation).min(1), unknowns: z.array(text), reviewNotes: z.array(text) });
const inputSchema = z.strictObject({ formatVersion: z.literal(1), purpose: text, reviewStatus: z.literal('pending_independent_review'), observedAt: z.iso.datetime({ offset: true }), sources: z.array(source).min(1), candidates: z.array(candidate).min(1) });

export type LocalReviewInput = z.input<typeof inputSchema>;
type Source = z.output<typeof source>;
type Observation = z.output<typeof observation>;
export type StagedObservation = {
  observationId: string;
  candidateId: string;
  organisation: string;
  originalObservationId: string;
  sourceId: string;
  sourceRecordId: string;
  identityScope: 'document';
  evidenceIds: string[];
  observedAt: string;
  observation: Observation;
  publicationStatus: 'review_required';
};
export type LocalReviewResult = {
  bundle: { formatVersion: 1; purpose: string; reviewStatus: 'pending_independent_review'; observedAt: string };
  sources: Source[];
  candidates: { candidateId: string; organisation: string; unknowns: string[]; reviewNotes: string[]; reviewStatus: 'pending_independent_review' }[];
  observations: StagedObservation[];
};
const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;
const stagedId = (candidateId: string, observationId: string, sourceId: string) => `observation-${createHash('sha256').update(JSON.stringify([candidateId, observationId, sourceId])).digest('hex')}`;

/** Validate a curated local bundle and split multi-source observations into document-scoped review records. */
export function stageLocalReviewBundle(raw: unknown): LocalReviewResult {
  const bundle = inputSchema.parse(raw);
  const sourceById = new Map<string, Source>();
  const candidateIds = new Set<string>();
  const observationIds = new Set<string>();
  for (const item of bundle.sources) {
    if (sourceById.has(item.id)) throw new Error(`Duplicate source ID: ${item.id}`);
    sourceById.set(item.id, item);
  }
  const staged: StagedObservation[] = [];
  for (const item of bundle.candidates) {
    if (candidateIds.has(item.candidateId)) throw new Error(`Duplicate candidate ID: ${item.candidateId}`);
    candidateIds.add(item.candidateId);
    for (const claim of item.observations) {
      if (observationIds.has(claim.id)) throw new Error(`Duplicate observation ID: ${claim.id}`);
      observationIds.add(claim.id);
      if (new Set(claim.sourceIds).size !== claim.sourceIds.length) throw new Error(`Duplicate source reference: ${claim.id}`);
      if (claim.kind === 'affected_geography' && new Set(claim.value).size !== claim.value.length) throw new Error(`Duplicate geography: ${claim.id}`);
      for (const sourceId of [...claim.sourceIds].sort(compare)) {
        const itemSource = sourceById.get(sourceId);
        if (!itemSource) throw new Error(`Unknown source reference: ${sourceId}`);
        staged.push({ observationId: stagedId(item.candidateId, claim.id, sourceId), candidateId: item.candidateId, organisation: item.organisation,
          originalObservationId: claim.id, sourceId, sourceRecordId: itemSource.sourceRecordId, identityScope: 'document', evidenceIds: [sourceId],
          observedAt: bundle.observedAt, observation: { ...claim, sourceIds: [...claim.sourceIds].sort(compare) }, publicationStatus: 'review_required' });
      }
    }
  }
  return {
    bundle: { formatVersion: bundle.formatVersion, purpose: bundle.purpose, reviewStatus: bundle.reviewStatus, observedAt: bundle.observedAt },
    sources: [...bundle.sources].sort((a, b) => compare(a.id, b.id)),
    candidates: bundle.candidates.map(({ candidateId, organisation, unknowns, reviewNotes, reviewStatus }) => ({ candidateId, organisation, unknowns, reviewNotes, reviewStatus })).sort((a, b) => compare(a.candidateId, b.candidateId)),
    observations: staged.sort((a, b) => compare(a.observationId, b.observationId)),
  };
}
