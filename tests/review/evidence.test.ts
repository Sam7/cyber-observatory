import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { auditEvidence } from '../../ingestion/review/evidence';

it('reports verified, missing, unrecorded and altered evidence without treating hashes as approval', async () => {
  const root = await mkdtemp(join(tmpdir(), 'observatory-evidence-'));
  try {
    const content = Buffer.from('synthetic evidence'); const hash = createHash('sha256').update(content).digest('hex');
    const dataset = { schemaVersion: 1, sources: [{ id: 'source', name: 'Source', url: 'https://example.org/' }],
      evidence: ['matched', 'missing', 'unrecorded', 'changed'].map(id => ({ id, sourceId: 'source', sourceRecordId: id, url: `https://example.org/${id}`, published: null, observedAt: '2024-01-01T00:00:00Z', ...(id === 'unrecorded' ? {} : { contentHash: hash }) })),
      organisations: [], incidents: [{ id: 'incident', status: 'confirmed', disclosure: null, occurrence: null, detection: null, parties: [], claims: [], geographies: [], impacts: [], evidenceIds: ['matched', 'missing', 'unrecorded', 'changed'] }] };
    await writeFile(join(root, 'matched.bin'), content); await writeFile(join(root, 'unrecorded.bin'), content); await writeFile(join(root, 'changed.bin'), 'altered');
    const report = await auditEvidence(dataset, root);
    expect(report.records).toEqual([{ id: 'changed', status: 'hash_mismatch' }, { id: 'matched', status: 'verified_bytes' }, { id: 'missing', status: 'missing_file' }, { id: 'unrecorded', status: 'missing_hash' }]);
    expect(report.caveat).toContain('do not verify truth');
    expect(await readFile(join(root, 'changed.bin'), 'utf8')).toBe('altered');
  } finally { await rm(root, { recursive: true, force: true }); }
});
