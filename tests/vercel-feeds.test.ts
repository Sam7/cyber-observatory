import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { loadFeed, publishFeed, readFeedAsset, type FeedStore } from '../ingestion/publication/vercel-feeds';
import { collectCountryActivity } from '../ingestion/telemetry/country-activity';
import { GET as refresh } from '../api/refresh-feeds';

function memoryStore(): FeedStore {
  const objects = new Map<string, { body: string; etag: string }>();
  let version = 0;
  return {
    read: async key => objects.get(key) ?? null,
    write: async (key, body, etag) => {
      if (objects.get(key)?.etag !== etag) throw new Error('Conflict');
      objects.set(key, { body, etag: String(++version) });
    },
  };
}

it('publishes an immutable feed before swapping the manifest and rejects a stale writer', async () => {
  const store = memoryStore();
  const feed = { version: 1, sources: [{
    id: 'nz-ncsc-news', status: 'ok', checkedAt: '2026-12-15T00:00:00Z', lastSuccess: '2026-12-15T00:00:00Z', records: [],
  }] };
  const hash = await publishFeed(store, 'notices', feed);
  const current = await loadFeed(store, 'notices');
  expect(current).toMatchObject({ value: feed, sha256: hash });
  const degraded = { ...feed, sources: [{ ...feed.sources[0], status: 'error', checkedAt: '2026-12-16T00:00:00Z' }] };
  const second = await publishFeed(store, 'notices', degraded, current!);
  expect(await loadFeed(store, 'notices')).toMatchObject({ value: degraded, sha256: second });
  expect((await readFeedAsset(store, 'notices', 'notices-' + hash + '.json'))?.value).toEqual(feed);
  await expect(publishFeed(store, 'notices', { ...degraded, sources: [{ ...degraded.sources[0], checkedAt: '2026-12-17T00:00:00Z' }] }, current!)).rejects.toThrow('Conflict');
  expect((await loadFeed(store, 'notices'))?.sha256).toBe(second);
  expect(await readFeedAsset(store, 'notices', '../manifest.json')).toBeNull();
});

it('retains an exact closed UTC target window and rejects incomplete provider coverage', async () => {
  const now = new Date('2026-12-15T18:00:00Z');
  const reply = (endTime: string): typeof fetch => async () => Response.json({
    success: true, result: {
      meta: { normalization: 'PERCENTAGE', dateRange: [{ startTime: '2026-12-08T00:00:00Z', endTime }] },
      top_0: [{ targetCountryAlpha2: 'AU', value: '1.5' }],
    },
  });
  await expect(collectCountryActivity(now, 'fixture', reply('2026-12-14T23:00:00Z'))).resolves.toMatchObject({
    distributions: [{ from: '2026-12-08', to: '2026-12-14', observedThrough: '2026-12-14T23:00:00.000Z', rows: [{ country: 'AUS', share: 1.5 }] }],
  });
  await expect(collectCountryActivity(now, 'fixture', reply('2026-12-14T22:45:00Z'))).rejects.toThrow('closed UTC window');
});

it('requires an authenticated cron request before calling providers', async () => {
  const response = await refresh(new Request('https://example.test/api/refresh-feeds'));
  expect(response.status).toBe(401);
  expect(response.headers.get('cache-control')).toBe('no-store');
});

it('emits import paths for the JavaScript files packaged by Vercel', () => {
  const config = ts.readConfigFile('tsconfig.json', ts.sys.readFile);
  const { options, errors } = ts.convertCompilerOptionsFromJson(config.config.compilerOptions, '.');
  expect(errors).toEqual([]);
  for (const fileName of ['api/feeds.ts', 'api/refresh-feeds.ts', 'ingestion/publication/vercel-feeds.ts']) {
    const { outputText } = ts.transpileModule(readFileSync(fileName, 'utf8'), { fileName, compilerOptions: options });
    expect(outputText).toMatch(/from ['"]\.\.?\/[^'"]+\.js['"]/);
    expect(outputText).not.toMatch(/from ['"]\.\.?\/[^'"]+\.ts['"]/);
  }
});
