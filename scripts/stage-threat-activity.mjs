import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { ThreatActivitySchema } from '../src/domain/threat-activity.ts';

const [input, output, execute] = process.argv.slice(2);
if (!input || !output || (execute !== undefined && execute !== '--execute')) {
  throw new Error('Usage: node scripts/stage-threat-activity.mjs <reviewed.json> <staging-directory> [--execute]');
}
// The operator supplies a reviewed projection after agreeing to provider rights and metric definitions.
const file = await stat(input);
if (!file.isFile() || file.size > 2_000_000) throw new Error('Invalid activity projection file');
const release = ThreatActivitySchema.parse(JSON.parse(await readFile(input, 'utf8')));
const body = JSON.stringify(release) + '\n';
const sha256 = createHash('sha256').update(body).digest('hex');
const filename = 'activity-' + sha256 + '.json';
const manifest = JSON.stringify({ version: 1, sha256 }) + '\n';
if (execute) {
  const root = resolve(output);
  await mkdir(root, { recursive: true });
  const asset = join(root, filename);
  try {
    await writeFile(asset, body, { flag: 'wx' });
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    if (await readFile(asset, 'utf8') !== body) throw new Error('Existing activity asset differs from its hash', { cause: error });
  }
  const candidate = join(root, '.manifest-' + randomUUID());
  try {
    await writeFile(candidate, manifest, { flag: 'wx' });
    await rename(candidate, join(root, 'manifest.json'));
  } finally {
    await unlink(candidate).catch(error => { if (error.code !== 'ENOENT') throw error; });
  }
}
console.log(JSON.stringify({ mode: execute ? 'staged' : 'dry-run', filename, updatedAt: release.updatedAt, distributions: release.distributions.length }));
