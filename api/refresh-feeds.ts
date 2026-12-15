import { readFile } from 'node:fs/promises';
import { timingSafeEqual } from 'node:crypto';
import { OfficialNoticesSchema } from '../src/domain/official-notices.ts';
import { ThreatActivitySchema } from '../src/domain/threat-activity.ts';
import { collectOfficialNotices } from '../ingestion/sources/official-notices.ts';
import { collectCountryActivity } from '../ingestion/telemetry/country-activity.ts';
import { loadFeed, publishFeed, vercelStore } from '../ingestion/publication/vercel-feeds.ts';

function authorised(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const expected = Buffer.from('Bearer ' + secret);
  const provided = Buffer.from(request.headers.get('authorization') ?? '');
  return expected.length === provided.length && timingSafeEqual(expected, provided);
}

export async function GET(request: Request) {
  const headers = { 'Cache-Control': 'no-store' };
  if (!authorised(request)) return new Response(null, { status: 401, headers });
  const now = new Date();
  const [notices, activity] = await Promise.allSettled([
    (async () => {
      const prior = await loadFeed(vercelStore, 'notices');
      const seed = OfficialNoticesSchema.parse(prior?.value ?? JSON.parse(await readFile('public/data/source-leads.json', 'utf8')));
      const next = await collectOfficialNotices(seed, now.toISOString());
      if (next.sources.some(source => source.checkedAt < (seed.sources.find(old => old.id === source.id)?.checkedAt ?? ''))) throw new Error('Notices clock moved backwards');
      const sha256 = await publishFeed(vercelStore, 'notices', next, prior ?? undefined);
      return { sha256, sources: next.sources.map(({ id, status, lastSuccess }) => ({ id, status, lastSuccess })) };
    })(),
    (async () => {
      if (process.env.OBSERVATORY_RADAR_PUBLIC !== 'true') return { status: 'disabled' };
      const prior = await loadFeed(vercelStore, 'activity');
      if (prior && Date.parse(ThreatActivitySchema.parse(prior.value).updatedAt) > now.getTime()) throw new Error('Activity clock moved backwards');
      const next = await collectCountryActivity(now, process.env.CLOUDFLARE_RADAR_API_TOKEN ?? '');
      return { status: 'ok', sha256: await publishFeed(vercelStore, 'activity', next, prior ?? undefined) };
    })(),
  ]);
  const result = {
    notices: notices.status === 'fulfilled' ? notices.value : { status: 'error' },
    activity: activity.status === 'fulfilled' ? activity.value : { status: 'error' },
  };
  const degraded = notices.status === 'rejected' || activity.status === 'rejected' ||
    (notices.status === 'fulfilled' && notices.value.sources.some(source => source.status === 'error'));
  console.log('Observatory refresh', JSON.stringify(result));
  return Response.json(result, { status: degraded ? 503 : 200, headers });
}

export default { fetch: GET };
