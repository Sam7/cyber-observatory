import { ProjectionManifestSchema } from '../domain/projection-manifest';
import { hash, readJson } from './loadSnapshot';

export function productionFeed(configured: string | undefined, feed: 'notices' | 'activity') {
  return configured || (window.location.hostname === 'cyber-observatory.vercel.app' ? '/feeds/' + feed + '/' : undefined);
}

export async function loadProjection(endpoint: string, prefix: 'notices' | 'activity', signal: AbortSignal) {
  const root = new URL(endpoint, window.location.origin);
  if ((root.protocol !== 'https:' && root.origin !== window.location.origin) || root.username || root.password || root.search || root.hash || !root.pathname.endsWith('/')) {
    throw new Error('Invalid public projection endpoint');
  }
  const manifest = await readJson(new URL('manifest.json', root).href, signal, 10_000);
  const { sha256 } = ProjectionManifestSchema.parse(manifest.json);
  const asset = await readJson(new URL(prefix + '-' + sha256 + '.json', root).href, signal, 2_000_000);
  if (await hash(asset.bytes) !== sha256) throw new Error('Public projection hash mismatch');
  return asset.json;
}
