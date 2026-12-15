import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { fingerprintDataset } from '../../ingestion/publication/eligibility';
import { PublicationCommittedError, validateSnapshot, writeSnapshot } from '../../ingestion/publication/writer';
import { buildSnapshot } from '../../ingestion/publication/snapshot';
import { buildIncidentPages } from '../../ingestion/publication/static-pages';
import { fingerprintContribution, reconcileReviewedResearch } from '../../ingestion/research/reconcile';

const roots: string[] = [];
async function directory() { const root = await mkdtemp(join(tmpdir(), 'observatory-writer-')); roots.push(root); return root; }
afterEach(async () => { for (const path of roots.splice(0)) await rm(path, { recursive: true, force: true }); });
const fixture = (organisation = 'Example', incidentId = 'incident') => {
  const evidence = new TextEncoder().encode('source evidence');
  const contentHash = createHash('sha256').update(evidence).digest('hex');
  const dataset = { schemaVersion: 1 as const, sources: [{ id: 'source', name: 'Official', url: 'https://example.org/' }], evidence: [{ id: 'evidence', sourceId: 'source', sourceRecordId: 'doc', url: 'https://example.org/doc', published: null, observedAt: '2024-01-02T00:00:00Z', contentHash }], organisations: [{ id: 'org', name: organisation, aliases: [] }], incidents: [{ id: incidentId, status: 'confirmed' as const, disclosure: { earliest: '2024-01-01', latest: '2024-01-01' }, occurrence: null, detection: null, dateEvidence: { disclosure: ['evidence'] }, parties: [{ organisationId: 'org', role: 'victim' as const, evidenceIds: ['evidence'] }], claims: [], geographies: [], impacts: [], evidenceIds: ['evidence'] }] };
  return { dataset, reviews: [{ incidentId, decision: 'approve' as const, reviewer: 'reviewer', reviewedAt: '2024-01-03T00:00:00Z', notes: 'Reviewed', evidenceIds: ['evidence'], primaryEvidenceIds: ['evidence'], rightsReviewed: true, identityReviewed: true, datasetFingerprint: fingerprintDataset(dataset) }], evidenceBytes: { evidence }, generatedAt: '2024-01-04T00:00:00Z', coverage: { description: 'Incomplete sample', countries: ['AU'] }, removals: [] };
};
describe('local snapshot writer', () => {
  it('rejects rehashed snapshots with invalid claim history or conflicting organisation identities', () => {
    const input = fixture();
    input.dataset.incidents[0].parties.push({ ...input.dataset.incidents[0].parties[0], role: 'victim' });
    input.reviews[0].datasetFingerprint = fingerprintDataset(input.dataset);
    const candidate = buildSnapshot({ ...input, previousIncidentIds: [] });
    const hash = (value: string) => createHash('sha256').update(value).digest('hex');
    const altered = (kind: 'index' | 'details', mutate: (asset: { incidents: { claims: unknown[]; organisations: { name: string; sector?: string }[] }[] }) => void) => {
      const manifest = structuredClone(candidate.manifest);
      const assets = { ...candidate.assets };
      const asset = JSON.parse(assets[manifest.assets[kind]]);
      mutate(asset);
      const content = `${JSON.stringify(asset)}\n`;
      const name = `${kind}-${hash(content)}.json`;
      manifest.assets[kind] = name;
      assets[name] = content;
      const indexHash = manifest.assets.index.slice(6, -5);
      const detailsHash = manifest.assets.details.slice(8, -5);
      manifest.datasetVersion = hash(`${JSON.stringify({ indexHash, detailsHash, coverage: manifest.coverage, removals: manifest.removals })}\n`);
      return () => validateSnapshot(manifest, assets);
    };
    expect(altered('details', asset => {
      const claim = (id: string, supersedesClaimId: string) => ({ id, subject: 'incident', statement: 'Example', status: 'confirmed', evidenceIds: ['evidence'], supersedesClaimId });
      asset.incidents[0].claims = [claim('a', 'b'), claim('b', 'a')];
    })).toThrow('Claim history must not contain cycles');
    expect(altered('index', asset => {
      asset.incidents[0].organisations[1].name = 'Another name';
    })).toThrow('Conflicting organisation names');
    expect(altered('index', asset => {
      asset.incidents[0].organisations[0].sector = 'Healthcare';
    })).toThrow('Index and detail incident fields do not agree');
  });
  it('requires explicit initialization and creates verified immutable assets', async () => {
    const root = await directory();
    await expect(writeSnapshot(root, fixture())).rejects.toMatchObject({ code: 'ENOENT' });
    const manifest = await writeSnapshot(root, fixture(), { allowInitialize: true });
    expect(JSON.parse(await readFile(join(root, 'manifest.json'), 'utf8'))).toEqual(manifest);
    expect(await readFile(join(root, manifest.assets.index), 'utf8')).toContain('"incident"');
    expect(await writeSnapshot(root, fixture())).toEqual(manifest);
  });
  it('keeps the old manifest if failure occurs after staging assets', async () => {
    const root = await directory(); await writeSnapshot(root, fixture(), { allowInitialize: true });
    const before = await readFile(join(root, 'manifest.json'), 'utf8');
    const later = fixture(); later.generatedAt = '2024-01-05T00:00:00Z';
    later.dataset.incidents.push({ ...structuredClone(later.dataset.incidents[0]), id: 'new-incident' });
    later.reviews[0].datasetFingerprint = fingerprintDataset(later.dataset);
    later.reviews.push({ ...later.reviews[0], incidentId: 'new-incident' });
    await expect(writeSnapshot(root, later, { beforeManifestSwap: async () => { throw new Error('simulated interruption'); } })).rejects.toThrow('simulated interruption');
    expect(await readFile(join(root, 'manifest.json'), 'utf8')).toBe(before);
    await expect(writeSnapshot(root, later)).resolves.toHaveProperty('schemaVersion', 1);
  });
  it('publishes an explicitly reviewed development with new evidence and keeps the original record history', async () => {
    const root = await directory();
    const before = await writeSnapshot(root, fixture(), { allowInitialize: true });
    const next = fixture();
    const news = new TextEncoder().encode('new source evidence');
    const proposal = {
      schemaVersion: 1, contributionId: 'service-restored', taskId: 'research-incident', incidentId: 'incident', baseSnapshot: fingerprintDataset(next.dataset),
      runId: 'research-run', researchedAt: '2024-01-05T17:00:00Z', method: 'human', outcome: 'partial', sources: [],
      evidence: [{ id: 'update', sourceId: 'source', sourceRecordId: 'follow-up', title: 'Restoration notice', url: 'https://example.org/update', published: { earliest: '2024-01-05', latest: '2024-01-05' }, observedAt: '2024-01-05T16:00:00Z' }],
      observations: [{ id: 'restoration', field: 'claim', status: 'reported', value: { subject: 'response', development: 'recovery', statement: 'The official notice reports restored service.' }, evidenceIds: ['update'] }],
      sourceCategoriesChecked: ['issuer'], questionsResolved: [], questionsUnresolved: [], concerns: [],
    };
    const decision = { contributionId: proposal.contributionId, contributionHash: fingerprintContribution(proposal), datasetFingerprint: proposal.baseSnapshot, reviewer: 'reviewer', reviewedAt: '2024-01-05T22:00:00Z', rationale: 'Synthetic evidence checked', approvedObservationIds: ['restoration'], evidenceHashes: { update: createHash('sha256').update(news).digest('hex') } };
    const { dataset } = reconcileReviewedResearch(next.dataset, proposal, decision, { update: news }, '2024-01-06T00:00:00Z');
    next.reviews[0].reviewedAt = '2024-01-05T23:00:00Z';
    next.reviews[0].evidenceIds.push('update');
    next.reviews[0].datasetFingerprint = fingerprintDataset(dataset);
    const input = { ...next, dataset, evidenceBytes: { ...next.evidenceBytes, update: news }, generatedAt: '2024-01-06T00:00:00Z' };
    const manifest = await writeSnapshot(root, input);
    expect(manifest.datasetVersion).not.toBe(before.datasetVersion);
    const assets = Object.fromEntries(await Promise.all(Object.values(manifest.assets).map(async name => [name, await readFile(join(root, name), 'utf8')])));
    expect(validateSnapshot(manifest, assets).index.incidents[0].latestDevelopment).toMatchObject({ kind: 'recovery', evidence: { id: 'update', day: '2024-01-05' } });
    const page = Object.values(buildIncidentPages(manifest, assets))[0];
    expect(page).toContain('Restoration notice');
    expect(page).toContain('Reviewed developments');
    expect(page).toContain('<time datetime="2024-01-05">2024-01-05</time> · Recovery update');
    expect(page.match(/The official notice reports restored service\./g)).toHaveLength(1);
    expect(validateSnapshot(manifest, assets).index.incidents[0].disclosure).toEqual({ earliest: '2024-01-01', latest: '2024-01-01' });
    expect(await writeSnapshot(root, { ...input, generatedAt: '2024-01-07T00:00:00Z' })).toEqual(manifest);
    const changed = structuredClone(input);
    changed.dataset.incidents[0].claims[0].statement = 'Altered prior claim';
    changed.reviews[0].datasetFingerprint = fingerprintDataset(changed.dataset);
    await expect(writeSnapshot(root, changed)).rejects.toThrow('Prior detail incident changed or removed');
  });
  it('derives previous identities from the actual snapshot and refuses removal', async () => {
    const root = await directory(); await writeSnapshot(root, fixture(), { allowInitialize: true });
    const before = await readFile(join(root, 'manifest.json'), 'utf8');
    await expect(writeSnapshot(root, fixture('Example', 'other'))).rejects.toThrow('removal');
    expect(await readFile(join(root, 'manifest.json'), 'utf8')).toBe(before);
  });
  it('fails closed on corrupted old assets or a forged manifest', async () => {
    const root = await directory(); const manifest = await writeSnapshot(root, fixture(), { allowInitialize: true });
    const before = await readFile(join(root, 'manifest.json'), 'utf8');
    await writeFile(join(root, manifest.assets.index), '{}');
    await expect(writeSnapshot(root, fixture())).rejects.toThrow('asset hash');
    expect(await readFile(join(root, 'manifest.json'), 'utf8')).toBe(before);
    await writeFile(join(root, 'manifest.json'), '{"assets":{"index":"../../secret"}}');
    await expect(writeSnapshot(root, fixture())).rejects.toThrow();
  });
  it('refuses concurrent writers while a publication lock is held', async () => {
    const root = await directory(); await writeFile(join(root, '.publication.lock'), 'busy');
    await expect(writeSnapshot(root, fixture(), { allowInitialize: true })).rejects.toMatchObject({ code: 'EEXIST' });
  });
  it('refuses a corrupt immutable asset even during initialization', async () => {
    const root = await directory();
    const input = fixture();
    const candidate = buildSnapshot({ ...input, previousIncidentIds: [] });
    await writeFile(join(root, candidate.manifest.assets.index), 'wrong');
    await expect(writeSnapshot(root, input, { allowInitialize: true })).rejects.toThrow('different content');
    await expect(readFile(join(root, 'manifest.json'), 'utf8')).rejects.toMatchObject({ code: 'ENOENT' });
  });
  it('cannot initialize over a manifest that points to missing assets', async () => {
    const root = await directory();
    const manifest = await writeSnapshot(root, fixture(), { allowInitialize: true });
    await rm(join(root, manifest.assets.index));
    await expect(writeSnapshot(root, fixture(), { allowInitialize: true })).rejects.toMatchObject({ code: 'ENOENT' });
  });
  it('rejects changed retained records and time rollback while permitting an unchanged reissue', async () => {
    const root = await directory(); await writeSnapshot(root, fixture(), { allowInitialize: true });
    const before = await readFile(join(root, 'manifest.json'), 'utf8');
    await expect(writeSnapshot(root, fixture('Renamed'))).rejects.toThrow('changed or removed');
    const older = fixture(); older.generatedAt = '2024-01-03T12:00:00Z';
    await expect(writeSnapshot(root, older)).rejects.toThrow('must not move backwards');
    expect(await readFile(join(root, 'manifest.json'), 'utf8')).toBe(before);
    await expect(writeSnapshot(root, fixture())).resolves.toHaveProperty('schemaVersion', 1);
  });
  it('rejects changes to prior coverage until a review workflow exists', async () => {
    const root = await directory(); await writeSnapshot(root, fixture(), { allowInitialize: true });
    const before = await readFile(join(root, 'manifest.json'), 'utf8');
    const changed = fixture(); changed.coverage.description = 'Broader coverage';
    await expect(writeSnapshot(root, changed)).rejects.toThrow('reviewed coverage workflow');
    expect(await readFile(join(root, 'manifest.json'), 'utf8')).toBe(before);
  });
  it('preserves the last snapshot when coverage is unsupported or duplicated', async () => {
    const root = await directory(); await writeSnapshot(root, fixture(), { allowInitialize: true });
    const before = await readFile(join(root, 'manifest.json'), 'utf8');
    const unsupported = fixture(); unsupported.coverage.countries = ['AU', 'GB'];
    await expect(writeSnapshot(root, unsupported)).rejects.toThrow('unsupported country');
    const duplicate = fixture(); duplicate.coverage.countries = ['AU', 'AU'];
    await expect(writeSnapshot(root, duplicate)).rejects.toThrow('Duplicate coverage country');
    expect(await readFile(join(root, 'manifest.json'), 'utf8')).toBe(before);
  });
  it('allows new incidents while retaining every earlier record unchanged', async () => {
    const root = await directory(); await writeSnapshot(root, fixture(), { allowInitialize: true });
    const next = fixture();
    next.dataset.incidents.push({ ...structuredClone(next.dataset.incidents[0]), id: 'incident-2' });
    const fingerprint = fingerprintDataset(next.dataset);
    next.reviews[0].datasetFingerprint = fingerprint;
    next.reviews.push({ ...next.reviews[0], incidentId: 'incident-2' });
    await expect(writeSnapshot(root, next)).resolves.toHaveProperty('schemaVersion', 1);
  });
  it('refuses altered evidence and source records even when their IDs remain', async () => {
    const root = await directory(); await writeSnapshot(root, fixture(), { allowInitialize: true });
    const evidenceChange = fixture(); evidenceChange.dataset.evidence[0].sourceRecordId = 'changed-document';
    evidenceChange.reviews[0].datasetFingerprint = fingerprintDataset(evidenceChange.dataset);
    await expect(writeSnapshot(root, evidenceChange)).rejects.toThrow('Prior evidence changed or removed');
    const sourceChange = fixture(); sourceChange.dataset.sources[0].name = 'Renamed source';
    sourceChange.reviews[0].datasetFingerprint = fingerprintDataset(sourceChange.dataset);
    await expect(writeSnapshot(root, sourceChange)).rejects.toThrow('Prior source changed or removed');
  });
  it('reports a committed result distinctly when post-swap lock cleanup fails', async () => {
    const root = await directory();
    let error: unknown;
    try {
      await writeSnapshot(root, fixture(), { allowInitialize: true, beforeManifestSwap: async () => { await rm(join(root, '.publication.lock')); } });
    } catch (caught) { error = caught; }
    expect(error).toBeInstanceOf(PublicationCommittedError);
    expect((error as PublicationCommittedError).committed).toBe(true);
    expect(JSON.parse(await readFile(join(root, 'manifest.json'), 'utf8'))).toEqual((error as PublicationCommittedError).manifest);
  });
});
