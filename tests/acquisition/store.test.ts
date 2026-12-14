import { describe,it,expect } from 'vitest';
import { mergeRecords } from '../../ingestion/acquisition/store.ts';
const at='2026-12-14T00:00:00Z';
describe('source acquisition inventory',()=>{
 it('preserves records across partial and empty fetches, deduplicates and retains revisions',()=>{
  const first=mergeRecords({version:1,records:[]},'a',[{id:'1',metadata:{x:1,y:2}},{id:'2',metadata:{x:3}}],at);
  const repeat=mergeRecords(first.inventory,'a',[{id:'1',metadata:{y:2,x:1}}],at);
  expect(repeat.counts.unchanged).toBe(1);
  expect(repeat.inventory.records).toHaveLength(2);
  const changed=mergeRecords(repeat.inventory,'a',[{id:'1',metadata:{x:2}}],at);
  expect(changed.counts.changed).toBe(1);
  expect(changed.inventory.records[0].revisions).toHaveLength(2);
  expect(first.inventory.records[0].revisions).toHaveLength(1);
  expect(mergeRecords(changed.inventory,'a',[],at).inventory).toEqual(changed.inventory);
 });
 it('keeps source identities separate and rejects duplicates',()=>{
  const first=mergeRecords({version:1,records:[]},'a',[{id:'1',metadata:{}}],at);
  expect(mergeRecords(first.inventory,'b',[{id:'1',metadata:{}}],at).inventory.records).toHaveLength(2);
  expect(()=>mergeRecords(first.inventory,'a',[{id:'1',metadata:{}},{id:'1',metadata:{}}],at)).toThrow();
 });
});
