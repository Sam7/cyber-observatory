import { collect } from '../ingestion/telemetry/collect.ts';
import { appendHistory,windows } from '../ingestion/telemetry/history.ts';
try{
  const day=process.argv[2]??new Date().toISOString().slice(0,10);
  const token=process.env.CLOUDFLARE_RADAR_API_TOKEN??'';
  const batches=[];
  for(const days of windows){
    try{const batch=await collect(day,days,token);batches.push(batch);console.log(JSON.stringify({days,observations:batch.observations.length,status:'validated'}));}
    catch{console.error(JSON.stringify({days,status:'failed'}));throw new Error('Window failed');}
  }
  console.log(JSON.stringify(await appendHistory('data/private/telemetry/history',batches)));
}catch{console.error('History validation failed; no public output written');process.exitCode=1;}
