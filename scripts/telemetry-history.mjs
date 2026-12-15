import { collect,RadarCollectionError } from '../ingestion/telemetry/collect.ts';
import { appendHistory,windows } from '../ingestion/telemetry/history.ts';
try{
  const annual=process.argv.includes('--annual');
  const day=process.argv.slice(2).find(value=>value!=='--annual')??new Date(Date.now()-6*3600000).toISOString().slice(0,10);
  const requestedWindows=windows.filter(days=>annual?days===364:days!==364);
  const token=process.env.CLOUDFLARE_RADAR_API_TOKEN??'';
  const batches=[];
  let failed=0;
  for(const days of requestedWindows){
    try{const batch=await collect(day,days,token);batches.push(batch);console.log(JSON.stringify({day,days,observations:batch.observations.length,status:'validated'}));}
    catch(e){
      failed++;
      console.error(JSON.stringify({day,days,status:'failed',...(e instanceof RadarCollectionError?{metric:e.metricId,stage:e.stage,httpStatus:e.status,issues:e.issues}:{stage:'unexpected_collection_error'})}));
      if(e instanceof RadarCollectionError&&e.status!==undefined&&[401,403,429].includes(e.status))break;
    }
  }
  if(failed||batches.length!==requestedWindows.length)throw new Error('Incomplete collection');
  console.log(JSON.stringify(await appendHistory('data/private/telemetry/history',batches)));
}catch{console.error('History validation failed; no public output written');process.exitCode=1;}
