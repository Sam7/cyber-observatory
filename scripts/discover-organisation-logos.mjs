import { readFile } from 'node:fs/promises';
import { PublishedManifestSchema, PublishedIndexSchema } from '../src/domain/published-snapshot.ts';
import { discoverWikimedia } from '../ingestion/organisations/logo-discovery.ts';

const args = process.argv.slice(2);
if (args.length > 1 || (args.length && !/^--limit=[1-9][0-9]*$/.test(args[0]))) {
  throw new Error('Usage: node scripts/discover-organisation-logos.mjs [--limit=10]');
}
const limit = args.length ? Number(args[0].split('=')[1]) : 10;
if (!Number.isSafeInteger(limit) || limit > 25) throw new Error('Limit must be between 1 and 25');
const root = new URL('../public/data/', import.meta.url);
const read = async path => JSON.parse(await readFile(new URL(path, root), 'utf8'));
const manifest = PublishedManifestSchema.parse(await read('manifest.json'));
const index = PublishedIndexSchema.parse(await read(manifest.assets.index));
const organisations = new Map();
for (const incident of index.incidents) {
  for (const org of incident.organisations) {
    const prior = organisations.get(org.id);
    if (prior && prior.name !== org.name) throw new Error('Conflicting organisation names: ' + org.id);
    organisations.set(org.id, { id: org.id, name: org.name });
  }
}
const results = [];
for (const org of [...organisations.values()].sort((a,b) => a.id.localeCompare(b.id)).slice(0, limit)) {
  try {
    const candidates = await discoverWikimedia(org);
    results.push({ ...org, status: 'review_required', candidates });
  } catch (error) {
    results.push({ ...org, status: 'lookup_failed', error: String(error) });
    process.exitCode = 1;
  }
}
console.log(JSON.stringify({ schemaVersion: 1, datasetVersion: manifest.datasetVersion,
  totalOrganisations: organisations.size, attempted: results.length,
  withLogoCandidates: results.filter(r => r.candidates?.some(c => c.logos.length)).length,
  results }, null, 2));
