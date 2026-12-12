import { readFile, readdir, lstat } from 'node:fs/promises';
import { validateResearchPullRequest } from '../ingestion/research/pr-validation.ts';
import { fingerprintDataset } from '../ingestion/publication/eligibility.ts';
import { reviewSubmission } from '../ingestion/research/submission.ts';
try {
  const [base, head] = process.argv.slice(2);
  const dataset = JSON.parse(await readFile('data/review/canonical-draft.json', 'utf8'));
  const queue = JSON.parse(await readFile('data/generated/research-queue.json', 'utf8'));
  if (queue.baseSnapshot !== fingerprintDataset(dataset) || typeof queue.asOf !== 'string') throw new Error('Trusted base research queue is stale or invalid');
  const taskIds = dataset.incidents.map(item => `research-${item.id}`); const existingIds = [];
  const existingContent = [];
  for (const dir of ['data/research/contributions', 'data/research/attempts']) {
    const names = (await readdir(dir)).filter(name => name.endsWith('.json')).sort();
    if (names.length > 1000) throw new Error('Too many existing research files');
    for (const name of names) {
      const path = `${dir}/${name}`; const info = await lstat(path);
      if (!info.isFile() || info.isSymbolicLink() || info.size > 100_000) throw new Error('Invalid existing research file');
      const data = JSON.parse(await readFile(path, 'utf8'));
      const result = reviewSubmission(data, dataset, taskIds, existingIds, existingContent);
      existingIds.push(result.contributionId);
      existingContent.push(result.contentFingerprint);
    }
  }
  console.log(JSON.stringify(validateResearchPullRequest(process.cwd(), base, head, dataset, taskIds, existingIds, existingContent, { queueAsOf: queue.asOf }), null, 2));
} catch (error) {
  console.error(`Research PR validation failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
