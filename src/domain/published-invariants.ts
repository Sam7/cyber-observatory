import { CanonicalDatasetSchema } from './schema.ts';
import { latestDatedEvidence, materialDevelopments } from './publication.ts';
import type { PublishedDetails, PublishedIndex } from './published-snapshot.ts';

/** Check identities visible in the compact index before displaying them. */
export function publishedOrganisations(index: PublishedIndex): { id: string; name: string; aliases: string[] }[] {
  const names = new Map<string, string>();
  for (const incident of index.incidents) for (const organisation of incident.organisations) {
    const name = names.get(organisation.id);
    if (name !== undefined && name !== organisation.name) throw new Error('Conflicting organisation names in index');
    names.set(organisation.id, organisation.name);
  }
  return [...names].map(([id, name]) => ({ id, name, aliases: [] }));
}

/** Validate relationships retained by the projection; original aliases are unavailable. */
export function validatePublishedRelationships(index: PublishedIndex, details: PublishedDetails): void {
  CanonicalDatasetSchema.parse({
    schemaVersion: 1, sources: details.sources, evidence: details.evidence,
    organisations: publishedOrganisations(index), incidents: details.incidents,
  });
  const incidents = new Map(details.incidents.map(item => [item.id, item]));
  const evidence = new Map(details.evidence.map(item => [item.id, item]));
  const sourceNames = new Map(details.sources.map(item => [item.id, item.name]));
  for (const summary of index.incidents) {
    const incident = incidents.get(summary.id);
    if (!incident) continue;
    if (summary.latestEvidence && JSON.stringify(summary.latestEvidence) !== JSON.stringify(latestDatedEvidence(incident.evidenceIds, evidence, sourceNames))) throw new Error('Snapshot evidence summary disagrees with details');
    const developments = materialDevelopments(incident.claims, evidence, sourceNames);
    if (summary.latestDevelopment && JSON.stringify(summary.latestDevelopment) !== JSON.stringify(developments[0])) throw new Error('Snapshot material development disagrees with details');
    if (summary.developments && JSON.stringify(summary.developments) !== JSON.stringify(developments)) throw new Error('Snapshot development timeline disagrees with details');
  }
}
