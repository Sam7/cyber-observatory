import { z } from 'zod';
import type { Metric } from './registry.ts';
const country=z.string().regex(/^[A-Z]{2}$/);
const number=z.union([z.number(),z.string().regex(/^\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/)]).transform(Number).pipe(z.number().finite().min(0).max(100));
const timestamp=z.string().refine(s=>/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(s)&&Number.isFinite(Date.parse(s)));
const envelope=z.object({success:z.literal(true),result:z.object({meta:z.object({normalization:z.string(),dateRange:z.array(z.object({startTime:timestamp,endTime:timestamp})).min(1)}),top_0:z.unknown().optional(),serie_0:z.unknown().optional()})});
export function parseRadar(raw: unknown, metric: Metric) {
  const {result}=envelope.parse(raw);
  if(result.meta.normalization!==metric.normalization) throw new Error('Unexpected normalization');
  for(const range of result.meta.dateRange) if(Date.parse(range.startTime)>Date.parse(range.endTime)) throw new Error('Reversed range');
  if(metric.shape==='series'){
    const s=z.object({timestamps:z.array(timestamp).min(1),values:z.array(number).min(1)}).parse(result.serie_0);
    if(s.timestamps.length!==s.values.length||s.timestamps.some((t,i)=>i>0&&Date.parse(t)<=Date.parse(s.timestamps[i-1]))) throw new Error('Invalid series alignment');
    return {meta:result.meta,rows:s.timestamps.map((t,i)=>({timestamp:t,value:s.values[i]}))};
  }
  const rows=z.array(z.object({originCountryAlpha2:country.optional(),targetCountryAlpha2:country.optional(),value:number})).min(1).parse(result.top_0);
  const keys=new Set<string>();
  for(const row of rows){
    if((metric.shape!=='target'&&!row.originCountryAlpha2)||(metric.shape!=='origin'&&!row.targetCountryAlpha2)||(metric.scope&&row.targetCountryAlpha2!==metric.scope)) throw new Error('Invalid geographic scope');
    const key=[row.originCountryAlpha2,row.targetCountryAlpha2].join(':');
    if(keys.has(key)) throw new Error('Duplicate geography'); keys.add(key);
  }
  return {meta:result.meta,rows};
}
