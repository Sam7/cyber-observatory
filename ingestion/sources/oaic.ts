import {createHash} from 'node:crypto';
export const oaicUrl='https://www.oaic.gov.au/news/media-centre';
// Extract same-origin document links only; never interpret arbitrary HTML as XML.
export function parseOaicLinks(bytes:Uint8Array){
 if(bytes.byteLength>2_000_000)throw new Error('OAIC page exceeds limit');
 const html=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
 const records=new Map<string,{id:string;metadata:{url:string;title:string}}>();
 for(const match of html.matchAll(/<a\b[^>]*\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>([\s\S]*?)<\/a\s*>/gi)){
  let url:URL;
  try{url=new URL(match[1]??match[2],oaicUrl);}catch{continue;}
  if(url.origin!=='https://www.oaic.gov.au'||url.username||url.password||url.search||url.hash||!/^\/news\/media-centre\/[a-z0-9-]+\/?$/.test(url.pathname))continue;
  const title=match[3].replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&#39;|&apos;/g,"'").replace(/&quot;/g,'"').replace(/\s+/g,' ').trim();
  if(!title||title.length>500||(/[<>]/.test(title)||Array.from(title).some(char=>char.charCodeAt(0)<32)))continue;
  url.pathname=url.pathname.replace(/\/$/,'');
  const id=createHash('sha256').update(url.href).digest('hex');
  if(!records.has(id))records.set(id,{id,metadata:{url:url.href,title}});
  if(records.size>250)throw new Error('Too many OAIC links');
 }
 if(!records.size)throw new Error('No recognised OAIC media links; check page layout');
 return [...records.values()];
}
