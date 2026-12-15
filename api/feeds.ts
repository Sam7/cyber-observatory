import { feedTypes, readFeedAsset, vercelStore, type Feed } from '../ingestion/publication/vercel-feeds.ts';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const feed = searchParams.get('feed') ?? '';
  const file = searchParams.get('file') ?? '';
  if (!Object.hasOwn(feedTypes, feed)) return new Response(null, { status: 404 });
  if (feed === 'activity' && process.env.OBSERVATORY_RADAR_PUBLIC !== 'true') {
    return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }
  try {
    const asset = await readFeedAsset(vercelStore, feed as Feed, file);
    if (!asset) return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
    return new Response(asset.body, { headers: {
      'Content-Type': 'application/json',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': file === 'manifest.json' ? 'public, max-age=0, s-maxage=60, must-revalidate' : 'public, max-age=31536000, immutable',
    } });
  } catch {
    return new Response(null, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}

export default { fetch: GET };
