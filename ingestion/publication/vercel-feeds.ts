import { createHash } from 'node:crypto';
import { get, put } from '@vercel/blob';
import { OfficialNoticesSchema } from '../../src/domain/official-notices.ts';
import { ProjectionManifestSchema } from '../../src/domain/projection-manifest.ts';
import { ThreatActivitySchema } from '../../src/domain/threat-activity.ts';

const limit = 2_000_000;
const blobTimeoutMs = 5_000;
const options = { access: 'private' as const };
const sha = (body: string) => createHash('sha256').update(body).digest('hex');
export const feedTypes = { notices: OfficialNoticesSchema, activity: ThreatActivitySchema };
export type Feed = keyof typeof feedTypes;
type FeedValue<T extends Feed> = ReturnType<typeof feedTypes[T]['parse']>;
const path = (feed: Feed, file: string) => 'observatory/' + feed + '/' + file;
const fileName = (feed: Feed, hash: string) => feed + '-' + hash + '.json';

export interface FeedStore {
  read(key: string): Promise<{ body: string; etag: string } | null>;
  write(key: string, body: string, etag?: string): Promise<void>;
}

export const vercelStore: FeedStore = {
  async read(key) {
    const result = await get(key, { ...options, useCache: false, abortSignal: AbortSignal.timeout(blobTimeoutMs) });
    if (!result) return null;
    if (result.statusCode !== 200 || result.blob.size > limit) throw new Error('Invalid feed object');
    if (result.blob.size < 1) throw new Error('Empty feed object');
    return { body: await new Response(result.stream).text(), etag: result.blob.etag };
  },
  async write(key, body, etag) {
    const controller = new AbortController();
    // The SDK can be sleeping between retries when the request is aborted.
    const deadline = new Promise<never>((_, reject) => {
      controller.signal.addEventListener('abort', () => reject(new Error('Blob write timed out')), { once: true });
    });
    const timer = setTimeout(() => controller.abort(), blobTimeoutMs);
    try {
      await Promise.race([deadline, put(key, body, {
        ...options, abortSignal: controller.signal, contentType: 'application/json',
        addRandomSuffix: false, allowOverwrite: Boolean(etag), ifMatch: etag,
      })]);
    } finally {
      clearTimeout(timer);
    }
  },
};

export async function readFeedAsset(store: FeedStore, feed: Feed, file: string) {
  if (file === 'manifest.json') {
    const raw = await store.read(path(feed, file));
    return raw && { ...raw, value: ProjectionManifestSchema.parse(JSON.parse(raw.body)) };
  }
  const hash = file.slice(feed.length + 1, -5);
  if (!/^[a-f0-9]{64}$/.test(hash) || fileName(feed, hash) !== file) return null;
  const raw = await store.read(path(feed, file));
  if (!raw) return null;
  if (sha(raw.body) !== hash) throw new Error('Feed asset hash mismatch');
  return { ...raw, value: feedTypes[feed].parse(JSON.parse(raw.body)) };
}

export async function loadFeed<T extends Feed>(store: FeedStore, feed: T): Promise<{ etag: string; sha256: string; value: FeedValue<T> } | null> {
  const manifest = await store.read(path(feed, 'manifest.json'));
  if (!manifest) return null;
  const { sha256 } = ProjectionManifestSchema.parse(JSON.parse(manifest.body));
  const asset = await readFeedAsset(store, feed, fileName(feed, sha256));
  if (!asset) throw new Error('Feed asset is missing');
  return { etag: manifest.etag, sha256, value: feedTypes[feed].parse(asset.value) as FeedValue<T> };
}

export async function publishFeed(store: FeedStore, feed: Feed, input: unknown, previous?: { etag: string; sha256: string }) {
  const body = JSON.stringify(feedTypes[feed].parse(input)) + '\n';
  if (Buffer.byteLength(body) > limit) throw new Error('Feed projection exceeds the size limit');
  const sha256 = sha(body);
  if (sha256 === previous?.sha256) return sha256;
  const immutable = path(feed, fileName(feed, sha256));
  try {
    await store.write(immutable, body);
  } catch (error) {
    if ((await store.read(immutable))?.body !== body) throw error;
  }
  await store.write(path(feed, 'manifest.json'), JSON.stringify({ version: 1, sha256 }) + '\n', previous?.etag);
  return sha256;
}
