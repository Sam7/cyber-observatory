import { latestDatedEvidence, materialDevelopments } from './publication.ts';
import type { PublishedIndex } from './published-snapshot.ts';
import type { CanonicalDataset } from './schema.ts';

export function projectIncidentIndex(dataset: CanonicalDataset): PublishedIndex {
  const organisations = new Map(dataset.organisations.map(item => [item.id, item.name]));
  const evidence = new Map(dataset.evidence.map(item => [item.id, item]));
  const sources = new Map(dataset.sources.map(item => [item.id, item.name]));
  const incidents = [...dataset.incidents].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  return { schemaVersion: 1, incidents: incidents.map(item => {
    const developments = materialDevelopments(item.claims, evidence, sources);
    return {
      id: item.id,
      disclosure: item.disclosure,
      latestEvidence: latestDatedEvidence(item.evidenceIds, evidence, sources),
      latestDevelopment: developments[0],
      developments,
      organisations: item.parties.map(party => ({ id: party.organisationId, name: organisations.get(party.organisationId)!, role: party.role, sector: party.sector?.category })),
      geographies: item.geographies.map(({ role, country, region }) => ({ role, country, region })),
    };
  }) };
}
