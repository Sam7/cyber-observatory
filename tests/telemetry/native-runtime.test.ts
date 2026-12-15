import { execFileSync } from 'node:child_process';
import { describe,it,expect } from 'vitest';
describe('native Node TypeScript compatibility',()=>{
  it('loads telemetry modules and constructs errors without a transpiler',()=>{
    const output=execFileSync(process.execPath,['--input-type=module','-e',`import { RadarCollectionError } from './ingestion/telemetry/collect.ts';
import { windows } from './ingestion/telemetry/history.ts';
const e=new RadarCollectionError('test','transport',503);
console.log(JSON.stringify([e.metricId,e.stage,e.status,windows.length]));`],{encoding:'utf8',timeout:10000});
    expect(JSON.parse(output)).toEqual(['test','transport',503,5]);
  });
});
