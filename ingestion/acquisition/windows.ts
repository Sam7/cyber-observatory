export type Window={start:string;end:string};
const DAY=86400000;
export function historicalWindows(now:string):Window[]{
 const end=Date.parse(now);
 if(!Number.isFinite(end))throw new Error('Invalid collection clock');
 // Monday-aligned UTC weeks keep checkpoint identities stable across daily runs.
 const midnight=(Math.floor((end/DAY+3)/7)*7-3)*DAY;
 return Array.from({length:12},(_,i)=>({start:new Date(midnight-(i+1)*7*DAY).toISOString(),end:new Date(midnight-i*7*DAY).toISOString()}));
}
export function splitWindow(window:Window):Window[]{
 const start=Date.parse(window.start),end=Date.parse(window.end);
 if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start)throw new Error('Invalid search window');
 if(end-start<7200000)return [];
 const middle=Math.floor((start+end)/2000)*1000;
 const boundary=new Date(middle).toISOString();
 return [{start:window.start,end:boundary},{start:boundary,end:window.end}];
}
export function windowUrl(base:string,window:Window){
 const url=new URL(base);
 const format=(v:string)=>new Date(v).toISOString().slice(0,19).replace(/[-:T]/g,'');
 url.searchParams.delete('timespan');
 url.searchParams.set('startdatetime',format(window.start));
 url.searchParams.set('enddatetime',format(window.end));
 return url.href;
}
