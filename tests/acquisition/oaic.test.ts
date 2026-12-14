import {describe,it,expect} from 'vitest';
import {parseOaicLinks} from '../../ingestion/sources/oaic.ts';
const encode=(s:string)=>new TextEncoder().encode(s);
describe('OAIC link discovery',()=>{
 it('deduplicates and retains only official release links',()=>{
  const rows=parseOaicLinks(encode('<a href="/news/media-centre/breach-update">Breach update</a><a href="/news/media-centre/breach-update/">Duplicate</a><a href="https://example.org/news/media-centre/other">Other</a>'));
  expect(rows).toHaveLength(1);expect(rows[0].metadata.title).toBe('Breach update');
 });
 it('rejects control characters in titles',()=>expect(()=>parseOaicLinks(encode('<a href="/news/media-centre/breach-update">Bad'+String.fromCharCode(0)+'title</a>'))).toThrow());
 it('fails closed on unexpected layout',()=>expect(()=>parseOaicLinks(encode('<html/>'))).toThrow());
});
