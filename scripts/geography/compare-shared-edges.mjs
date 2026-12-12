import { readFileSync } from 'node:fs';
function neighbors(path) {
 const data = JSON.parse(readFileSync(path, 'utf8')); const edges = new Map(); const pairs = new Set();
 for (const feature of data.features) {
  const id = feature.properties.REGC2025_V1_00;
  const polygons = feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates;
  for (const poly of polygons) for (const ring of poly) for (let i=1;i<ring.length;i++) {
   const a=ring[i-1].slice(0,2).join(','); const b=ring[i].slice(0,2).join(','); const key=a < b ? `${a}|${b}` : `${b}|${a}`;
   const prior=edges.get(key); if(prior && prior!==id) pairs.add([prior,id].sort().join('/')); else if(!prior) edges.set(key,id);
  }
 }
 return [...pairs].sort();
}
const before=neighbors(process.argv[2]); const after=neighbors(process.argv[3]);
console.log(JSON.stringify({before:before.length,after:after.length,lost:before.filter(pair=>!after.includes(pair)),added:after.filter(pair=>!before.includes(pair))}));
