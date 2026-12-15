import { readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { OfficialNoticesSchema } from '../src/domain/official-notices.ts';
import { collectOfficialNotices } from '../ingestion/sources/official-notices.ts';

const path = 'public/data/source-leads.json';
const seed = OfficialNoticesSchema.parse(JSON.parse(await readFile(path, 'utf8')));
const result = await collectOfficialNotices(seed, new Date().toISOString());
const body = JSON.stringify(result, null, 2) + '\n';
const staged = path + '.' + randomUUID() + '.tmp';
try {
  await writeFile(staged, body, { flag: 'wx' });
  await rename(staged, path);
} finally {
  await unlink(staged).catch(error => { if (error.code !== 'ENOENT') throw error; });
}
console.log(JSON.stringify(result.sources.map(({ id, status, checkedAt, lastSuccess, records }) => ({ id, status, checkedAt, lastSuccess, records: records.length }))));
if (result.sources.some(source => source.status === 'error')) process.exitCode = 1;
