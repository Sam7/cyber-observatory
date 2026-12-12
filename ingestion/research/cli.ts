import { createHash, randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { link, lstat, open, readFile, realpath, unlink } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ResearchContributionSchema } from './schema.ts';
import { fingerprintContribution, reconcileReviewedResearch, researchDecisionSchema } from './reconcile.ts';
import { CanonicalDatasetSchema } from '../../src/domain/schema.ts';
import { fingerprintDataset } from '../publication/eligibility.ts';
import { reviewResearch } from './review.ts';

async function boundedFile(path: string, limit: number): Promise<Buffer> {
  const info = await lstat(path);
  if (!info.isFile() || info.isSymbolicLink() || info.size > limit) throw new Error(`Expected a bounded regular file: ${path}`);
  const bytes = await readFile(path);
  if (bytes.byteLength > limit) throw new Error(`File exceeds size limit: ${path}`);
  return bytes;
}
const inside = (root: string, target: string) => { const rel = relative(root, target); return rel === '' || (!rel.startsWith(`..${sep}`) && rel !== '..' && !isAbsolute(rel)); };
function parseArgs(args: string[]) {
  const values: Record<string, string> = {}; let execute = false;
  const usage = 'Usage: npm run research:reconcile -- --dataset <json> --contribution <json> --decision <json> --evidence-dir <dir> --output-dir <dir> [--execute]';
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--execute' && !execute) execute = true;
    else if (['--dataset', '--contribution', '--decision', '--evidence-dir', '--output-dir'].includes(arg) && !values[arg] && args[i + 1] && !args[i + 1].startsWith('--')) values[arg] = resolve(args[++i]);
    else throw new Error(usage);
  }
  if (['--dataset', '--contribution', '--decision', '--evidence-dir', '--output-dir'].some(key => !values[key])) throw new Error(usage);
  return { values, execute };
}

/** Produce revision hashes for a human reviewer, without manufacturing an approval. */
export async function prepareResearchCommand(args: string[]) {
  const values: Record<string, string> = {};
  const usage = 'Usage: npm run research:prepare -- --dataset <json> --contribution <json> --evidence-dir <dir>';
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (['--dataset', '--contribution', '--evidence-dir'].includes(arg) && !values[arg] && args[i + 1] && !args[i + 1].startsWith('--')) values[arg] = resolve(args[++i]);
    else throw new Error(usage);
  }
  if (['--dataset', '--contribution', '--evidence-dir'].some(key => !values[key])) throw new Error(usage);
  const input: unknown = JSON.parse((await boundedFile(values['--dataset'], 20_000_000)).toString('utf8'));
  const dataset = CanonicalDatasetSchema.parse(input && typeof input === 'object' && 'dataset' in input ? input.dataset : input);
  const contribution = ResearchContributionSchema.parse(JSON.parse((await boundedFile(values['--contribution'], 100_000)).toString('utf8')));
  const review = reviewResearch(contribution, dataset, [`research-${contribution.incidentId}`]);
  if (review.stale) throw new Error('Research contribution is stale');
  const evidenceDir = await realpath(values['--evidence-dir']);
  const existing = new Map(dataset.evidence.map(item => [item.id, item]));
  const evidenceHashes: Record<string, string> = {}; let total = 0;
  for (const id of new Set(contribution.observations.flatMap(item => item.evidenceIds))) {
    if (!/^[a-z0-9][a-z0-9._-]*$/.test(id)) throw new Error('Evidence ID cannot be represented as a filename');
    const bytes = await boundedFile(join(evidenceDir, `${id}.bin`), 10_000_000);
    total += bytes.byteLength; if (total > 100_000_000) throw new Error('Evidence snapshots exceed aggregate size limit');
    const hash = createHash('sha256').update(bytes).digest('hex');
    if (existing.get(id)?.contentHash && existing.get(id)?.contentHash !== hash) throw new Error(`Evidence revision mismatch: ${id}`);
    evidenceHashes[id] = hash;
  }
  return { status: 'review_required', candidateObservationIds: contribution.observations.map(item => item.id), decisionTemplate: { contributionId: contribution.contributionId, contributionHash: fingerprintContribution(contribution), datasetFingerprint: fingerprintDataset(dataset), reviewer: '', reviewedAt: '', rationale: '', approvedObservationIds: [], evidenceHashes }, publication: 'not_authorised' };
}

/** Offline staging only. Directories and decision provenance require external protection. */
export async function reconcileResearchCommand(args: string[]) {
  const { values, execute } = parseArgs(args);
  const inputDataset: unknown = JSON.parse((await boundedFile(values['--dataset'], 20_000_000)).toString('utf8'));
  const rawDataset = inputDataset && typeof inputDataset === 'object' && 'dataset' in inputDataset ? inputDataset.dataset : inputDataset;
  const contribution = ResearchContributionSchema.parse(JSON.parse((await boundedFile(values['--contribution'], 100_000)).toString('utf8')));
  const decision = researchDecisionSchema.parse(JSON.parse((await boundedFile(values['--decision'], 100_000)).toString('utf8')));
  if (!/^[a-z0-9][a-z0-9._-]*$/.test(contribution.contributionId)) throw new Error('Contribution ID cannot be represented as a filename');
  const evidenceDir = await realpath(values['--evidence-dir']); const outputDir = await realpath(values['--output-dir']);
  const root = await realpath(resolve(dirname(fileURLToPath(import.meta.url)), '../..'));
  if (inside(root, outputDir)) {
    let privateDir: string;
    try { privateDir = await realpath(join(root, 'data/private')); }
    catch { throw new Error('Output inside the repository must be under an existing data/private directory'); }
    if (!inside(privateDir, outputDir)) throw new Error('Output inside the repository must be under data/private');
  }
  const evidenceBytes: Record<string, Uint8Array> = {}; let total = 0;
  for (const id of Object.keys(decision.evidenceHashes)) {
    if (!/^[a-z0-9][a-z0-9._-]*$/.test(id)) throw new Error('Evidence ID cannot be represented as a filename');
    const bytes = await boundedFile(join(evidenceDir, `${id}.bin`), 10_000_000);
    total += bytes.byteLength; if (total > 100_000_000) throw new Error('Evidence snapshots exceed aggregate size limit');
    evidenceBytes[id] = bytes;
  }
  const result = reconcileReviewedResearch(rawDataset, contribution, decision, evidenceBytes, new Date().toISOString());
  const content = `${JSON.stringify(result, null, 2)}\n`;
  const target = join(outputDir, `${contribution.contributionId}.json`);
  if (!execute) {
    let existing = false;
    try {
      if ((await boundedFile(target, 20_000_000)).toString('utf8') !== content) throw new Error('A different receipt already exists for this contribution');
      existing = true;
    } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
    return { mode: 'dry_run', receipt: target, existing, audit: result.audit, publication: result.publication };
  }
  const temp = join(outputDir, `.research-${randomUUID()}.tmp`); let created = false;
  try {
    const file = await open(temp, constants.O_CREAT | constants.O_EXCL | constants.O_WRONLY, 0o600);
    try { await file.writeFile(content, 'utf8'); await file.sync(); } finally { await file.close(); }
    try { await link(temp, target); created = true; }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
      if ((await boundedFile(target, 20_000_000)).toString('utf8') !== content) throw new Error('A different receipt already exists for this contribution', { cause: error });
    }
  } finally { await unlink(temp).catch(() => {}); }
  return { mode: created ? 'written' : 'already_exists', receipt: target, audit: result.audit, publication: result.publication };
}
