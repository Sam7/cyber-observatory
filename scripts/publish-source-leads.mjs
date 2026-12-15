import { readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { OfficialNoticesSchema } from '../src/domain/official-notices.ts';
import { collectOfficialNotices } from '../ingestion/sources/official-notices.ts';
import { openNoticeStore } from './notice-store.mjs';

const path = 'public/data/source-leads.json';
const seed = OfficialNoticesSchema.parse(JSON.parse(await readFile(path, 'utf8')));
const store = process.argv.includes('--r2') ? await openNoticeStore() : null;
try {
  const previous = await store?.load();
  const result = await collectOfficialNotices(previous?.feed ?? seed, new Date().toISOString());
  const body = JSON.stringify(result, null, 2) + '\n';
  await store?.publish(body, previous?.etag);
  const staged = path + '.' + randomUUID() + '.tmp';
  try {
    await writeFile(staged, body, { flag: 'wx' });
    await rename(staged, path);
  } finally {
    await unlink(staged).catch(error => { if (error.code !== 'ENOENT') throw error; });
  }
  console.log(JSON.stringify(result.sources.map(({ id, status, checkedAt, lastSuccess, records }) => ({ id, status, checkedAt, lastSuccess, records: records.length }))));
  if (result.sources.some(source => source.status === 'error')) process.exitCode = 1;
} finally {
  await store?.close();
}
