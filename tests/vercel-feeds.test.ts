import { afterEach, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import ts from 'typescript';
import * as blob from '@vercel/blob';
import { loadFeed, publishFeed, readFeedAsset, vercelStore, type FeedStore } from '../ingestion/publication/vercel-feeds';
import { collectCountryActivity } from '../ingestion/telemetry/country-activity';
import { GET as refresh } from '../api/refresh-feeds';
import { GET as readPublicFeed } from '../api/feeds';
import * as sourceHttp from '../ingestion/http/fetch';
import { ProjectionManifestSchema } from '../src/domain/projection-manifest';
import { OfficialNoticesSchema } from '../src/domain/official-notices';
import { ThreatActivitySchema } from '../src/domain/threat-activity';

vi.mock('@vercel/blob', { spy: true });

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

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function readProjection(feed: 'notices' | 'activity') {
  const read = (file: string) => readPublicFeed(new Request('https://example.test/api/feeds?' + new URLSearchParams({ feed, file })));
  const manifest = await read('manifest.json');
  expect(manifest.status).toBe(200);
  expect(manifest.headers.get('cache-control')).toContain('s-maxage=60');
  const { sha256 } = ProjectionManifestSchema.parse(await manifest.json());
  const asset = await read(feed + '-' + sha256 + '.json');
  expect(asset.status).toBe(200);
  expect(asset.headers.get('cache-control')).toContain('immutable');
  const body = await asset.text();
  expect(createHash('sha256').update(body).digest('hex')).toBe(sha256);
  return { read, sha256, data: JSON.parse(body) as unknown };
}

it('serves a healthy scheduled release, then keeps last-good data for each failing source independently', async () => {
  const store = memoryStore();
  vi.spyOn(vercelStore, 'read').mockImplementation(store.read);
  vi.spyOn(vercelStore, 'write').mockImplementation(store.write);
  vi.stubEnv('CRON_SECRET', 'test-cron');
  vi.stubEnv('OBSERVATORY_RADAR_PUBLIC', 'true');
  vi.stubEnv('CLOUDFLARE_RADAR_API_TOKEN', 'test-radar');
  vi.useFakeTimers({ toFake: ['Date'] });
  // Anchor to the repository seed so this remains valid as that seed advances.
  const seed = OfficialNoticesSchema.parse(JSON.parse(readFileSync('public/data/source-leads.json', 'utf8')));
  const latest = Math.max(...seed.sources.map(item => Date.parse(item.checkedAt)));
  const firstCheck = new Date(latest + 86_400_000);
  const nextCheck = new Date(firstCheck.getTime() + 86_400_000);
  vi.setSystemTime(firstCheck);
  let degraded = false;
  const fetchNotice = vi.spyOn(sourceHttp, 'fetchSource').mockImplementation(async url => {
    const nz = new URL(url).hostname === 'www.ncsc.govt.nz';
    if (nz && degraded) throw new Error('Fixture source unavailable');
    const date = new Date().toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });
    const rfcDate = new Date().toUTCString().replace('GMT', '+0000');
    const body = nz
      ? '<rss version="2.0"><channel><item><title>Fixture breach notice</title><link>https://www.ncsc.govt.nz/news/fixture-breach/</link><pubDate>' + rfcDate + '</pubDate><guid>https://www.ncsc.govt.nz/news/fixture-breach/</guid></item></channel></rss>'
      : '<table><thead><tr><th>Agency Public Notification Date</th><th>Agency Date of Incident</th><th>Agency Name</th><th>Agency Public Notification Link</th></tr></thead><tbody><tr><td>' + date + '</td><td></td><td>Fixture agency</td><td>Notice</td></tr></tbody></table>';
    return { url, status: 200, body: new TextEncoder().encode(body), contentType: nz ? 'application/rss+xml' : 'text/html', etag: null, lastModified: null };
  });
  const fetchRadar = vi.fn<typeof fetch>(async input => {
    if (degraded) return new Response(null, { status: 503 });
    const query = new URL(String(input)).searchParams;
    const startTime = query.get('dateStart')!;
    const endTime = query.get('dateEnd')!.slice(0, 10) + 'T23:00:00Z';
    return Response.json({ success: true, result: {
      meta: { normalization: 'PERCENTAGE', dateRange: [{ startTime, endTime }] },
      top_0: [{ targetCountryAlpha2: 'AU', value: '1.5' }],
    } });
  });
  vi.stubGlobal('fetch', fetchRadar);
  const cron = (secret: string) => refresh(new Request('https://example.test/api/refresh-feeds', { headers: { authorization: 'Bearer ' + secret } }));
  expect((await cron('wrong-key')).status).toBe(401);
  expect(fetchNotice).not.toHaveBeenCalled();
  expect(fetchRadar).not.toHaveBeenCalled();
  expect((await cron('test-cron')).status).toBe(200);
  const baseline = await readProjection('notices');
  const activity = await readProjection('activity');
  const healthy = OfficialNoticesSchema.parse(baseline.data);
  expect(healthy.sources.map(source => source.lastSuccess)).toEqual([firstCheck.toISOString(), firstCheck.toISOString()]);
  expect(healthy.sources[0].records).toContainEqual(expect.objectContaining({ label: 'Fixture breach notice' }));
  expect(ThreatActivitySchema.parse(activity.data).distributions[0].rows).toEqual([{ country: 'AUS', share: 1.5 }]);

  degraded = true;
  vi.setSystemTime(nextCheck);
  expect((await cron('test-cron')).status).toBe(503);
  const current = await readProjection('notices');
  const [nz, nsw] = OfficialNoticesSchema.parse(current.data).sources;
  expect(current.sha256).not.toBe(baseline.sha256);
  expect(nz).toMatchObject({ status: 'error', checkedAt: nextCheck.toISOString(), lastSuccess: firstCheck.toISOString(), records: healthy.sources[0].records });
  expect(nsw).toMatchObject({ status: 'ok', checkedAt: nextCheck.toISOString(), lastSuccess: nextCheck.toISOString() });
  expect(nsw.records).toContainEqual(expect.objectContaining({ label: 'Fixture agency', day: nextCheck.toISOString().slice(0, 10) }));
  expect(await (await baseline.read('notices-' + baseline.sha256 + '.json')).json()).toEqual(baseline.data);
  expect((await readProjection('activity')).sha256).toBe(activity.sha256);
});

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

it('ends a slow Blob write even while the SDK is waiting to retry', async () => {
  vi.useFakeTimers();
  const put = vi.spyOn(blob, 'put').mockImplementation(() => new Promise(() => {}));
  const write = expect(vercelStore.write('observatory/notices/manifest.json', '{}', 'previous')).rejects.toThrow('Blob write timed out');
  await vi.advanceTimersByTimeAsync(5000);
  await write;
  expect(put.mock.calls[0][2]).toMatchObject({ ifMatch: 'previous', abortSignal: { aborted: true } });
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
