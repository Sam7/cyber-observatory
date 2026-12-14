import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { assembleRelease } from '../ingestion/publication/projection.ts';
import { publishCommand } from '../ingestion/publication/cli.ts';
import { PublishedManifestSchema } from '../src/domain/published-snapshot.ts';
const args=process.argv.slice(2);
const execute=args.at(-1)==='--execute';
if(execute) args.pop();
if(args.length!==4) throw new Error('Usage: node scripts/release-cycle.mjs <protected-baseline> <reviewed-draft> <evidence-dir> <snapshot-dir> [--execute]');
const [baseline,draft,evidence,output]=args.map(p=>resolve(p));
const read=async p=>JSON.parse(await readFile(p,'utf8'));
const manifest=PublishedManifestSchema.parse(await read(join(output,'manifest.json')));
const result=assembleRelease(await read(baseline),await read(draft));
const dir=await mkdtemp(join(tmpdir(),'cyber-release-'));
try {
  const input=join(dir,'input.json');
  await writeFile(input,JSON.stringify({dataset:result.dataset,reviews:result.reviews,coverage:manifest.coverage,generatedAt:new Date().toISOString(),removals:[]}),{mode:0o600,flag:'wx'});
  const opts=['--input',input,'--evidence-dir',evidence,'--output-dir',output];
  const plan=await publishCommand(opts);
  console.log(JSON.stringify({plan,retained:result.retained,pending:result.pending},null,2));
  if(execute) console.log(JSON.stringify(await publishCommand([...opts,'--execute']),null,2));
} finally { await rm(dir,{recursive:true,force:true}); }
