import { describe, expect, it } from 'vitest';
import { buildOrganisationDirectory, findOrganisation } from '../ingestion/organisations/directory.ts';

describe('organisation directory', () => {
  it('combines references to the same stable ID and preserves published name', () => {
    const directory = buildOrganisationDirectory([
      { source: 'published', organisations: [{ id: 'org-a', name: 'Example', aliases: [] }] },
      { source: 'draft', organisations: [{ id: 'org-a', name: 'Example Ltd', aliases: ['EX'] }] },
    ]);
    expect(directory.organisations).toEqual([{ id: 'org-a', name: 'Example', aliases: ['EX', 'Example Ltd'], sources: ['draft', 'published'] }]);
    expect(findOrganisation(directory, ' example ltd ')).toHaveLength(1);
  });
  it('preserves distinct IDs with overlapping aliases rather than merging them', () => {
    const directory = buildOrganisationDirectory([{ source: 'draft', organisations: [
      { id: 'org-a', name: 'Example Ltd', aliases: ['Example'] },
      { id: 'org-b', name: 'Example BV', aliases: ['Example'] },
    ] }]);
    expect(findOrganisation(directory, 'EXAMPLE')).toHaveLength(2);
    expect(directory.ambiguousNames).toEqual([{ name: 'example', organisationIds: ['org-a', 'org-b'] }]);
  });
  it('rejects malformed organisation records', () => {
    expect(() => buildOrganisationDirectory([{ source: 'draft', organisations: [{ name: 'Example' }] }])).toThrow();
  });
});
