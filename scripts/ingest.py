"""Discovery only: fetch permitted RSS metadata; never promote a claim to an incident."""
import datetime as dt, hashlib, json, pathlib, urllib.request, urllib.parse, xml.etree.ElementTree as ET
P=pathlib.Path(__file__).resolve().parents[1]
FEEDS={'csh-anz':'https://cybersecurityhunter.com/feed/?cat=3,111'}
OUT=P/'data/candidates.json'
def now():return dt.datetime.now(dt.timezone.utc).isoformat()
def safe(u):return urllib.parse.urlsplit(u).scheme=='https'
old=json.loads(OUT.read_text()) if OUT.exists() else {'candidates':[],'sources':{}}
items={r['id']:r for r in old['candidates']}; status=old.get('sources',{}); errors=[]
for source,url in FEEDS.items():
 try:
  req=urllib.request.Request(url,headers={'User-Agent':'CyberObservatoryResearch/0.1 (RSS discovery)'})
  with urllib.request.urlopen(req,timeout=25) as r:
   raw=r.read(2_000_001)
  if len(raw)>2_000_000:raise ValueError('feed too large')
  root=ET.fromstring(raw); nodes=root.findall('./channel/item')
  if not nodes:raise ValueError('unexpected or empty RSS document')
  for node in nodes:
   link=(node.findtext('link') or '').strip(); title=(node.findtext('title') or '').strip()
   if not safe(link) or not title:continue
   key=hashlib.sha256((source+'\n'+(node.findtext('guid') or link)).encode()).hexdigest()[:24]
   if key not in items:items[key]={'id':key,'source':source,'url':link,'title':title[:300],'published_raw':node.findtext('pubDate'),'first_seen':now(),'review_status':'pending'}
  status[source]={'last_success':now(),'status':'ok','items_seen':len(nodes)}
 except Exception as e:
  status[source]={**status.get(source,{}),'status':'error','last_attempt':now(),'error':str(e)[:200]}; errors.append(source)
OUT.write_text(json.dumps({'candidates':sorted(items.values(),key=lambda r:r['first_seen'],reverse=True),'sources':status},indent=2)+'\n')
if errors:raise SystemExit('Source failure: '+', '.join(errors))
