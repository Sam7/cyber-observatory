import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
const path = process.argv[2] ?? 'public/geography/nz-regions-2025.geojson';
const bytes = await readFile(path);
const data = JSON.parse(bytes.toString('utf8'));
if (data.type !== 'FeatureCollection' || data.features.length !== 17) throw new Error('Expected 17 region features');
const expected = ['01','02','03','04','05','06','07','08','09','12','13','14','15','16','17','18','99'];
const codes = new Set();
let polygons = 0, rings = 0, vertices = 0, crossings = 0;
for (const feature of data.features) {
  const code = feature.properties?.REGC2025_V1_00;
  if (!expected.includes(code) || codes.has(code) || !feature.properties?.REGC2025_V1_00_NAME) throw new Error('Missing, duplicate or unknown region identity');
  codes.add(code);
  const geometry = feature.geometry;
  if (!geometry || !['Polygon', 'MultiPolygon'].includes(geometry.type)) throw new Error('Expected polygon geometry');
  for (const polygon of geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates) {
    polygons++;
    if (!polygon.length) throw new Error('Empty polygon');
    for (const ring of polygon) {
      rings++;
      if (ring.length < 4 || ring[0][0] !== ring.at(-1)[0] || ring[0][1] !== ring.at(-1)[1]) throw new Error('Invalid or open ring');
      for (let i = 0; i < ring.length; i++) {
        const [longitude, latitude] = ring[i]; vertices++;
        if (!Number.isFinite(longitude) || !Number.isFinite(latitude) || Math.abs(longitude) > 180 || Math.abs(latitude) > 90) throw new Error('Coordinate outside WGS84 longitude/latitude range');
        if (i && Math.abs(longitude - ring[i - 1][0]) > 180) crossings++;
      }
    }
  }
}
if (crossings) throw new Error(`Geometry has ${crossings} unsplit antimeridian edges`);
console.log(JSON.stringify({ features: data.features.length, polygons, rings, vertices, antimeridianEdges: crossings, bytes: bytes.length, gzipBytes: gzipSync(bytes).length }));
