import { createHash } from 'node:crypto';
import { metrics,query,type Metric } from './registry.ts';
import { parseRadar } from './parse.ts';
export class RadarCollectionError extends Error {
  readonly metricId:string;
  readonly stage:string;
  readonly status:number|undefined;
  readonly issues:string[]|undefined;
  constructor(metricId:string,stage:string,status?:number,issues?:string[]){
    super('Radar collection failed');
    this.name='RadarCollectionError';
    this.metricId=metricId;
    this.stage=stage;
    this.status=status;
    this.issues=issues;
  }
}
export async function collect(day:string,days:number,token:string,fetcher:typeof fetch=fetch,sleep=(ms:number)=>new Promise<void>(r=>setTimeout(r,ms)),selected:readonly Metric[]=metrics()){
  if(!token.trim()) throw new Error('Missing Radar token');
  const observations=[];
  for(const metric of selected){
    const url=query(metric,day,days);
    let response:Response;
    try{response=await fetcher(url,{headers:{Authorization:'Bearer '+token,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(20000)});}catch{throw new RadarCollectionError(metric.id,'transport');}
    if(!response.ok||!response.headers.get('content-type')?.includes('application/json')){await response.body?.cancel();throw new RadarCollectionError(metric.id,'http_or_content_type',response.status);}
    if(!response.body) throw new RadarCollectionError(metric.id,'missing_body');
    const reader=response.body.getReader();const chunks:Uint8Array[]=[];let size=0;
    try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>2_000_000){await reader.cancel();throw new RadarCollectionError(metric.id,'size_limit');}chunks.push(value);}}catch(e){if(e instanceof RadarCollectionError)throw e;throw new RadarCollectionError(metric.id,'body_read');}finally{reader.releaseLock();}
    const bytes=Buffer.concat(chunks);
    let parsed:ReturnType<typeof parseRadar>;
    try{parsed=parseRadar(JSON.parse(bytes.toString('utf8')),metric);}
    catch(e){
      const issues=e instanceof Error&&'issues' in e&&Array.isArray(e.issues)?e.issues.map((i:{code:string;path:(string|number)[]})=>i.code+':'+i.path.map(p=>typeof p==='number'?'#':p).join('.')).slice(0,8):undefined;
      const known=['Unexpected normalization','Reversed range','Invalid series alignment','Invalid geographic scope','Duplicate geography'];
      const stage=e instanceof Error&&known.includes(e.message)?e.message:'response_validation';
      throw new RadarCollectionError(metric.id,stage,response.status,issues);
    }
    observations.push({metricId:metric.id,query:url.href,retrievedAt:new Date().toISOString(),responseHash:createHash('sha256').update(bytes).digest('hex'),...parsed});
    await sleep(300);
  }
  return {schemaVersion:1,source:'cloudflare-radar',status:'private_unapproved',day,days,observations};
}
