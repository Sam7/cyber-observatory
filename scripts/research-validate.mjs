import { readdir, lstat, readFile } from 'node:fs/promises';
import { reviewSubmission } from '../ingestion/research/submission.ts';
import { fingerprintDataset } from '../ingestion/publication/eligibility.ts';
import { buildResearchQueue } from '../ingestion/research/queue.ts';
import { verifyResearchGeneration } from '../ingestion/research/queue-validation.ts';
import { researchReport } from '../ingestion/research/report.ts';

async function readSubmission(path) {
  const info = await lstat(path);
  if (!info.isFile() || info.size > 100_000) throw new Error(`Invalid research file: ${path}`);
  return JSON.parse(await readFile(path, 'utf8'));
}

try {
  const dataset = JSON.parse(await readFile('data/review/canonical-draft.json', 'utf8'));
  const queue = JSON.parse(await readFile('data/generated/research-queue.json', 'utf8'));
  if (queue.baseSnapshot !== fingerprintDataset(dataset) || !Array.isArray(queue.tasks)) throw new Error('Research queue is stale or invalid; regenerate it');
  const taskIds = dataset.incidents.map(incident => `research-${incident.id}`);
  const known = []; const content = []; const results = []; const attempts = []; const contributions = [];
  for (const dir of ['data/research/contributions', 'data/research/attempts']) {
    const entries = (await readdir(dir)).filter(name => name.endsWith('.json')).sort();
    if (entries.length > 1000) throw new Error('Too many research files');
    for (const name of entries) {
      const path = `${dir}/${name}`;
      const input = await readSubmission(path);
      if (dir.endsWith('/attempts') && input.outcome !== 'no_material_found') throw new Error(`Attempt contains proposed facts: ${path}`);
      if (dir.endsWith('/contributions') && input.outcome === 'no_material_found') throw new Error(`Unsuccessful search belongs in attempts: ${path}`);
      if (dir.endsWith('/attempts')) attempts.push(input);
      else contributions.push(input);
      const result = reviewSubmission(input, dataset, taskIds, known, content);
      known.push(result.contributionId); content.push(result.contentFingerprint); results.push({ path, ...result });
    }
  }
  const expected = buildResearchQueue(dataset, queue.asOf, attempts, contributions);
  const contexts = [];
  for (const context of expected.contexts) {
    const path = `data/generated/research-context/${context.taskId}.json`; const info = await lstat(path);
    if (!info.isFile() || info.isSymbolicLink() || info.size > 2_000_000) throw new Error(`Invalid research context: ${path}`);
    contexts.push(JSON.parse(await readFile(path, 'utf8')));
  }
  verifyResearchGeneration(dataset, queue.asOf, attempts, queue, contexts, contributions);
  const paths = process.argv.slice(2);
  if (paths.length) {
    const proposed = [];
    const now = Date.now();
    for (const path of paths) {
      const input = await readSubmission(path);
      const result = reviewSubmission(input, dataset, taskIds, known, content);
      if (result.stale) throw new Error(`${path}: baseSnapshot differs from the current queue. Re-check the current packet or candidate intake before resubmitting.`);
      if (Date.parse(input.researchedAt) > now) throw new Error(`${path}: research timestamp is in the future`);
      known.push(result.contributionId);
      content.push(result.contentFingerprint);
      const directory = input.outcome === 'no_material_found' ? 'data/research/attempts' : 'data/research/contributions';
      proposed.push({ path, directory, ...result });
    }
    console.log(JSON.stringify({ checked: proposed.length, proposed, publication: 'not_authorised' }, null, 2));
  } else {
    console.log(JSON.stringify({ checked: results.length, results, summary: researchReport(dataset, expected, results), publication: 'not_authorised' }, null, 2));
    if (results.some(result => result.stale)) console.error('Historical stale contributions remain held for re-review; they do not authorize publication');
  }
} catch (error) { console.error(`Research validation failed: ${error instanceof Error ? error.message : String(error)}`); process.exitCode = 1; }
