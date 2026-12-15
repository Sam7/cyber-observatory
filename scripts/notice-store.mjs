import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { OfficialNoticesSchema } from '../src/domain/official-notices.ts';
import { ProjectionManifestSchema } from '../src/domain/projection-manifest.ts';

const run = promisify(execFile);
const digest = data => createHash('sha256').update(data).digest('hex');
const assetKey = hash => 'official-notices/notices-' + hash + '.json';
const manifestKey = 'official-notices/manifest.json';
const maxAssetBytes = 2_000_000;

export async function openNoticeStore() {
  const endpoint = process.env.OBSERVATORY_R2_ENDPOINT ?? '';
  const bucket = process.env.OBSERVATORY_R2_BUCKET ?? '';
  if (!/^https:\/\/[a-f0-9]{32}\.r2\.cloudflarestorage\.com$/.test(endpoint) || !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket)) {
    throw new Error('Configure the public notices R2 endpoint and bucket');
  }
  const directory = await mkdtemp(join(tmpdir(), 'observatory-notices-'));
  const manifest = join(directory, 'manifest.json');
  const asset = join(directory, 'notices.json');

  async function request(operation, args, expectedError) {
    try {
      const { stdout } = await run('aws', ['s3api', operation, '--endpoint-url', endpoint, '--region', 'auto', '--bucket', bucket, '--output', 'json', '--no-cli-pager', ...args], { timeout: 45_000, maxBuffer: 128_000 });
      return JSON.parse(stdout);
    } catch (error) {
      if (expectedError?.test(String(error.stderr))) return null;
      throw new Error('Notices object storage operation failed: ' + operation);
    }
  }

  async function readBounded(path, max) {
    if ((await stat(path)).size > max) throw new Error('Stored notices exceeded the public asset limit');
    return readFile(path);
  }

  return {
    async load() {
      const current = await request('get-object', ['--key', manifestKey, '--range', 'bytes=0-10000', manifest], /\(NoSuchKey\)|\(404\)/);
      if (!current) return null;
      if (!/^"[^"]+"$/.test(current.ETag)) throw new Error('Notices manifest has no valid ETag');
      const { sha256 } = ProjectionManifestSchema.parse(JSON.parse(await readBounded(manifest, 10_000)));
      await request('get-object', ['--key', assetKey(sha256), '--range', 'bytes=0-' + maxAssetBytes, asset]);
      const bytes = await readBounded(asset, maxAssetBytes);
      if (digest(bytes) !== sha256) throw new Error('Stored notices asset hash mismatch');
      return { feed: OfficialNoticesSchema.parse(JSON.parse(bytes)), etag: current.ETag };
    },
    async publish(body, etag) {
      OfficialNoticesSchema.parse(JSON.parse(body));
      if (Buffer.byteLength(body) > maxAssetBytes) throw new Error('Notices asset exceeds the public size limit');
      const sha256 = digest(body);
      await writeFile(asset, body);
      const put = (key, file, cache, condition, expectedError) => request('put-object',
        ['--key', key, '--body', file, '--content-type', 'application/json', '--cache-control', cache, ...condition], expectedError);
      const uploaded = await put(assetKey(sha256), asset, 'public, max-age=31536000, immutable', ['--if-none-match', '*'], /\(PreconditionFailed\)|\(412\)/);
      if (!uploaded) {
        await request('get-object', ['--key', assetKey(sha256), '--range', 'bytes=0-' + maxAssetBytes, asset]);
        if (digest(await readBounded(asset, maxAssetBytes)) !== sha256) throw new Error('Existing immutable notices asset is corrupt');
      }
      await writeFile(manifest, JSON.stringify({ version: 1, sha256 }) + '\n');
      await put(manifestKey, manifest, 'public, max-age=60, must-revalidate', etag ? ['--if-match', etag] : ['--if-none-match', '*']);
    },
    close: () => rm(directory, { recursive: true, force: true }),
  };
}
