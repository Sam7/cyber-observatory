import { mkdtemp, rm } from 'node:fs/promises';
import { createWriteStream, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { ZipFile } from 'yazl';
import { afterEach, describe, expect, it } from 'vitest';
import { indexVcdbArchive, VcdbIndexSchema } from '../../ingestion/sources/vcdb';
import { discoverVcdbLeads } from '../../ingestion/reconciliation/vcdb-discovery';
const revision = 'a'.repeat(40);
const ids = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222', '33333333-3333-4333-8333-333333333333'];
const roots: string[] = [];
afterEach(async () => { for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true }); });
async function archive(entries: { name: string; content: string }[]) {
  const root = await mkdtemp(join(tmpdir(), 'vcdb-test-')); roots.push(root);
  const file = join(root, 'input.zip'); const zip = new ZipFile();
  for (const entry of entries) zip.addBuffer(Buffer.from(entry.content), `VCDB-${revision}/data/json/validated/${entry.name}`);
  const done = pipeline(zip.outputStream, createWriteStream(file)); zip.end(); await done; return file;
}
const record = (fileId: string, options: { incidentId?: string; country?: string; masterId?: string; day?: number } = {}) => JSON.stringify({ incident_id: options.incidentId ?? fileId, victim: { country: [options.country ?? 'AU'], victim_id: 'UNREVIEWED NAME' }, timeline: { incident: { year: 2020, month: 2, ...(options.day ? { day: options.day } : {}) } }, reference: 'https://untrusted.example/private-path', plus: { master_id: options.masterId, analysis_status: 'Finalized' } });
describe('VCDB review index', () => {
  it('accounts for records, preserves master identity and never exports unreviewed names or links', async () => {
    const file = await archive([
      { name: `${ids[0]}.json`, content: record(ids[0], { incidentId: ids[1], masterId: ids[0] }) },
      { name: `${ids[1]}.json`, content: record(ids[1], { country: 'US' }) },
      { name: `${ids[2]}.json`, content: record(ids[2], { day: 30 }) },
      { name: 'unusual copy.json', content: '{}' },
    ]);
    const result = await indexVcdbArchive(file, revision);
    expect(result.counts).toEqual({ validatedFiles: 4, excludedFilename: 1, outsideScope: 1, candidates: 1, quarantined: 1 });
    expect(result.candidates[0]).toMatchObject({ sourceRecordId: ids[0], incidentRecordId: ids[1], occurrence: { year: 2020, month: 2, day: null }, reviewStatus: 'review_required' });
    expect(result.quarantine[0].reason).toBe('invalid_incident_date');
    expect(JSON.stringify(result)).not.toContain('UNREVIEWED NAME');
    expect(JSON.stringify(result)).not.toContain('untrusted.example');
    expect(VcdbIndexSchema.safeParse({ ...result, counts: { ...result.counts, candidates: 999 } }).success).toBe(false);
    expect(await indexVcdbArchive(file, revision)).toEqual(result);
  });
  it('fails closed on duplicate record IDs and unrecognised revision', async () => {
    const file = await archive([{ name: `${ids[0]}.json`, content: record(ids[0]) }, { name: `${ids[0].toUpperCase()}.json`, content: record(ids[0]) }]);
    await expect(indexVcdbArchive(file, revision)).rejects.toThrow('Duplicate source record ID');
    await expect(indexVcdbArchive(file, 'invalid')).rejects.toThrow('source revision');
  });
  it('discovers review-only matches without exporting source names or links and rejects a different archive', async () => {
    const file = await archive([{ name: `${ids[0]}.JSON`, content: record(ids[0]) }]);
    const index = await indexVcdbArchive(file, revision);
    const dataset = JSON.parse(readFileSync('data/review/canonical-draft.json', 'utf8'));
    dataset.organisations.find((item: { id: string }) => item.id === 'org-optus').name = 'Unreviewed Name';
    const result = await discoverVcdbLeads(file, index, dataset);
    expect(result.leads).toEqual([{ incidentId: 'incident-optus-2022', sourceRecordId: ids[0], reviewStatus: 'review_required' }]);
    expect(JSON.stringify(result)).not.toContain('UNREVIEWED NAME');
    expect(JSON.stringify(result)).not.toContain('untrusted.example');
    const wrongIndex = { ...index, source: { ...index.source, archiveSha256: '0'.repeat(64) } };
    await expect(discoverVcdbLeads(file, wrongIndex, dataset)).rejects.toThrow('checksum');
  });
});
