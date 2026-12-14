import { describe,it,expect } from 'vitest';
import { metrics,query } from '../../ingestion/telemetry/registry';
import { parseRadar } from '../../ingestion/telemetry/parse';
const meta={normalization:'PERCENTAGE',dateRange:[{startTime:'2026-12-07T00:00:00Z',endTime:'2026-12-13T23:00:00Z'}]};
describe('Radar private ingestion',()=>{
  it('uses demonstrated limits and fixed UTC windows',()=>{
    for(const m of metrics()){const u=query(m,'2026-12-14',7);expect(u.hostname).toBe('api.cloudflare.com');expect(u.searchParams.get('dateStart')).toBe('2026-12-07T00:00:00.000Z');if(m.endpoint.startsWith('layer7'))expect(u.searchParams.get('limit')).not.toBe('250');}
    expect(new Set(metrics().map(m=>m.id)).size).toBe(metrics().length);
  });
  it('rejects wrong destination, duplicates and invalid numbers',()=>{
    const m=metrics().find(m=>m.id==='http-ddos-inbound-AU')!;
    const row={originCountryAlpha2:'US',targetCountryAlpha2:'AU',value:'1.5'};
    const wrap=(rows:unknown[])=>({success:true,result:{meta,top_0:rows}});
    expect(parseRadar(wrap([row]),m).rows).toHaveLength(1);
    for(const rows of [[],[row,row],[{...row,targetCountryAlpha2:'NZ'}],[{...row,value:'NaN'}]])expect(()=>parseRadar(wrap(rows),m)).toThrow();
  });
  it('rejects invalid or unaligned timestamps',()=>{
    const m=metrics().find(m=>m.id==='waf-activity')!;
    const wrap=(timestamps:string[],values:number[])=>({success:true,result:{meta:{...meta,normalization:'MIN0_MAX'},serie_0:{timestamps,values}}});
    expect(parseRadar(wrap(['2026-12-07T00:00:00Z'],[10]),m).rows).toHaveLength(1);
    expect(()=>parseRadar(wrap(['bad'],[10]),m)).toThrow();
    expect(()=>parseRadar(wrap(['2026-12-07T00:00:00Z'],[10,20]),m)).toThrow();
  });
});
