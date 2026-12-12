import { createHash } from 'node:crypto';
import { z } from 'zod';
import { CanonicalDatasetSchema, DateRangeSchema, ImpactSchema } from '../../src/domain/schema.ts';
import { fingerprintDataset } from '../publication/eligibility.ts';
import { ResearchEvidenceSchema, ResearchObservationSchema } from './schema.ts';

const id = z.string().regex(/^[a-z0-9][a-z0-9._:-]*$/).max(160);
const text = z.string().trim().min(1).max(2000);
export const ResearchCandidateSchema = z.strictObject({
  schemaVersion: z.literal(1), kind: z.literal('candidate'), contributionId: id,
  baseSnapshot: z.string().regex(/^[a-f0-9]{64}$/), runId: id, researchedAt: z.iso.datetime({ offset: true }),
  method: z.enum(['human', 'chatgpt', 'codex']), organisation: z.strictObject({ name: text, aliases: z.array(text).max(20), country: z.enum(['AU', 'NZ']) }),
  sources: z.array(z.strictObject({ id, name: text, url: z.string().max(2048).regex(/^https:\/\//) })).min(1).max(20),
  evidence: z.array(ResearchEvidenceSchema).min(1).max(20), observations: z.array(ResearchObservationSchema).min(1).max(30),
  unresolvedQuestions: z.array(text).max(20), concerns: z.array(text).max(20),
});

const normaliseName = (value: string) => value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
const safeUrl = (value: string) => { const url = new URL(value); if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Unsafe source URL'); };
// A simple PDF page selector locates content in one document. Other fragments
// can identify distinct application routes and must remain significant.
const documentUrl = (value: string) => { const url = new URL(value); if (/\.pdf$/i.test(url.pathname) && /^#page=\d+$/i.test(url.hash)) url.hash = ''; return url.href; };

/** Candidate intake provides exact-name leads, not a merge, new identity or approval. */
export function reviewCandidate(raw: unknown, rawDataset: unknown, knownIds: readonly string[] = [], knownContent: readonly string[] = []) {
  const item = ResearchCandidateSchema.parse(raw); const dataset = CanonicalDatasetSchema.parse(rawDataset);
  if (knownIds.includes(item.contributionId)) throw new Error('Duplicate contribution ID');
  const contentFingerprint = createHash('sha256').update(JSON.stringify({ ...item, contributionId: '', runId: '', researchedAt: '' })).digest('hex');
  if (knownContent.includes(contentFingerprint)) throw new Error('Duplicate contribution content');
  const sources = new Set<string>();
  for (const source of item.sources) { if (sources.has(source.id)) throw new Error('Duplicate source ID'); safeUrl(source.url); sources.add(source.id); }
  const evidence = new Set<string>();
  for (const entry of item.evidence) {
    if (evidence.has(entry.id) || !sources.has(entry.sourceId)) throw new Error('Duplicate evidence ID or unknown source');
    safeUrl(entry.url); if (entry.published) DateRangeSchema.parse(entry.published);
    if (Date.parse(entry.observedAt) > Date.parse(item.researchedAt)) throw new Error('Evidence observed after research');
    evidence.add(entry.id);
  }
  const ids = new Set<string>();
  for (const observation of item.observations) {
    if (ids.has(observation.id)) throw new Error('Duplicate observation ID'); ids.add(observation.id);
    if (observation.evidenceIds.some(ref => !evidence.has(ref)) || new Set(observation.evidenceIds).size !== observation.evidenceIds.length) throw new Error('Unknown or duplicate observation evidence');
    if (observation.field === 'disclosure' || observation.field === 'occurrence' || observation.field === 'detection') DateRangeSchema.parse(observation.value);
    if (observation.field === 'impact') ImpactSchema.parse({ ...observation.value, evidenceIds: observation.evidenceIds });
    if (observation.supersedesObservationId) throw new Error('Candidate cannot supersede a canonical observation');
  }
  const names = new Set([item.organisation.name, ...item.organisation.aliases].map(normaliseName));
  const matchingOrgs = new Set(dataset.organisations.filter(org => [org.name, ...org.aliases].some(name => names.has(normaliseName(name)))).map(org => org.id));
  const urls = new Set(item.evidence.map(entry => documentUrl(entry.url)));
  const sourceRecords = new Set(item.evidence.map(entry => JSON.stringify([entry.sourceId, entry.sourceRecordId])));
  const linkedEvidence = new Map(dataset.evidence.map(entry => [entry.id, entry]));
  const matchReasons = dataset.incidents.flatMap(incident => {
    const refs = new Set([...incident.evidenceIds, ...incident.parties.flatMap(party => party.evidenceIds), ...incident.claims.flatMap(claim => claim.evidenceIds), ...incident.impacts.flatMap(impact => impact.evidenceIds), ...incident.geographies.flatMap(geo => geo.evidenceIds)]);
    const linked = [...refs].map(ref => linkedEvidence.get(ref)!);
    const reasons = [incident.parties.some(party => matchingOrgs.has(party.organisationId)) && 'organisation_name', linked.some(entry => urls.has(documentUrl(entry.url))) && 'evidence_url', linked.some(entry => sourceRecords.has(JSON.stringify([entry.sourceId, entry.sourceRecordId]))) && 'source_record'].filter((value): value is string => Boolean(value));
    return reasons.length ? [{ incidentId: incident.id, reasons }] : [];
  }).sort((a, b) => a.incidentId.localeCompare(b.incidentId));
  return { contributionId: item.contributionId, contentFingerprint, taskId: null, incidentId: null, stale: item.baseSnapshot !== fingerprintDataset(dataset), observations: item.observations.length, possibleOrganisationMatches: [...matchingOrgs].sort(), possibleMatches: matchReasons.map(match => match.incidentId), matchReasons, status: 'identity_and_maintainer_review_required' as const, publication: 'not_authorised' as const };
}
