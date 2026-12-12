import { readFile, writeFile } from 'node:fs/promises';
const world = JSON.parse(await readFile('data/world.json', 'utf8'));
const byCode = new Map();
for (const feature of world.features) {
  const { iso, name } = feature.properties;
  if (!/^[A-Z]{3}$/.test(iso) || iso === 'ALL') continue;
  const points = [];
  function visit(value) { if (Array.isArray(value) && typeof value[0] === 'number' && typeof value[1] === 'number') points.push(value); else if (Array.isArray(value)) value.forEach(visit); }
  visit(feature.geometry.coordinates);
  if (!points.length) continue;
  const sums = points.reduce((acc, [lng, lat]) => [acc[0] + Math.cos(lng * Math.PI / 180), acc[1] + Math.sin(lng * Math.PI / 180), acc[2] + lat], [0, 0, 0]);
  const center = [Math.round(Math.atan2(sums[1], sums[0]) * 180 / Math.PI * 100) / 100, Math.round(sums[2] / points.length * 100) / 100];
  byCode.set(iso, { code: iso, name, center });
}
const countries = [...byCode.values()].sort((a, b) => a.name.localeCompare(b.name, 'en'));
await writeFile('src/features/map/countries.json', `${JSON.stringify(countries, null, 2)}\n`);
