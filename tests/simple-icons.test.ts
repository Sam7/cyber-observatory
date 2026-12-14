import { describe, expect, it } from 'vitest';
import { buildSimpleIconsIndex, SIMPLE_ICONS_REVISION } from '../ingestion/organisations/simple-icons.ts';

describe('pinned Simple Icons catalogue', () => {
  const entries = [
    { title: 'Example', source: 'https://example.com', aliases: { aka: ['Example Brand'] } },
    { title: 'Other', source: 'https://other.example', aliases: { aka: ['Example Brand'] }, license: { type: 'CC0-1.0' } },
  ];
  it('preserves ambiguous aliases and missing rights metadata', () => {
    const find = buildSimpleIconsIndex(entries);
    const matches = find({ id: 'x', name: 'Example Brand', aliases: ['Example'] });
    expect(matches.map(m => m.name)).toEqual(['Example', 'Other']);
    expect(matches[0].matchedNames).toEqual(['example', 'example brand']);
    expect(matches[0].declaredLicence).toBeNull();
    expect(matches[1].declaredLicence).toBe('CC0-1.0');
    expect(matches[0].revision).toBe(SIMPLE_ICONS_REVISION);
  });
  it('does not strip legal suffixes or match substrings', () => {
    const find = buildSimpleIconsIndex(entries);
    expect(find({ id: 'x', name: 'Example Ltd' })).toEqual([]);
    expect(find({ id: 'x', name: 'Exam' })).toEqual([]);
  });
  it('rejects malformed catalogues', () => {
    expect(() => buildSimpleIconsIndex([{ title: 'Example' }])).toThrow();
  });
});
