import {describe,it,expect} from 'vitest';
import {parseOpcFeed} from '../../ingestion/sources/nz-opc.ts';
const encode=(s:string)=>new TextEncoder().encode(s);
const feed=(url:string)=>'<rss><channel><item><title>Regulator update</title><link>'+url+'</link><pubDate>Mon, 14 Dec 2026 01:00:00 GMT</pubDate><description>Not retained</description></item></channel></rss>';
describe('OPC discovery',()=>{
 it('retains bounded official metadata only',()=>{
  const rows=parseOpcFeed(encode(feed('https://www.privacy.org.nz/tuhono-connect/statements-media-releases/update/')));
  expect(rows).toHaveLength(1);expect(rows[0].metadata).not.toHaveProperty('description');
 });
 it('rejects offsite URLs and unexpected feeds',()=>{
  expect(()=>parseOpcFeed(encode(feed('https://example.org/update')))).toThrow();
  expect(()=>parseOpcFeed(encode('<html/>'))).toThrow();
 });
});
