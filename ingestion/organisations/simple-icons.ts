import { z } from 'zod';
import { fetchSource } from '../http/fetch.ts';
import { normaliseName, type CatalogueCandidate, type OrganisationInput } from './candidates.ts';

export const SIMPLE_ICONS_REVISION = '5a24a8d9a23d62363d58df84e54682efb53eaa7c';
const cataloguePath = 'data/simple-icons.json';
const catalogueUrl = 'https://github.com/simple-icons/simple-icons/blob/' + SIMPLE_ICONS_REVISION + '/' + cataloguePath;
const rawUrl = 'https://raw.githubusercontent.com/simple-icons/simple-icons/' + SIMPLE_ICONS_REVISION + '/' + cataloguePath;
const schema = z.array(z.object({
  title: z.string().min(1),
  source: z.string(),
  aliases: z.object({ aka: z.array(z.string()).optional() }).optional(),
  license: z.object({ type: z.string() }).optional(),
  guidelines: z.string().optional(),
})).max(20000);

/** Parse once per run. Exact names only; preserve all collisions for review. */
export function buildSimpleIconsIndex(input: unknown) {
  const entries = schema.parse(input);
  const index = new Map<string, Set<number>>();
  entries.forEach((entry, i) => {
    for (const name of [entry.title, ...(entry.aliases?.aka ?? [])]) {
      const key = normaliseName(name);
      if (!key) continue;
      const ids = index.get(key) ?? new Set<number>();
      ids.add(i);
      index.set(key, ids);
    }
  });
  return (org: OrganisationInput): CatalogueCandidate[] => {
    const names = [...new Set([org.name, ...(org.aliases ?? [])].map(normaliseName))].filter(Boolean);
    const matches = new Map<number, string[]>();
    for (const name of names) {
      for (const i of index.get(name) ?? []) {
        const matched = matches.get(i) ?? [];
        matched.push(name);
        matches.set(i, matched);
      }
    }
    return [...matches.entries()].sort(([a], [b]) => a - b).map(([i, matchedNames]) => {
      const entry = entries[i];
      return { provider: 'simple-icons', name: entry.title, matchedNames: matchedNames.sort(),
        revision: SIMPLE_ICONS_REVISION, catalogueUrl, upstreamSource: entry.source,
        declaredLicence: entry.license?.type ?? null, guidelines: entry.guidelines ?? null };
    });
  };
}

export async function loadSimpleIconsIndex() {
  const result = await fetchSource(rawUrl, {
    allowedHosts: ['raw.githubusercontent.com'], maxBytes: 2_000_000,
    timeoutMs: 15000, maxRedirects: 0, maxRetries: 1,
    allowedContentTypes: ['text/plain', 'application/json'],
  });
  return buildSimpleIconsIndex(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(result.body)));
}
