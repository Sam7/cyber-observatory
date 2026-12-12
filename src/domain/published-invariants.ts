import { CanonicalDatasetSchema } from './schema.ts';
import type { PublishedDetails, PublishedIndex } from '../data/publication.ts';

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
}
