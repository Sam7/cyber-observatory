import {describe,it,expect} from 'vitest';
import {extractVcdbMetadata} from '../../ingestion/sources/vcdb-metadata.ts';
describe('VCDB metadata minimisation',()=>{
 it('retains only permitted structural categories and industry code',()=>{
  expect(extractVcdbMetadata({action:{hacking:{notes:'private'},malware:{},unexpected:{}},attribute:{confidentiality:{}},victim:{industry:'522110',victim_id:'private'},reference:'https://example.org/private'})).toEqual({actions:['hacking','malware'],attributes:['confidentiality'],industryCode:'522110'});
 });
 it('rejects free text industry and preserves unknowns',()=>{
  expect(extractVcdbMetadata({victim:{industry:'private'}})).toEqual({actions:[],attributes:[],industryCode:null});
 });
});
