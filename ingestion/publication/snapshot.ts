import { CoverageSchema, hasSupportedCoverage, latestDatedEvidence, latestMaterialDevelopment } from '../../src/domain/publication.ts';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { evaluatePublication, type PublicationInput } from './eligibility.ts';
import { CanonicalDatasetSchema } from '../../src/domain/schema.ts';

const timestamp = z.iso.datetime({ offset: true });
const id = z.string().regex(/^[a-z0-9][a-z0-9._:-]*$/);
const controls = z.strictObject({
  generatedAt: timestamp,
  coverage: CoverageSchema,
  previousIncidentIds: z.array(id),
  removals: z.array(z.strictObject({ incidentId: id, reason: z.string().trim().min(1), reviewer: id, reviewedAt: timestamp, evidenceIds: z.array(id).min(1) })),
});
type Controls = z.input<typeof controls>;
export type SnapshotInput = PublicationInput & Controls & { evidenceBytes: Record<string, Uint8Array> };
type Manifest = { schemaVersion: 1; datasetVersion: string; generatedAt: string; coverage: Controls['coverage']; assets: { index: string; details: string }; removals: Controls['removals'] };
const digest = (value: Uint8Array | string) => createHash('sha256').update(value).digest('hex');
const json = (value: unknown) => `${JSON.stringify(value)}\n`;

/** Pure candidate snapshot builder. It does not write or deploy anything. */
export function buildSnapshot(input: SnapshotInput): { manifest: Manifest; assets: Record<string, string> } {
  const config = controls.parse({ generatedAt: input.generatedAt, coverage: input.coverage, previousIncidentIds: input.previousIncidentIds, removals: input.removals });
  if (!hasSupportedCoverage(config.coverage.countries)) throw new Error('Snapshot coverage includes an unsupported country');
  const dataset = CanonicalDatasetSchema.parse(input.dataset);
  const result = evaluatePublication({ dataset, reviews: input.reviews });
  if (!result.eligible.length || result.review.length) throw new Error('Snapshot contains no eligible incidents or has ineligible incidents');
  if (new Set(config.previousIncidentIds).size !== config.previousIncidentIds.length) throw new Error('Duplicate previous incident ID');
  if (new Set(config.removals.map(item => item.incidentId)).size !== config.removals.length) throw new Error('Duplicate removal');
  const currentIds = new Set(result.eligible);
  const removed = new Set(config.previousIncidentIds.filter(id => !currentIds.has(id)));
  if (removed.size || config.removals.length) throw new Error('Incident removal requires a verified correction workflow, which is not implemented');
  const cutoffDate = new Date(config.generatedAt).toISOString().slice(0, 10);
  const beyondCutoff = (range: { earliest: string | null; latest: string | null } | null) => Boolean(range && ((range.earliest && range.earliest > cutoffDate) || (range.latest && range.latest > cutoffDate)));
  if (dataset.incidents.some(incident => [incident.disclosure, incident.occurrence, incident.detection].some(beyondCutoff)) || dataset.evidence.some(evidence => beyondCutoff(evidence.published))) throw new Error('Date after snapshot cutoff');
  const evidenceIds = new Set(dataset.incidents.flatMap(incident => [
    ...incident.evidenceIds, ...incident.parties.flatMap(item => item.evidenceIds), ...incident.claims.flatMap(item => item.evidenceIds),
    ...incident.geographies.flatMap(item => item.evidenceIds), ...incident.impacts.flatMap(item => item.evidenceIds),
  ]));
  config.removals.forEach(removal => removal.evidenceIds.forEach(id => evidenceIds.add(id)));
  for (const id of evidenceIds) {
    const evidence = dataset.evidence.find(item => item.id === id);
    const contents = input.evidenceBytes[id];
    if (!evidence || !contents || !evidence.contentHash) throw new Error(`Missing evidence snapshot: ${id}`);
    if (digest(contents) !== evidence.contentHash) throw new Error(`Evidence hash mismatch: ${id}`);
    if (Date.parse(evidence.observedAt) > Date.parse(config.generatedAt)) throw new Error('Evidence observed after snapshot cutoff');
  }
  if (input.reviews.some(review => Date.parse(review.reviewedAt) > Date.parse(config.generatedAt))) throw new Error('Review after snapshot cutoff');
  if (config.removals.some(removal => Date.parse(removal.reviewedAt) > Date.parse(config.generatedAt) || removal.evidenceIds.some(id => Date.parse(dataset.evidence.find(item => item.id === id)!.observedAt) > Date.parse(removal.reviewedAt)))) throw new Error('Invalid removal review time');
  const organisations = new Map(dataset.organisations.map(org => [org.id, org]));
  const evidenceById = new Map(dataset.evidence.map(item => [item.id, item]));
  const sourceNames = new Map(dataset.sources.map(item => [item.id, item.name]));
  const incidents = [...dataset.incidents].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const index = json({ schemaVersion: 1, incidents: incidents.map(item => ({
    id: item.id,
    disclosure: item.disclosure,
    latestEvidence: latestDatedEvidence(item.evidenceIds, evidenceById, sourceNames),
    latestDevelopment: latestMaterialDevelopment(item.claims, evidenceById, sourceNames),
    organisations: item.parties.map(party => ({ id: party.organisationId, name: organisations.get(party.organisationId)!.name, role: party.role, sector: party.sector?.category })),
    geographies: item.geographies.map(({ role, country, region }) => ({ role, country, region })),
  })) });
  const details = json({ schemaVersion: 1, incidents, evidence: dataset.evidence.filter(item => evidenceIds.has(item.id)), sources: dataset.sources.filter(source => dataset.evidence.some(item => evidenceIds.has(item.id) && item.sourceId === source.id)) });
  const indexHash = digest(index); const detailsHash = digest(details);
  const indexName = `index-${indexHash}.json`; const detailsName = `details-${detailsHash}.json`;
  const datasetVersion = digest(json({ indexHash, detailsHash, coverage: config.coverage, removals: config.removals }));
  return { manifest: { schemaVersion: 1, datasetVersion, generatedAt: config.generatedAt, coverage: config.coverage, assets: { index: indexName, details: detailsName }, removals: config.removals }, assets: { [indexName]: index, [detailsName]: details } };
}
