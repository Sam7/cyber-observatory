import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
await mkdir('public/data', { recursive: true });
await mkdir('public/prototype', { recursive: true });
await copyFile('data/incidents.json', 'public/data/pilot.json');
let html = await readFile('src/index.html', 'utf8');
for (const [key, path] of Object.entries({ CSS: 'src/style.css', D3: 'src/d3.v3.min.js', DATA: 'data/incidents.json', WORLD: 'data/world.json', STATES: 'data/state-lines.json', APP: 'src/app.js' })) {
  let content = await readFile(path, 'utf8');
  if (['DATA', 'WORLD', 'STATES'].includes(key)) content = content.replaceAll('</script', '<\\/script');
  html = html.replace(`/*${key}*/`, () => content);
}
const notice = (await readFile('THIRD_PARTY.md', 'utf8')).replaceAll('--', '—');
html = html.replace('</html>', `<!-- ${notice} -->\n</html>`);
await writeFile('public/prototype/index.html', html);
