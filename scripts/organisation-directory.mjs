import { readFile, writeFile } from 'node:fs/promises';
import { CanonicalDatasetSchema } from '../src/domain/schema.ts';
import { PublishedManifestSchema, PublishedIndexSchema } from '../src/domain/published-snapshot.ts';
import { buildOrganisationDirectory } from '../ingestion/organisations/directory.ts';

const root = new URL('../', import.meta.url);
const read = async path => JSON.parse(await readFile(new URL(path, root), 'utf8'));
const draft = CanonicalDatasetSchema.parse(await read('data/review/canonical-draft.json'));
const manifest = PublishedManifestSchema.parse(await read('public/data/manifest.json'));
const index = PublishedIndexSchema.parse(await read('public/data/' + manifest.assets.index));
const published = index.incidents.flatMap(incident => incident.organisations.map(org => ({
  id: org.id, name: org.name, aliases: [],
})));
const directory = buildOrganisationDirectory([
  { source: 'published', organisations: published },
  { source: 'canonical-draft', organisations: draft.organisations },
]);
const output = JSON.stringify(directory, null, 2) + '\n';
const destination = new URL('data/generated/organisation-directory.json', root);
const args = process.argv.slice(2);
if (args.length === 0) process.stdout.write(output);
else if (args.length === 1 && args[0] === '--write') await writeFile(destination, output);
else if (args.length === 1 && args[0] === '--check') {
  if (await readFile(destination, 'utf8') !== output) throw new Error('Organisation directory is stale; regenerate with --write');
} else throw new Error('Usage: node scripts/organisation-directory.mjs [--write|--check]');
