import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const url = 'https://services2.arcgis.com/vKb0s8tBIA3bdocZ/arcgis/rest/services/Regional_Council_2025/FeatureServer/0/query?where=1%3D1&outFields=REGC2025_V1_00%2CREGC2025_V1_00_NAME&outSR=4326&f=geojson';
const expected = '1c5012603752eb07b7172cfc4e25517d95d59e5451cf9ee98b62d40770e5e065';
const target = fileURLToPath(new URL('./nz-regions-2025-source.geojson', import.meta.url));
const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(90000) });
if (!response.ok || !response.body) throw new Error(`Download failed: HTTP ${response.status}`);
const chunks = []; let size = 0;
for await (const chunk of response.body) {
  size += chunk.length;
  if (size > 20_000_000) throw new Error('Download exceeds 20 MB');
  chunks.push(chunk);
}
const bytes = Buffer.concat(chunks);
const hash = createHash('sha256').update(bytes).digest('hex');
if (hash !== expected) throw new Error(`Publisher response changed (${hash}); recheck version and licence before proceeding`);
await writeFile(target, bytes, { flag: 'wx' });
console.log(`Saved ${size} verified source bytes to ${target}`);
