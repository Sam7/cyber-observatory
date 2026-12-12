import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
const bytes = await readFile('public/geography/au-states-2021.geojson');
if (createHash('sha256').update(bytes).digest('hex') !== '99168a3368ba6d5ac8fd18ec45271b55de2787c2556489f96a37a118360f61e1') throw new Error('Unexpected Australian asset hash');
const data = JSON.parse(bytes.toString('utf8'));
const names = ['New South Wales','Victoria','Queensland','South Australia','Western Australia','Tasmania','Northern Territory','Australian Capital Territory','Other Territories'];
if (data.type !== 'FeatureCollection' || data.features.length !== 10) throw new Error('Unexpected feature count');
const seen = new Set(); let polygons = 0, rings = 0, vertices = 0;
for (const item of data.features) {
  const code = item.properties?.state_code_2021; if (seen.has(code)) throw new Error('Duplicate code'); seen.add(code);
  if (code === 'Z') { if (item.geometry !== null || item.properties.state_name_2021 !== 'Outside Australia') throw new Error('Unexpected outside feature'); continue; }
  if (!/^[1-9]$/.test(code) || item.properties.state_name_2021 !== names[Number(code)-1]) throw new Error('Unexpected state');
  if (!item.geometry || !['Polygon', 'MultiPolygon'].includes(item.geometry.type)) throw new Error('Unexpected geometry');
  for (const polygon of item.geometry.type === 'Polygon' ? [item.geometry.coordinates] : item.geometry.coordinates) {
    if (!polygon.length) throw new Error('Empty polygon'); polygons++;
    for (const ring of polygon) { rings++; if (ring.length < 4 || ring[0][0] !== ring.at(-1)[0] || ring[0][1] !== ring.at(-1)[1]) throw new Error('Open ring');
      for (const point of ring) { vertices++; if (!Number.isFinite(point[0]) || !Number.isFinite(point[1]) || point[0] < 90 || point[0] > 170 || point[1] < -50 || point[1] > -8) throw new Error('Invalid coordinate'); }
    }
  }
}
if (seen.size !== 10) throw new Error('Missing state');
console.log(JSON.stringify({features:seen.size,polygons,rings,vertices,bytes:bytes.length,gzipBytes:gzipSync(bytes).length}));
