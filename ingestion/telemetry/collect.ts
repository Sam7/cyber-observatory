import { createHash } from 'node:crypto';
import { metrics,query } from './registry.ts';
import { parseRadar } from './parse.ts';
export async function collect(day:string,days:number,token:string,fetcher:typeof fetch=fetch,sleep=(ms:number)=>new Promise<void>(r=>setTimeout(r,ms))){
  if(!token.trim()) throw new Error('Missing Radar token');
  const observations=[];
  for(const metric of metrics()){
    const url=query(metric,day,days);
    const response=await fetcher(url,{headers:{Authorization:'Bearer '+token,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(20000)});
    if(!response.ok||!response.headers.get('content-type')?.includes('application/json')){await response.body?.cancel();throw new Error('Radar request failed: '+metric.id+' HTTP '+response.status);}
    if(!response.body) throw new Error('Missing body');
    const reader=response.body.getReader();const chunks:Uint8Array[]=[];let size=0;
    try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>2_000_000){await reader.cancel();throw new Error('Radar response too large');}chunks.push(value);}}finally{reader.releaseLock();}
    const bytes=Buffer.concat(chunks);
    const parsed=parseRadar(JSON.parse(bytes.toString('utf8')),metric);
    observations.push({metricId:metric.id,query:url.href,retrievedAt:new Date().toISOString(),responseHash:createHash('sha256').update(bytes).digest('hex'),...parsed});
    await sleep(300);
  }
  return {schemaVersion:1,source:'cloudflare-radar',status:'private_unapproved',day,days,observations};
}
