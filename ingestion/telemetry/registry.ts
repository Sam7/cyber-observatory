/** Only query shapes demonstrated in TEL-001; public release is not authorised. */
export type Metric = { id: string; endpoint: string; params: Record<string,string>; shape: 'target'|'origin'|'pair'|'series'; scope?: string; normalization: 'PERCENTAGE'|'MIN0_MAX' };
export function metrics(): Metric[] {
  const out: Metric[] = [];
  for (const [name,layer,product,limit] of [['waf','layer7','WAF','50'],['http-ddos','layer7','DDOS','50'],['network-ddos','layer3','','250']]) {
    const common: Record<string,string> = product ? {mitigationProduct:product} : {};
    for (const role of ['target','origin'] as const) out.push({id:name+'-'+role,endpoint:layer+'/top/locations/'+role,params:{...common,limit},shape:role,normalization:'PERCENTAGE'});
    out.push({id:name+'-activity',endpoint:layer+'/timeseries',params:common,shape:'series',normalization:'MIN0_MAX'});
    if(name==='waf') continue;
    for(const scope of ['AU','NZ']) out.push({id:name+'-inbound-'+scope,endpoint:layer+'/top/attacks',params:{...common,location:scope,limit:'50',limitDirection:'TARGET',limitPerLocation:'20'},shape:'pair',scope,normalization:'PERCENTAGE'});
    if(layer==='layer3') {
      for(const direction of ['ORIGIN','TARGET']) out.push({id:name+'-pairs-'+direction,endpoint:layer+'/top/attacks',params:{limit,limitDirection:direction,limitPerLocation:'20'},shape:'pair',normalization:'PERCENTAGE'});
      for(const scope of ['AU','NZ']) out.push({id:name+'-activity-'+scope,endpoint:layer+'/timeseries',params:{location:scope,direction:'TARGET',metric:'BYTES'},shape:'series',scope,normalization:'MIN0_MAX'});
    }
  }
  return out;
}
export function query(metric: Metric, day: string, days: number): URL {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day||![1,7,30,90,364].includes(days)) throw new Error('Invalid window');
  const end=Date.parse(day);
  const url=new URL('https://api.cloudflare.com/client/v4/radar/attacks/'+metric.endpoint);
  url.search=new URLSearchParams({...metric.params,format:'JSON',dateStart:new Date(end-days*86400000).toISOString(),dateEnd:new Date(end-1).toISOString()}).toString();
  return url;
}
