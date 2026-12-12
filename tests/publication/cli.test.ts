import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { fingerprintDataset } from '../../ingestion/publication/eligibility';
const roots: string[] = [];
afterEach(async () => { for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true }); });
async function setup() {
  const root = await mkdtemp(join(tmpdir(), 'observatory-cli-')); roots.push(root);
  const evidenceDir = join(root, 'evidence'); const outputDir = join(root, 'output'); await mkdir(evidenceDir); await mkdir(outputDir);
  const bytes = Buffer.from('test evidence, no real incident');
  const dataset = { schemaVersion: 1 as const, sources: [{ id: 'source', name: 'Test source', url: 'https://example.org/' }], evidence: [{ id: 'evidence', sourceId: 'source', sourceRecordId: 'doc', url: 'https://example.org/doc', published: null, observedAt: '2024-01-01T00:00:00Z', contentHash: createHash('sha256').update(bytes).digest('hex') }], organisations: [{ id: 'org', name: 'Test organisation', aliases: [] }], incidents: [{ id: 'incident', status: 'confirmed' as const, disclosure: { earliest: '2024-01-01', latest: '2024-01-01' }, occurrence: null, detection: null, dateEvidence: { disclosure: ['evidence'] }, parties: [{ organisationId: 'org', role: 'victim' as const, evidenceIds: ['evidence'] }], claims: [], geographies: [], impacts: [], evidenceIds: ['evidence'] }] };
  const input = { dataset, reviews: [{ incidentId: 'incident', decision: 'approve', reviewer: 'test-reviewer', reviewedAt: '2024-01-02T00:00:00Z', notes: 'Synthetic fixture', evidenceIds: ['evidence'], primaryEvidenceIds: ['evidence'], rightsReviewed: true, identityReviewed: true, datasetFingerprint: fingerprintDataset(dataset) }], generatedAt: '2024-01-03T00:00:00Z', coverage: { description: 'Synthetic test only', countries: ['AU'] }, removals: [] };
  const inputPath = join(root, 'input.json'); await writeFile(inputPath, JSON.stringify(input)); await writeFile(join(evidenceDir, 'evidence.bin'), bytes);
  return { root, inputPath, evidenceDir, outputDir, input };
}
function args(paths: { inputPath: string; evidenceDir: string; outputDir: string }) { return ['scripts/publish.mjs', '--input', paths.inputPath, '--evidence-dir', paths.evidenceDir, '--output-dir', paths.outputDir, '--initialize']; }
describe('local publication CLI', () => {
  it('preflights without writing and commits only with explicit execution; failed evidence preserves the last manifest', async () => {
    const paths = await setup();
    const pilot = '{"state":"pilot"}\n';
    await writeFile(join(paths.outputDir, 'manifest.json'), pilot);
    expect(spawnSync(process.execPath, args(paths).slice(0, -1), { encoding: 'utf8' }).status).toBe(1);
    const dry = JSON.parse(execFileSync(process.execPath, args(paths), { encoding: 'utf8' }));
    expect(dry.mode).toBe('dry_run');
    expect(await readFile(join(paths.outputDir, 'manifest.json'), 'utf8')).toBe(pilot);
    const committed = JSON.parse(execFileSync(process.execPath, [...args(paths), '--execute'], { encoding: 'utf8' }));
    expect(committed.mode).toBe('committed');
    const before = await readFile(join(paths.outputDir, 'manifest.json'), 'utf8');
    await writeFile(join(paths.evidenceDir, 'evidence.bin'), 'tampered');
    const failed = spawnSync(process.execPath, [...args(paths), '--execute'], { encoding: 'utf8' });
    expect(failed.status).toBe(1); expect(failed.stderr).toContain('hash mismatch');
    expect(await readFile(join(paths.outputDir, 'manifest.json'), 'utf8')).toBe(before);
  });
  it('rejects drafts without approvals before attempting publication', async () => {
    const paths = await setup();
    const researchDraft = JSON.parse(await readFile('data/review/canonical-draft.json', 'utf8'));
    await writeFile(paths.inputPath, JSON.stringify({ ...paths.input, dataset: researchDraft, reviews: [] }));
    const result = spawnSync(process.execPath, [...args(paths), '--execute'], { encoding: 'utf8' });
    expect(result.status).toBe(1); expect(result.stderr).toContain('ineligible');
    await expect(readFile(join(paths.outputDir, 'manifest.json'))).rejects.toMatchObject({ code: 'ENOENT' });
  });
});
