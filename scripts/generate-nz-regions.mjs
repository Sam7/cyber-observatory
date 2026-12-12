import { readFile, writeFile } from 'node:fs/promises';
const geo = JSON.parse(await readFile('public/geography/nz-regions-2025.geojson', 'utf8'));
const regions = geo.features.map(feature => {
  const points = [];
  function visit(value) { if (Array.isArray(value) && typeof value[0] === 'number' && typeof value[1] === 'number') points.push(value); else if (Array.isArray(value)) value.forEach(visit); }
  visit(feature.geometry.coordinates);
  const sum = points.reduce((acc, [lng, lat]) => [acc[0] + Math.cos(lng * Math.PI / 180), acc[1] + Math.sin(lng * Math.PI / 180), acc[2] + lat], [0, 0, 0]);
  return { code: `NZ-REGC-${feature.properties.REGC2025_V1_00}`, name: feature.properties.REGC2025_V1_00_NAME, center: [Math.round(Math.atan2(sum[1], sum[0]) * 18000 / Math.PI) / 100, Math.round(sum[2] / points.length * 100) / 100] };
}).sort((a,b) => a.code.localeCompare(b.code));
await writeFile('src/features/map/nz-regions.json', `${JSON.stringify(regions, null, 2)}\n`);
