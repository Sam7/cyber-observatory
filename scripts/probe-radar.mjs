// Read-only feasibility probe. No response bodies, credentials or public assets are written.
import { createHash } from 'node:crypto';
const token = process.env.CLOUDFLARE_RADAR_API_TOKEN;
if (!token) { console.error('Missing CLOUDFLARE_RADAR_API_TOKEN'); process.exit(1); }
const base = 'https://api.cloudflare.com/client/v4/radar/attacks/';
const end = new Date(); end.setUTCHours(0,0,0,0);
const probes = [];
for (const [layer, product] of [['layer7','WAF'],['layer7','DDOS'],['layer3',null]]) {
  const start = new Date(end.getTime()-7*86400000);
  const common = {dateStart:start.toISOString(),dateEnd:new Date(end.getTime()-1).toISOString(),format:'JSON'};
  if(product) common.mitigationProduct=product;
  const add=(endpoint,extra={})=>probes.push({layer,product,days:7,endpoint,params:{...common,...extra}});
  for(const endpoint of ['top/locations/target','top/locations/origin']) for(const limit of ['5','50','250']) add(endpoint,{limit});
  for(const limitDirection of ['ORIGIN','TARGET']) {
    add('top/attacks',{limit:'250',limitDirection,limitPerLocation:'20'});
    for(const location of ['AU','NZ']) add('top/attacks',{limit:'50',location,limitDirection,limitPerLocation:'20'});
  }
  if(layer==='layer3') for(const magnitude of ['MITIGATED_BYTES','MITIGATED_ATTACKS']) add('top/attacks',{limit:'50',magnitude});
  for(const location of ['AU','NZ']) {
    add('top/locations/target',{limit:'50',location});
    add('timeseries',{location,...(layer==='layer3'?{direction:'ORIGIN'}:{})});
    if(layer==='layer3') add('timeseries',{location,direction:'TARGET',metric:'BYTES'});
  }
  add('timeseries');
  add('top/locations/target',{limit:'250'}); // repeat fixed window to test revisions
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
  const diagnostics=Object.entries(result).filter(([k])=>/^(top|serie)(_[0-9]+)?$/.test(k)).map(([key,v])=>{
    const numeric=x=> (typeof x==='number'||(typeof x==='string'&&x.trim()!==''))&&Number.isFinite(Number(x));
    if(Array.isArray(v)){
      const values=v.map(x=>x?.value);
      return {key,rows:v.length,numericValues:values.filter(numeric).length,nonnegative:values.every(x=>numeric(x)&&Number(x)>=0),auTarget:v.some(x=>x?.targetCountryAlpha2==='AU'),nzTarget:v.some(x=>x?.targetCountryAlpha2==='NZ'),auOrigin:v.some(x=>x?.originCountryAlpha2==='AU'),nzOrigin:v.some(x=>x?.originCountryAlpha2==='NZ'),distinctTargets:new Set(v.map(x=>x?.targetCountryAlpha2).filter(Boolean)).size,distinctOrigins:new Set(v.map(x=>x?.originCountryAlpha2).filter(Boolean)).size};
    }
    if(v&&typeof v==='object')return {key,arrays:Object.entries(v).filter(([k,a])=>/^[a-zA-Z0-9_]{1,64}$/.test(k)&&Array.isArray(a)).map(([field,a])=>({field,length:a.length,numeric:a.filter(numeric).length,nulls:a.filter(x=>x===null).length,timestamps:a.filter(x=>typeof x==='string'&&/^\\d{4}-\\d\\d-\\d\\dT/.test(x)).length}))};
    return {key,unexpected:true};
  });
  const safeDate=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT[0-9:.]+Z$/.test(v)?v:null;
  return {...info,bytes,sha256:createHash('sha256').update(body).digest('hex'),normalization:['PERCENTAGE','MIN_MAX','MIN0_MAX','RAW_VALUES','RATIO','PERCENTAGE_CHANGE','ROLLING_AVERAGE','OVERLAPPED_PERCENTAGE'].includes(meta.normalization)?meta.normalization:null,dateRange:Array.isArray(meta.dateRange)?meta.dateRange.map(v=>({start:safeDate(v.startTime),end:safeDate(v.endTime)})):[],lastUpdated:safeDate(meta.lastUpdated),series,diagnostics};
}
let successes=0;
for(const p of probes){
  try{const r=await probe(p);console.log(JSON.stringify(r));if(r.sha256)successes++;if([401,403,429].includes(r.status)){console.error('Stopping on authorization or rate limit');process.exit(1);}}
  catch{console.log(JSON.stringify({layer:p.layer,product:p.product,days:p.days,endpoint:p.endpoint,error:'request failed'}));}
  await new Promise(r=>setTimeout(r,300));
}
console.log(JSON.stringify({planned:probes.length,successful:successes}));
if(!successes)process.exitCode=1;
