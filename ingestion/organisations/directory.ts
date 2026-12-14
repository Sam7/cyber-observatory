import { OrganisationSchema } from '../../src/domain/schema.ts';
import { normaliseName } from './candidates.ts';
import { z } from 'zod';

type Organisation = z.infer<typeof OrganisationSchema>;
export type DirectoryInput = { source: string; organisations: unknown };

/** A read-only projection, not a new authority or a merge decision. */
export function buildOrganisationDirectory(inputs: DirectoryInput[]) {
  const records = new Map<string, { organisation: Organisation; sources: Set<string>; names: Set<string> }>();
  for (const input of inputs) {
    for (const organisation of z.array(OrganisationSchema).parse(input.organisations)) {
      const existing = records.get(organisation.id);
      if (existing) {
        existing.sources.add(input.source);
        for (const name of [organisation.name, ...organisation.aliases]) existing.names.add(name);
      } else {
        records.set(organisation.id, { organisation, sources: new Set([input.source]),
          names: new Set([organisation.name, ...organisation.aliases]) });
      }
    }
  }
  const organisations = [...records.values()].map(({ organisation, sources, names }) => ({
    id: organisation.id, name: organisation.name,
    aliases: [...names].filter(name => name !== organisation.name).sort(),
    sources: [...sources].sort(),
  })).sort((a, b) => a.id.localeCompare(b.id));
  const index = new Map<string, Set<string>>();
  for (const org of organisations) {
    for (const name of [org.name, ...org.aliases]) {
      const key = normaliseName(name);
      const ids = index.get(key) ?? new Set<string>();
      ids.add(org.id);
      index.set(key, ids);
    }
  }
  const ambiguousNames = [...index.entries()].filter(([, ids]) => ids.size > 1)
    .map(([name, ids]) => ({ name, organisationIds: [...ids].sort() }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return { schemaVersion: 1 as const, organisations, ambiguousNames };
}

export function findOrganisation(directory: ReturnType<typeof buildOrganisationDirectory>, name: string) {
  const key = normaliseName(name);
  return directory.organisations.filter(org => [org.name, ...org.aliases].some(n => normaliseName(n) === key));
}
