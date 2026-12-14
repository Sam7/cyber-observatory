// Read-only feasibility probe. No response bodies, credentials or public assets are written.
import { createHash } from 'node:crypto';
const token = process.env.CLOUDFLARE_RADAR_API_TOKEN;
if (!token) { console.error('Missing CLOUDFLARE_RADAR_API_TOKEN'); process.exit(1); }
const base = 'https://api.cloudflare.com/client/v4/radar/attacks/';
const end = new Date(); end.setUTCHours(0,0,0,0);
const probes = [];
for (const [layer, product] of [['layer7','WAF'],['layer7','DDOS'],['layer3',null]]) {
  for (const days of [1,7,30,90,364,365]) {
    const start = new Date(end.getTime()-days*86400000);
    for (const endpoint of ['top/locations/target','top/locations/origin','top/attacks','timeseries']) {
      const params = {dateStart:start.toISOString(),dateEnd:new Date(end.getTime()-1).toISOString(),format:'JSON'};
      if(product) params.mitigationProduct=product;
      if(endpoint==='top/attacks') {params.limitPerLocation='10';params.limitDirection='TARGET';}
      probes.push({layer,product,days,endpoint,params});
      if(days===7 && endpoint==='timeseries') for(const location of ['AU','NZ']) probes.push({layer,product,days,endpoint,params:{...params,location}});
    }
  }
}
async function probe(p) {
  const url = new URL(base+p.layer+'/'+p.endpoint);
  url.search = new URLSearchParams(p.params);
  const started=Date.now();
  const response=await fetch(url,{headers:{Authorization:'Bearer '+token,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(20000)});
  const info={layer:p.layer,product:p.product,days:p.days,endpoint:p.endpoint,params:p.params,status:response.status,elapsedMs:Date.now()-started};
  if(!response.ok){await response.body?.cancel();return info;}
  if(!response.headers.get('content-type')?.includes('application/json')){await response.body?.cancel();return {...info,error:'unexpected content type'};}
  const reader=response.body.getReader();const chunks=[];let bytes=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>2_000_000){await reader.cancel();return {...info,error:'size limit'};}chunks.push(value);}}finally{reader.releaseLock();}
  const body=Buffer.concat(chunks);let parsed;
  try{parsed=JSON.parse(body);}catch{return {...info,error:'invalid JSON'};}
  const result=parsed.result;
  if(parsed.success!==true||!result||typeof result!=='object'||Array.isArray(result))return {...info,error:'unexpected envelope'};
  const meta=result.meta??{};
  // Emit only structural metadata, no provider response values or arbitrary text.
  const series=Object.entries(result).filter(([k])=>/^(top|serie|summary)(_[0-9]+)?$/.test(k)).map(([key,v])=>({key,rows:Array.isArray(v)?v.length:null,fields:Array.isArray(v)&&v[0]&&typeof v[0]==='object'?Object.keys(v[0]).filter(k=>/^[a-zA-Z0-9_]{1,64}$/.test(k)):[]}));
  const safeDate=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT[0-9:.]+Z$/.test(v)?v:null;
  return {...info,bytes,sha256:createHash('sha256').update(body).digest('hex'),normalization:['PERCENTAGE','MIN_MAX','MIN0_MAX','RAW_VALUES','RATIO','PERCENTAGE_CHANGE','ROLLING_AVERAGE','OVERLAPPED_PERCENTAGE'].includes(meta.normalization)?meta.normalization:null,dateRange:Array.isArray(meta.dateRange)?meta.dateRange.map(v=>({start:safeDate(v.startTime),end:safeDate(v.endTime)})):[],lastUpdated:safeDate(meta.lastUpdated),series};
}
let successes=0;
for(const p of probes){
  try{const r=await probe(p);console.log(JSON.stringify(r));if(r.sha256)successes++;if([401,403,429].includes(r.status)){console.error('Stopping on authorization or rate limit');process.exit(1);}}
  catch{console.log(JSON.stringify({layer:p.layer,product:p.product,days:p.days,endpoint:p.endpoint,error:'request failed'}));}
  await new Promise(r=>setTimeout(r,300));
}
console.log(JSON.stringify({planned:probes.length,successful:successes}));
if(!successes)process.exitCode=1;
