import { readFile, readdir, lstat } from 'node:fs/promises';
import { buildResearchQueue } from '../ingestion/research/queue.ts';
import { writeResearchQueue } from '../ingestion/research/queue-writer.ts';
const args = process.argv.slice(2);
if (args.length !== 2 || args[0] !== '--as-of') { console.error('Usage: npm run research:queue -- --as-of YYYY-MM-DD'); process.exitCode = 2; }
else try {
  const queue = await writeResearchQueue('data/generated', async () => {
  const draft = JSON.parse(await readFile('data/review/canonical-draft.json', 'utf8'));
  const attemptDir = 'data/research/attempts';
  const files = (await readdir(attemptDir)).filter(name => name.endsWith('.json')).sort();
  if (files.length > 1000) throw new Error('Too many attempt files');
  const attempts = [];
  for (const name of files) {
    const path = `${attemptDir}/${name}`; const info = await lstat(path);
    if (!info.isFile() || info.isSymbolicLink() || info.size > 100_000) throw new Error('Invalid attempt file');
    attempts.push(JSON.parse(await readFile(path, 'utf8')));
  }
  return buildResearchQueue(draft, args[1], attempts);
  });
  console.log(`Generated ${queue.tasks.length} review-only research contexts; no public data changed.`);
} catch (error) { console.error(`Research queue failed: ${error instanceof Error ? error.message : String(error)}`); process.exitCode = 1; }
