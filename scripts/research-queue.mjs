import { readFile, readdir, lstat } from 'node:fs/promises';
import { buildResearchQueue } from '../ingestion/research/queue.ts';
import { writeResearchQueue } from '../ingestion/research/queue-writer.ts';
const args = process.argv.slice(2);
const today = new Date().toISOString().slice(0, 10);
if (args.length && (args.length !== 2 || args[0] !== '--as-of')) { console.error('Usage: npm run research:queue [-- --as-of YYYY-MM-DD]'); process.exitCode = 2; }
else try {
  const queue = await writeResearchQueue('data/generated', async () => {
  const draft = JSON.parse(await readFile('data/review/canonical-draft.json', 'utf8'));
  const load = async dir => {
  const files = (await readdir(dir)).filter(name => name.endsWith('.json')).sort();
  if (files.length > 1000) throw new Error('Too many research files');
  const records = [];
  for (const name of files) {
    const path = `${dir}/${name}`; const info = await lstat(path);
    if (!info.isFile() || info.isSymbolicLink() || info.size > 100_000) throw new Error('Invalid attempt file');
    records.push(JSON.parse(await readFile(path, 'utf8')));
  }
  return records;
  };
  return buildResearchQueue(draft, args[1] ?? today, await load('data/research/attempts'), await load('data/research/contributions'));
  });
  console.log(`Generated ${queue.totalTasks} review-only contexts and ${queue.tasks.length} due tasks; no public data changed.`);
} catch (error) { console.error(`Research queue failed: ${error instanceof Error ? error.message : String(error)}`); process.exitCode = 1; }
