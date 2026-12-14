import { describe,it,expect } from 'vitest';
import { mkdtemp,readFile,rm,writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { metrics,query } from '../../ingestion/telemetry/registry';
import { appendHistory,project } from '../../ingestion/telemetry/history';
import type { Batch } from '../../ingestion/telemetry/history';
function batch(value=10, retrievedAt='2026-12-14T01:00:00Z'):Batch{
  const day='2026-12-14',days=7;
  return {schemaVersion:1,source:'cloudflare-radar',status:'private_unapproved',day,days,observations:metrics().map(m=>({metricId:m.id,query:query(m,day,days).href,retrievedAt,responseHash:'a'.repeat(64),meta:{normalization:m.normalization,dateRange:[{startTime:'2026-12-07T00:00:00Z',endTime:'2026-12-13T23:00:00Z'}]},rows:m.shape==='series'?[{timestamp:'2026-12-07T00:00:00Z',value}]:[{...(m.shape!=='target'?{originCountryAlpha2:'US'}:{}),...(m.shape!=='origin'?{targetCountryAlpha2:m.scope??'AU'}:{}),value}]}))};
}
describe('private telemetry history',()=>{
  it('excludes retrieval time from semantic identity',()=>{expect(project(batch())).toEqual(project(batch(10,'2026-12-14T02:00:00Z')));expect(project(batch(11))).not.toEqual(project(batch()));});
  it('deduplicates revisions and preserves previous index on failure',async()=>{
    const root=await mkdtemp(join(tmpdir(),'telemetry-'));
    try{
      expect((await appendHistory(root,[batch()])).revisions).toBe(1);
      expect((await appendHistory(root,[batch(10,'2026-12-14T02:00:00Z')])).revisions).toBe(0);
      expect((await appendHistory(root,[batch(11)])).revisions).toBe(1);
      const before=await readFile(join(root,'index.json'),'utf8');
      const bad=batch();bad.observations.pop();
      await expect(appendHistory(root,[bad])).rejects.toThrow();
      expect(await readFile(join(root,'index.json'),'utf8')).toBe(before);
      const revision=JSON.parse(before).entries[0].revision;
      await writeFile(join(root,revision+'.json'),'corrupt');
      await expect(appendHistory(root,[batch()])).rejects.toThrow('integrity');
      expect(await readFile(join(root,'index.json'),'utf8')).toBe(before);
    }finally{await rm(root,{recursive:true,force:true});}
  });
});
