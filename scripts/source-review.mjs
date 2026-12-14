import { readFile, writeFile, rename } from 'node:fs/promises';
import { buildSourceReview } from '../ingestion/reconciliation/source-review.ts';
const [feed, dataset, ledger] = await Promise.all(['public/data/source-leads.json', 'data/review/canonical-draft.json', 'data/resolution/ledger.json'].map(async path => JSON.parse(await readFile(path, 'utf8'))));
const result = buildSourceReview(feed, dataset, ledger);
const path = 'data/generated/source-review.json';
await writeFile(path + '.tmp', JSON.stringify(result, null, 2) + '\n');
await rename(path + '.tmp', path);
console.log(JSON.stringify({ leads: result.leads.length, withCandidates: result.leads.filter(item => item.matchReasons.length).length, publication: 'not_authorised' }));
