import { createHash } from 'node:crypto';
import { SaxesParser } from 'saxes';
export const opcFeedUrl='https://www.privacy.org.nz/tuhono-connect/statements-media-releases/rss/';
export function parseOpcFeed(bytes:Uint8Array){
 if(bytes.byteLength>1_000_000)throw new Error('OPC feed too large');
 const parser=new SaxesParser(),stack:string[]=[];
 const records=new Map<string,{id:string;metadata:{url:string;title:string;publishedAt:string}}>();
 let item:Record<string,string>|null=null;
 let field:string|null=null,channel=false;
 parser.on('doctype',()=>{throw new Error('Unexpected doctype');});
 parser.on('opentag',tag=>{
  stack.push(tag.name);
  if(stack.length>32)throw new Error('Feed nesting exceeds limit');
  const path=stack.join('/');
  if(path==='rss/channel')channel=true;
  if(path==='rss/channel/item')item={};
  else if(item&&stack.length===4&&['title','link','pubDate'].includes(tag.name)){
   if(Object.hasOwn(item,tag.name))throw new Error('Duplicate field');
   field=tag.name;item[field]='';
  }else if(field)throw new Error('Nested metadata');
 });
 const append=(value:string)=>{if(item&&field){item[field]+=value;if(item[field].length>4096)throw new Error('Field too long');}};
 parser.on('text',append);parser.on('cdata',append);
 parser.on('closetag',tag=>{
  if(stack.length===4&&field===tag.name)field=null;
  if(stack.join('/')==='rss/channel/item'){
   if(!item||records.size>=250)throw new Error('Invalid or oversized feed');
   const title=item.title?.trim(),url=new URL(item.link?.trim()??'');
   const time=Date.parse(item.pubDate??'');
   if(!title||!Number.isFinite(time)||url.protocol!=='https:'||!['www.privacy.org.nz','privacy.org.nz'].includes(url.hostname)||url.username||url.password||url.port||url.search||url.hash||!url.pathname.startsWith('/tuhono-connect/statements-media-releases/'))throw new Error('Invalid OPC item');
   url.hostname='www.privacy.org.nz';
   const id=createHash('sha256').update(url.href).digest('hex');
   if(records.has(id))throw new Error('Duplicate OPC item');
   records.set(id,{id,metadata:{url:url.href,title,publishedAt:new Date(time).toISOString()}});
   item=null;
  }
  stack.pop();
 });
 parser.write(new TextDecoder('utf-8',{fatal:true}).decode(bytes)).close();
 if(!channel||!records.size)throw new Error('Empty or unexpected OPC feed');
 return [...records.values()];
}
