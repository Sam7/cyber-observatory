from pathlib import Path
import json
P=Path(__file__).resolve().parents[1]
s=(P/'src/index.html').read_text()
for key,path in {'CSS':'src/style.css','D3':'src/d3.v3.min.js','DATA':'data/incidents.json','WORLD':'data/world.json','STATES':'data/state-lines.json','APP':'src/app.js'}.items():
 t=(P/path).read_text(); t=t.replace('</script','<\\/script') if key in ('DATA','WORLD','STATES') else t
 s=s.replace('/*'+key+'*/',t)
s=s.replace('</html>', '<!-- '+(P/'THIRD_PARTY.md').read_text().replace('--','—')+' -->\n</html>')
(P/'dist').mkdir(exist_ok=True); (P/'dist/index.html').write_text(s)
