import { describe, expect, it, vi } from 'vitest';
import { discoverWikimedia, normaliseName } from '../ingestion/organisations/logo-discovery.ts';

describe('organisation logo discovery', () => {
  it('normalises whitespace and case without removing legal suffixes', () => {
    expect(normaliseName('  Example   Ltd ')).toBe('example ltd');
    expect(normaliseName('Example Ltd')).not.toBe(normaliseName('Example'));
  });
  it('keeps competing identities and licence metadata as candidates only', async () => {
    const read = vi.fn(async (url: string) => {
      const action = new URL(url).searchParams.get('action');
      if (action === 'wbsearchentities') return { search: [{ id: 'Q1', label: 'Example' }, { id: 'Q2', label: 'Example' }] };
      if (action === 'wbgetentities') return { entities: {
        Q1: { labels: { en: { value: 'Example' } }, claims: { P154: [
          { rank: 'normal', mainsnak: { datavalue: { value: 'Example.svg' } } },
          { rank: 'deprecated', mainsnak: { datavalue: { value: 'Old.svg' } } },
        ] } }, Q2: { labels: { en: { value: 'Example' } } },
      } };
      return { query: { pages: [{ title: 'File:Example.svg', imageinfo: [{
        url: 'https://upload.wikimedia.org/example.svg', descriptionurl: 'https://commons.wikimedia.org/wiki/File:Example.svg',
        mime: 'image/svg+xml', size: 100, sha1: 'abc', timestamp: '2026-01-01T00:00:00Z',
        extmetadata: { LicenseShortName: { value: 'CC BY 4.0' } },
      }] }] } };
    });
    const result = await discoverWikimedia({ id: 'example', name: 'Example' }, read);
    expect(result.map(c => c.wikidataId)).toEqual(['Q1', 'Q2']);
    expect(result[0].logos[0].licence).toBe('CC BY 4.0');
    expect(result[1].logos).toEqual([]);
    expect(read).toHaveBeenCalledTimes(3);
  });
  it('returns no candidates for an empty search', async () => {
    const read = vi.fn(async () => ({ search: [] }));
    expect(await discoverWikimedia({ id: 'missing', name: 'Missing' }, read)).toEqual([]);
    expect(read).toHaveBeenCalledTimes(1);
  });
  it('rejects malformed responses', async () => {
    await expect(discoverWikimedia({ id: 'bad', name: 'Bad' }, async () => ({ search: [{ id: 'invalid' }] }))).rejects.toThrow();
  });
});
