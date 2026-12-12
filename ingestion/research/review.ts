import { DateRangeSchema, ImpactSchema, CanonicalDatasetSchema } from '../../src/domain/schema.ts';
import { fingerprintDataset } from '../publication/eligibility.ts';
import { ResearchContributionSchema } from './schema.ts';

/** Catch copied submissions with changed administrative IDs, without merging facts. */
export function researchContentFingerprint(raw: unknown): string {
  const contribution = ResearchContributionSchema.parse(raw);
  // A new research run alone does not make the same proposed facts new. Failed
  // searches retain their timestamp because separate attempts drive backoff.
  const content = { ...contribution, contributionId: '', runId: '', researchedAt: contribution.outcome === 'no_material_found' ? new Date(contribution.researchedAt).toISOString() : '' };
  return createHash('sha256').update(JSON.stringify(content)).digest('hex');
}

/** Validate a proposal as untrusted input; never changes canonical or published data. */
export function reviewResearch(raw: unknown, datasetInput: unknown, taskIds: readonly string[], knownIds: readonly string[] = [], knownContent: readonly string[] = []) {
  const contribution = ResearchContributionSchema.parse(raw);
  const dataset = CanonicalDatasetSchema.parse(datasetInput);
  const stale = contribution.baseSnapshot !== fingerprintDataset(dataset);
  const incident = dataset.incidents.find(item => item.id === contribution.incidentId);
  if (!incident && !stale) throw new Error('Unknown incident');
  if (contribution.taskId !== `research-${contribution.incidentId}` || (!stale && !taskIds.includes(contribution.taskId))) throw new Error('Unknown research task');
  if (knownIds.includes(contribution.contributionId)) throw new Error('Duplicate contribution ID');
  const contentFingerprint = researchContentFingerprint(contribution);
  if (knownContent.includes(contentFingerprint)) throw new Error('Duplicate contribution content');
  const sourceIds = new Set(dataset.sources.map(item => item.id));
  const submittedSources = new Set<string>();
  for (const source of contribution.sources) {
    if (submittedSources.has(source.id) || (!stale && sourceIds.has(source.id))) throw new Error('Duplicate source ID');
    submittedSources.add(source.id);
    sourceIds.add(source.id);
    const url = new URL(source.url); if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Unsafe source URL');
  }
  const evidenceIds = new Set(dataset.evidence.map(item => item.id));
  const permittedEvidence = new Set(incident ? [...incident.evidenceIds, ...incident.parties.flatMap(p => p.evidenceIds), ...incident.claims.flatMap(c => c.evidenceIds), ...incident.geographies.flatMap(g => g.evidenceIds), ...incident.impacts.flatMap(i => i.evidenceIds)] : []);
  const submittedEvidence = new Set<string>();
  for (const evidence of contribution.evidence) {
    if (submittedEvidence.has(evidence.id) || (!stale && evidenceIds.has(evidence.id))) throw new Error('Duplicate evidence ID');
    if (!stale && !sourceIds.has(evidence.sourceId)) throw new Error('Unknown evidence source');
    submittedEvidence.add(evidence.id);
    const url = new URL(evidence.url); if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Unsafe evidence URL');
    if (evidence.published) DateRangeSchema.parse(evidence.published);
    if (Date.parse(evidence.observedAt) > Date.parse(contribution.researchedAt)) throw new Error('Evidence observed after research');
    evidenceIds.add(evidence.id);
    permittedEvidence.add(evidence.id);
  }
  const observationIds = new Set<string>();
  for (const item of contribution.observations) {
    if (observationIds.has(item.id)) throw new Error('Duplicate observation ID');
    observationIds.add(item.id);
    if (!stale && item.evidenceIds.some(id => !evidenceIds.has(id) || !permittedEvidence.has(id))) throw new Error('Unknown or unrelated observation evidence');
    if (new Set(item.evidenceIds).size !== item.evidenceIds.length) throw new Error('Duplicate observation evidence');
    if (item.field === 'disclosure' || item.field === 'occurrence' || item.field === 'detection') DateRangeSchema.parse(item.value);
    if (item.field === 'impact') ImpactSchema.parse({ ...item.value, evidenceIds: item.evidenceIds });
  }
  if (contribution.outcome === 'no_material_found' && (contribution.observations.length || contribution.questionsResolved.length)) throw new Error('Unsuccessful search cannot assert observations or resolutions');
  return { contributionId: contribution.contributionId, contentFingerprint, taskId: contribution.taskId, incidentId: contribution.incidentId, stale, observations: contribution.observations.length, status: 'maintainer_review_required' as const, publication: 'not_authorised' as const };
}
import { createHash } from 'node:crypto';
