import { readdir, lstat, readFile } from 'node:fs/promises';
import { reviewResearch } from '../ingestion/research/review.ts';
import { fingerprintDataset } from '../ingestion/publication/eligibility.ts';
try {
  const dataset = JSON.parse(await readFile('data/review/canonical-draft.json', 'utf8'));
  const queue = JSON.parse(await readFile('data/generated/research-queue.json', 'utf8'));
  if (queue.baseSnapshot !== fingerprintDataset(dataset) || !Array.isArray(queue.tasks)) throw new Error('Research queue is stale or invalid; regenerate it');
  const taskIds = dataset.incidents.map(incident => `research-${incident.id}`);
  const known = []; const content = []; const results = [];
  for (const dir of ['data/research/contributions', 'data/research/attempts']) {
    const entries = (await readdir(dir)).filter(name => name.endsWith('.json')).sort();
    if (entries.length > 1000) throw new Error('Too many research files');
    for (const name of entries) {
      const path = `${dir}/${name}`; const info = await lstat(path);
      if (!info.isFile() || info.isSymbolicLink() || info.size > 100_000) throw new Error(`Invalid research file: ${path}`);
      const input = JSON.parse(await readFile(path, 'utf8'));
      if (dir.endsWith('/attempts') && input.outcome !== 'no_material_found') throw new Error(`Attempt contains proposed facts: ${path}`);
      const result = reviewResearch(input, dataset, taskIds, known, content);
      known.push(result.contributionId); content.push(result.contentFingerprint); results.push({ path, ...result });
    }
  }
  console.log(JSON.stringify({ checked: results.length, results, publication: 'not_authorised' }, null, 2));
  if (results.some(result => result.stale)) { console.error('Stale contributions require re-review'); process.exitCode = 1; }
} catch (error) { console.error(`Research validation failed: ${error instanceof Error ? error.message : String(error)}`); process.exitCode = 1; }
