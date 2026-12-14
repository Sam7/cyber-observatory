import { z } from 'zod';
import { fetchSource, type FetchPolicy } from '../http/fetch.ts';

const label = z.object({ value: z.string() });
const searchResponse = z.object({ search: z.array(z.object({
  id: z.string().regex(/^Q[1-9][0-9]*$/),
  label: z.string().optional(),
  description: z.string().optional(),
})) });
const statement = z.object({ rank: z.string().optional(), mainsnak: z.object({
  datavalue: z.object({ value: z.unknown() }).optional(),
}) });
const entityResponse = z.object({ entities: z.record(z.string(), z.object({
  labels: z.record(z.string(), label).optional(),
  claims: z.record(z.string(), z.array(statement)).optional(),
})) });
const commonsResponse = z.object({ query: z.object({ pages: z.array(z.object({
  title: z.string(),
  imageinfo: z.array(z.object({
    url: z.string(), descriptionurl: z.string(), mime: z.string(),
    sha1: z.string(), size: z.number(), timestamp: z.string(),
    extmetadata: z.record(z.string(), z.object({ value: z.string() })).optional(),
  })).optional(),
})) }) });

export type OrganisationInput = { id: string; name: string; aliases?: string[] };
export type JsonReader = (url: string, policy: FetchPolicy) => Promise<unknown>;
const readJson: JsonReader = async (url, policy) => {
  const result = await fetchSource(url, policy);
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(result.body));
};
const policy = (host: string): FetchPolicy => ({
  allowedHosts: [host], maxBytes: 2_000_000, timeoutMs: 10_000,
  maxRedirects: 0, maxRetries: 1, allowedContentTypes: ['application/json'],
});
function api(host: string, params: Record<string, string>) {
  return 'https://' + host + '/w/api.php?' + new URLSearchParams({ format: 'json', ...params });
}
const wiki = 'www.wikidata.org';
const commons = 'commons.wikimedia.org';
export function normaliseName(name: string) {
  return name.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLowerCase();
}
function values(claims: z.infer<typeof statement>[] = []) {
  return [...new Set(claims.filter(s => s.rank !== 'deprecated')
    .map(s => s.mainsnak.datavalue?.value)
    .filter((v): v is string => typeof v === 'string' && v.length > 0))].sort();
}

/** Discovery only: neither name matches nor licence metadata constitute approval. */
export async function discoverWikimedia(org: OrganisationInput, read: JsonReader = readJson) {
  const names = [...new Set([org.name, ...(org.aliases ?? [])].map(s => s.trim()).filter(Boolean))].slice(0, 3);
  const matches = new Map<string, z.infer<typeof searchResponse>['search'][number]>();
  for (const name of names) {
    const response = searchResponse.parse(await read(api(wiki, {
      action: 'wbsearchentities', search: name, language: 'en', type: 'item', limit: '5',
    }), policy(wiki)));
    for (const match of response.search) matches.set(match.id, match);
  }
  const ids = [...matches.keys()].sort();
  if (!ids.length) return [];
  const entities = entityResponse.parse(await read(api(wiki, {
    action: 'wbgetentities', ids: ids.join('|'), props: 'labels|claims', languages: 'en',
  }), policy(wiki))).entities;
  const candidates = [];
  for (const id of ids) {
    const entity = entities[id];
    if (!entity) continue;
    const claims = entity.claims ?? {};
    const logos = [];
    for (const filename of values(claims.P154).slice(0, 2)) {
      // Prevent a statement from expanding the requested title list.
      if (filename.includes('|') || Array.from(filename).some(character => character.charCodeAt(0) < 32)) continue;
      const result = commonsResponse.parse(await read(api(commons, {
        action: 'query', formatversion: '2', titles: 'File:' + filename,
        prop: 'imageinfo', iiprop: 'url|mime|size|sha1|timestamp|extmetadata',
      }), policy(commons)));
      for (const page of result.query.pages) {
        for (const info of page.imageinfo ?? []) {
          logos.push({ title: page.title, sourceUrl: info.descriptionurl, assetUrl: info.url,
            mime: info.mime, bytes: info.size, sourceSha1: info.sha1, revision: info.timestamp,
            licence: info.extmetadata?.LicenseShortName?.value ?? null,
            licenceUrl: info.extmetadata?.LicenseUrl?.value ?? null,
            artist: info.extmetadata?.Artist?.value ?? null });
        }
      }
    }
    const name = entity.labels?.en?.value ?? matches.get(id)?.label ?? '';
    candidates.push({ wikidataId: id, name, description: matches.get(id)?.description ?? '',
      exactName: names.some(n => normaliseName(n) === normaliseName(name)),
      websites: values(claims.P856), logos });
  }
  return candidates;
}
