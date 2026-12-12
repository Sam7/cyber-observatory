import { readFile } from 'node:fs/promises';
import { stageLocalReviewBundle } from '../ingestion/sources/local-review.ts';
import { evaluatePublication } from '../ingestion/publication/eligibility.ts';

try {
  const input = JSON.parse(await readFile('data/review/anz-candidates.json', 'utf8'));
  const staged = stageLocalReviewBundle(input);
  const canonicalDraft = JSON.parse(await readFile('data/review/canonical-draft.json', 'utf8'));
  const eligibility = evaluatePublication({ dataset: canonicalDraft, reviews: [] });
  process.stdout.write(`${JSON.stringify({ source: 'local-review', candidates: staged.candidates.length, sourceDocuments: staged.sources.length, stagedObservations: staged.observations.length, canonicalDraft: { incidents: canonicalDraft.incidents.length, eligible: eligibility.eligible.length, held: eligibility.review }, status: 'review_required', publication: 'not authorised' }, null, 2)}\n`);
} catch (error) {
  console.error(`Review staging failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
