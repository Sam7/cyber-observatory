import { collect } from '../ingestion/telemetry/collect.ts';
import { mkdir,writeFile,link,unlink,realpath } from 'node:fs/promises';
import { resolve,join } from 'node:path';
import { randomUUID,createHash } from 'node:crypto';
try {
  const day=process.argv[2]??new Date().toISOString().slice(0,10);
  const days=Number(process.argv[3]??7);
  if(process.argv.length>4)throw new Error('Usage: node scripts/telemetry-collect.mjs [UTC cutoff] [days]');
  const batch=await collect(day,days,process.env.CLOUDFLARE_RADAR_API_TOKEN??'');
  const root=resolve('data/private/telemetry');
  await mkdir(root,{recursive:true,mode:0o700});
  if(await realpath(root)!==root)throw new Error('Unexpected private directory');
  const body=JSON.stringify(batch);
  const hash=createHash('sha256').update(body).digest('hex');
  const temp=join(root,'.'+randomUUID());
  try{await writeFile(temp,body,{flag:'wx',mode:0o600});await link(temp,join(root,day+'-'+days+'-'+hash+'.json'));}finally{await unlink(temp).catch(()=>{});}
  console.log(JSON.stringify({status:batch.status,observations:batch.observations.length,day,days}));
}catch{console.error('Private telemetry collection failed; no public output written');process.exitCode=1;}
