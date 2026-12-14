import { readFile } from 'node:fs/promises';
import { auditDataset } from '../ingestion/publication/audit.ts';
import { PublishedManifestSchema } from '../src/domain/published-snapshot.ts';
const read = async p => JSON.parse(await readFile(p,'utf8'));
const manifest = PublishedManifestSchema.parse(await read('public/data/manifest.json'));
const assets = Object.fromEntries(await Promise.all(Object.values(manifest.assets).map(async name=>[name,await readFile('public/data/'+name,'utf8')])));
const report = auditDataset(await read('data/review/canonical-draft.json'),manifest,assets,await read('public/data/source-leads.json'),await read('data/resolution/ledger.json'),new Date().toISOString());
console.log(JSON.stringify(report,null,2));
