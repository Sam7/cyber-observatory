import json, pathlib, datetime, urllib.parse
P=pathlib.Path(__file__).resolve().parents[1]; d=json.loads((P/'data/incidents.json').read_text()); end=datetime.date.fromisoformat(d['as_of']); ids=set()
for r in d['incidents']:
 assert r['id'] not in ids; ids.add(r['id']); assert r['status'] in ('confirmed','claimed','reported','disputed','retracted'); assert datetime.date.fromisoformat(r['disclosed'])<=end
 assert r['countries'] and all(len(c)==3 for c in r['countries']); assert r['evidence'] and all(urllib.parse.urlsplit(e['url']).scheme=='https' for e in r['evidence'])
 assert not r['origin'] or r['origin_evidence']; assert not r['impact'] or (r['impact']['value']>=0 and r['impact']['unit'] and r['impact']['qualifier'])
 if r['location']:
  x,y=r['location']['coordinates']; assert -180<=x<=180 and -90<=y<=90; assert r['location']['precision']=='organisation_city'
print(f'Validated {len(ids)} distinct incident records')
