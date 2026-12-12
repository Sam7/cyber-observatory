import { readFile, mkdir, writeFile, lstat } from 'node:fs/promises';
import { join } from 'node:path';
import { manifestSchema } from '../ingestion/publication/writer.ts';
import { buildIncidentPages } from '../ingestion/publication/static-pages.ts';
async function bounded(path, max) {
  const info = await lstat(path);
  if (!info.isFile() || info.isSymbolicLink() || info.size > max) throw new Error(`Invalid build input: ${path}`);
  const data = await readFile(path, 'utf8');
  if (Buffer.byteLength(data) > max) throw new Error(`Oversized build input: ${path}`);
  return data;
}
const root = 'dist/data';
const raw = JSON.parse(await bounded(join(root, 'manifest.json'), 100_000));
if (raw && typeof raw === 'object' && Object.keys(raw).length === 1 && raw.state === 'pilot') {
  console.log('Pilot snapshot: no static incident pages generated.');
} else {
  const manifest = manifestSchema.parse(raw);
  const assets = {};
  for (const name of [manifest.assets.index, manifest.assets.details]) assets[name] = await bounded(join(root, name), 30_000_000);
  const pages = buildIncidentPages(manifest, assets);
  for (const [slug, html] of Object.entries(pages)) {
    const dir = join('dist', 'incidents', slug);
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, 'index.html'), html, { flag: 'wx' });
  }
  console.log(`Generated ${Object.keys(pages).length} snapshot incident pages.`);
}
