import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { fingerprintDataset } from '../../ingestion/publication/eligibility';
import { buildSnapshot } from '../../ingestion/publication/snapshot';
import { buildIncidentPages } from '../../ingestion/publication/static-pages';
import { fingerprintContribution } from '../../ingestion/research/reconcile';
import { prepareResearchCommand, reconcileResearchCommand } from '../../ingestion/research/cli';

const roots: string[] = [];
afterEach(async () => { for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true }); });
async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'research-cli-')); roots.push(root);
  const evidenceDir = join(root, 'evidence'); const outputDir = join(root, 'output'); await mkdir(evidenceDir); await mkdir(outputDir);
  const bytes = Buffer.from('synthetic evidence'); const hash = createHash('sha256').update(bytes).digest('hex');
  const dataset = { schemaVersion: 1 as const, sources: [{ id: 'source', name: 'Synthetic source', url: 'https://example.org/' }], evidence: [{ id: 'evidence', sourceId: 'source', sourceRecordId: 'doc', url: 'https://example.org/doc', published: null, observedAt: '2024-01-01T00:00:00Z', contentHash: hash }], organisations: [{ id: 'org', name: 'Synthetic organisation', aliases: [] }], incidents: [{ id: 'incident', status: 'confirmed' as const, disclosure: null, occurrence: null, detection: null, parties: [{ organisationId: 'org', role: 'victim' as const, evidenceIds: ['evidence'] }], claims: [], geographies: [], impacts: [], evidenceIds: ['evidence'] }] };
  const proposal = { schemaVersion: 1 as const, contributionId: 'synthetic-proposal', taskId: 'research-incident', incidentId: 'incident', baseSnapshot: fingerprintDataset(dataset), runId: 'run', researchedAt: '2024-01-02T00:00:00Z', method: 'human' as const, outcome: 'partial' as const, sources: [], evidence: [], observations: [{ id: 'impact', field: 'impact' as const, value: { metric: 'Accounts affected', minimum: 10, maximum: 20, unit: 'accounts', qualifier: 'estimated' as const }, status: 'reported' as const, evidenceIds: ['evidence'] }], questionsResolved: [], questionsUnresolved: [], sourceCategoriesChecked: ['regulator'], concerns: [] };
  const decision = { contributionId: proposal.contributionId, contributionHash: fingerprintContribution(proposal), datasetFingerprint: fingerprintDataset(dataset), reviewer: 'reviewer', reviewedAt: '2024-01-03T00:00:00Z', rationale: 'Synthetic decision', approvedObservationIds: ['impact'], evidenceHashes: { evidence: hash } };
  const datasetPath = join(root, 'dataset.json'); const proposalPath = join(root, 'proposal.json'); const decisionPath = join(root, 'decision.json');
  await writeFile(datasetPath, JSON.stringify(dataset)); await writeFile(proposalPath, JSON.stringify(proposal)); await writeFile(decisionPath, JSON.stringify(decision)); await writeFile(join(evidenceDir, 'evidence.bin'), bytes);
  const args = ['--dataset', datasetPath, '--contribution', proposalPath, '--decision', decisionPath, '--evidence-dir', evidenceDir, '--output-dir', outputDir];
  return { args, outputDir, evidenceDir, decisionPath, decision };
}
describe('offline research reconciliation CLI', () => {
  it('preflights without writing, creates an idempotent private receipt and preserves it on failure', async () => {
    const f = await fixture(); const target = join(f.outputDir, 'synthetic-proposal.json');
    const prepared = await prepareResearchCommand([...f.args.slice(0, 4), ...f.args.slice(6, 8)]);
    expect(prepared.decisionTemplate).toMatchObject({ reviewer: '', approvedObservationIds: [], contributionHash: f.decision.contributionHash });
    expect((await reconcileResearchCommand(f.args)).mode).toBe('dry_run');
    const processResult = JSON.parse(execFileSync(process.execPath, ['scripts/research-reconcile.mjs', ...f.args], { encoding: 'utf8' }));
    expect(processResult.mode).toBe('dry_run');
    await expect(readFile(target)).rejects.toMatchObject({ code: 'ENOENT' });
    expect((await reconcileResearchCommand([...f.args, '--execute'])).mode).toBe('written');
    const before = await readFile(target, 'utf8');
    const receipt = JSON.parse(before);
    expect(receipt.dataset.incidents[0].impacts[0]).toMatchObject({ minimum: 10, maximum: 20, unit: 'accounts' });
    const review = { incidentId: 'incident', decision: 'approve' as const, reviewer: 'reviewer', reviewedAt: '2024-01-04T00:00:00Z', notes: 'Synthetic publication review', evidenceIds: ['evidence'], primaryEvidenceIds: ['evidence'], rightsReviewed: true, identityReviewed: true, datasetFingerprint: fingerprintDataset(receipt.dataset) };
    const snapshot = buildSnapshot({ dataset: receipt.dataset, reviews: [review], evidenceBytes: { evidence: Buffer.from('synthetic evidence') }, generatedAt: '2024-01-05T00:00:00Z', coverage: { description: 'Synthetic fixture only', countries: ['AU'] }, previousIncidentIds: [], removals: [] });
    expect(Object.values(buildIncidentPages(snapshot.manifest, snapshot.assets))[0]).toContain('10–20 accounts · estimated');
    expect((await reconcileResearchCommand([...f.args, '--execute'])).mode).toBe('already_exists');
    await writeFile(join(f.evidenceDir, 'evidence.bin'), 'altered');
    await expect(reconcileResearchCommand([...f.args, '--execute'])).rejects.toThrow('Evidence revision mismatch');
    expect(await readFile(target, 'utf8')).toBe(before);
  });
  it('refuses conflicting receipts and repository public output', async () => {
    const f = await fixture(); await reconcileResearchCommand([...f.args, '--execute']);
    await writeFile(f.decisionPath, JSON.stringify({ ...f.decision, rationale: 'Different decision' }));
    await expect(reconcileResearchCommand(f.args)).rejects.toThrow('different receipt');
    const args = [...f.args]; args[args.indexOf('--output-dir') + 1] = resolve('public/data');
    await expect(reconcileResearchCommand(args)).rejects.toThrow('data/private');
  });
});
