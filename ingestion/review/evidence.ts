import { createHash } from 'node:crypto';
import { lstat, readFile, realpath } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { CanonicalDatasetSchema } from '../../src/domain/schema.ts';

type EvidenceStatus = 'verified_bytes' | 'missing_hash' | 'missing_file' | 'hash_mismatch' | 'unsupported_filename';
/** Inspect references without opening HTML or deciding whether evidence is true or publishable. */
export async function auditEvidence(rawDataset: unknown, directory: string) {
  if (!isAbsolute(directory)) throw new Error('Evidence directory must be absolute');
  const root = await realpath(directory);
  const dataset = CanonicalDatasetSchema.parse(rawDataset);
  const ids = new Set(dataset.incidents.flatMap(incident => [
    ...incident.evidenceIds, ...incident.parties.flatMap(item => item.evidenceIds), ...incident.claims.flatMap(item => item.evidenceIds),
    ...incident.geographies.flatMap(item => item.evidenceIds), ...incident.impacts.flatMap(item => item.evidenceIds),
  ]));
  const records: { id: string; status: EvidenceStatus }[] = [];
  let totalBytes = 0;
  for (const id of [...ids].sort()) {
    const evidence = dataset.evidence.find(item => item.id === id)!;
    if (!/^[a-z0-9][a-z0-9._-]*$/.test(id)) { records.push({ id, status: 'unsupported_filename' }); continue; }
    const path = join(root, `${id}.bin`);
    let info;
    try { info = await lstat(path); }
    catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') { records.push({ id, status: 'missing_file' }); continue; } throw error; }
    if (!info.isFile() || info.isSymbolicLink() || info.size > 10_000_000) throw new Error(`Expected bounded regular evidence file: ${id}`);
    totalBytes += info.size;
    if (totalBytes > 100_000_000) throw new Error('Evidence snapshots exceed aggregate size limit');
    if (!evidence.contentHash) { records.push({ id, status: 'missing_hash' }); continue; }
    const bytes = await readFile(path);
    if (bytes.byteLength > 10_000_000) throw new Error(`Evidence file exceeds size limit: ${id}`);
    records.push({ id, status: createHash('sha256').update(bytes).digest('hex') === evidence.contentHash ? 'verified_bytes' : 'hash_mismatch' });
  }
  return { referenced: records.length, records, caveat: 'Matching hashes establish byte consistency only; they do not verify truth, rights, authenticity or publication approval.' };
}
