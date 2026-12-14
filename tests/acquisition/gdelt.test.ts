import { describe,it,expect } from 'vitest';
import { gdeltUrl,parseGdelt } from '../../ingestion/sources/gdelt.ts';
const row={url:'https://example.org/news/one',seendate:'20261214T010000Z',domain:'example.org',sourcecountry:'Australia',language:'English',title:'Not retained'};
const encode=(v:unknown)=>new TextEncoder().encode(JSON.stringify(v));
describe('GDELT discovery',()=>{
 it('retains metadata only and deduplicates article URLs',()=>{
  const result=parseGdelt(encode({articles:[row,{...row,url:row.url+'#section'}]}));
  expect(result).toHaveLength(1);
  expect(result[0].metadata).not.toHaveProperty('title');
  expect(result[0].metadata.seenAt).toBe('2026-12-14T01:00:00Z');
 });
 it('rejects malformed responses and skips unsafe or mismatched URLs',()=>{
  expect(()=>parseGdelt(encode({error:'rate limit'}))).toThrow();
  expect(parseGdelt(encode({articles:[{...row,url:'https://other.org/news'},{...row,url:row.url+'?token=secret'}]}))).toEqual([]);
  expect(new URL(gdeltUrl('australia')).searchParams.get('maxrecords')).toBe('250');
 });
});
