import { createHash } from 'node:crypto';
import { z } from 'zod';
const response=z.object({articles:z.array(z.object({url:z.string().max(4096),seendate:z.string(),domain:z.string().max(253),sourcecountry:z.string().max(100),language:z.string().max(100)})).max(250)});
export function gdeltUrl(country:'australia'|'newzealand'){
 const url=new URL('https://api.gdeltproject.org/api/v2/doc/doc');
 url.search=new URLSearchParams({query:'("cyber attack" OR cyberattack OR ransomware OR "data breach" OR "data theft") sourcecountry:'+country,mode:'ArtList',format:'json',maxrecords:'250',timespan:'7d',sort:'DateDesc'}).toString();
 return url.href;
}
/** Discovery metadata only. No publisher text, titles, images or article retrieval. */
export function gdeltRawCount(bytes:Uint8Array){return response.parse(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))).articles.length;}
export function parseGdelt(bytes:Uint8Array){
 const raw=response.parse(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)));
 const records=new Map<string,{id:string;metadata:Record<string,unknown>}>();
 for(const article of raw.articles){
  let url:URL;
  try{url=new URL(article.url);}catch{continue;}
  if(!['https:','http:'].includes(url.protocol)||url.username||url.password||url.port||url.search||url.hostname.toLowerCase()!==article.domain.toLowerCase())continue;
  if(!/^[a-z0-9.-]+$/i.test(url.hostname)||!url.hostname.includes('.'))continue;
  url.hash='';
  const date=/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(article.seendate);
  if(!date)throw new Error('Unexpected GDELT seen date');
  const seenAt=z.iso.datetime().parse(date[1]+'-'+date[2]+'-'+date[3]+'T'+date[4]+':'+date[5]+':'+date[6]+'Z');
  const id=createHash('sha256').update(url.href).digest('hex');
  const previous=records.get(id);
  if(!previous||String(previous.metadata.seenAt)>seenAt)records.set(id,{id,metadata:{url:url.href,seenAt,domain:article.domain,sourceCountry:article.sourcecountry,language:article.language}});
 }
 return [...records.values()];
}
