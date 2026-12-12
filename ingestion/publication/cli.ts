import { CoverageSchema } from '../../src/domain/publication.ts';
import { lstat, readFile, realpath } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { z } from 'zod';
import { CanonicalDatasetSchema } from '../../src/domain/schema.ts';
import { evaluatePublication, reviewSchema } from './eligibility.ts';
import { planSnapshot, writeSnapshot, PublicationCommittedError } from './writer.ts';

const inputSchema = z.strictObject({
  dataset: CanonicalDatasetSchema,
  reviews: z.array(reviewSchema),
  generatedAt: z.iso.datetime({ offset: true }),
  coverage: CoverageSchema,
  removals: z.array(z.never()).length(0),
});
async function boundedFile(path: string, maxBytes: number): Promise<Buffer> {
  const info = await lstat(path);
  if (!info.isFile() || info.isSymbolicLink() || info.size > maxBytes) throw new Error(`Expected a bounded regular file: ${path}`);
  const bytes = await readFile(path);
  if (bytes.byteLength > maxBytes) throw new Error(`File exceeds size limit: ${path}`);
  return bytes;
}
function parseArgs(args: string[]) {
  const options: Record<string, string> = {};
  let execute = false; let initialize = false;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--execute' && !execute) execute = true;
    else if (arg === '--initialize' && !initialize) initialize = true;
    else if (['--input', '--evidence-dir', '--output-dir'].includes(arg) && !options[arg] && args[i + 1] && !args[i + 1].startsWith('--')) options[arg] = args[++i];
    else throw new Error('Usage: npm run data:publish -- --input <json> --evidence-dir <dir> --output-dir <dir> [--initialize] [--execute]');
  }
  if (!options['--input'] || !options['--evidence-dir'] || !options['--output-dir']) throw new Error('Usage: npm run data:publish -- --input <json> --evidence-dir <dir> --output-dir <dir> [--initialize] [--execute]');
  return { input: resolve(options['--input']), evidenceDir: resolve(options['--evidence-dir']), outputDir: resolve(options['--output-dir']), execute, initialize };
}

/** Operator-controlled offline CLI. Review files and directories must be protected externally. */
export async function publishCommand(args: string[]) {
  const opts = parseArgs(args);
  const raw: unknown = JSON.parse((await boundedFile(opts.input, 10_000_000)).toString('utf8'));
  const input = inputSchema.parse(raw);
  if (Date.parse(input.generatedAt) > Date.now()) throw new Error('Snapshot cutoff cannot be in the future');
  const eligibility = evaluatePublication({ dataset: input.dataset, reviews: input.reviews });
  if (!eligibility.eligible.length || eligibility.review.length) throw new Error('Input contains ineligible records; inspect the review queue');
  const evidenceDir = await realpath(opts.evidenceDir);
  const outputDir = await realpath(opts.outputDir);
  const referenced = new Set(input.dataset.incidents.flatMap(item => [
    ...item.evidenceIds, ...item.parties.flatMap(party => party.evidenceIds), ...item.claims.flatMap(claim => claim.evidenceIds),
    ...item.geographies.flatMap(geo => geo.evidenceIds), ...item.impacts.flatMap(impact => impact.evidenceIds),
  ]));
  const evidenceBytes: Record<string, Uint8Array> = {};
  let totalBytes = 0;
  for (const id of referenced) {
    if (!/^[a-z0-9][a-z0-9._-]*$/.test(id)) throw new Error('Evidence ID cannot be represented safely as a local filename');
    const bytes = await boundedFile(join(evidenceDir, `${id}.bin`), 10_000_000);
    totalBytes += bytes.byteLength; if (totalBytes > 100_000_000) throw new Error('Evidence snapshots exceed aggregate size limit');
    evidenceBytes[id] = bytes;
  }
  const candidate = { ...input, evidenceBytes };
  try {
    const manifest = opts.execute ? await writeSnapshot(outputDir, candidate, { allowInitialize: opts.initialize }) : await planSnapshot(outputDir, candidate, opts.initialize);
    return { mode: opts.execute ? 'committed' : 'dry_run', datasetVersion: manifest.datasetVersion, assets: manifest.assets, outputDir };
  } catch (error) {
    if (error instanceof PublicationCommittedError) throw new Error(`Snapshot committed (${error.manifest.datasetVersion}) but cleanup failed; inspect the manifest before retrying`, { cause: error });
    throw error;
  }
}
