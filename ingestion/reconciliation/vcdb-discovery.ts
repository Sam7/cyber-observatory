import { extractVcdbMetadata } from '../sources/vcdb-metadata.ts';
import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { z } from 'zod';
import { CanonicalDatasetSchema } from '../../src/domain/schema.ts';
import { VcdbIndexSchema, openZip, readEntry } from '../sources/vcdb.ts';
import { fingerprintDataset } from '../publication/eligibility.ts';

// This creates leads only. A name is neither evidence of identity nor permission to publish.
const normalise = (value: string) => value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/\s+/g, ' ');
const victimField = z.object({ victim: z.object({ victim_id: z.string().nullish() }).optional() });

export async function discoverVcdbLeads(path: string, rawIndex: unknown, rawDataset: unknown, includeMetadata = false) {
  const index = VcdbIndexSchema.parse(rawIndex);
  const dataset = CanonicalDatasetSchema.parse(rawDataset);
  const info = await stat(path);
  if (!info.isFile() || info.size > 200_000_000) throw new Error('Invalid or oversized archive');
  const hash = createHash('sha256').update(await readFile(path)).digest('hex');
  if (hash !== index.source.archiveSha256) throw new Error('Archive checksum does not match the source index');
  const organisations = new Map(dataset.organisations.map(item => [item.id, item]));
  const patterns = dataset.incidents.flatMap(incident => incident.parties.filter(p => p.role === 'victim').flatMap(party => {
    const org = organisations.get(party.organisationId)!;
    return [org.name, ...org.aliases].map(normalise).filter(name => name.replace(/ /g, '').length >= 4).map(name => ({ incidentId: incident.id, name }));
  }));
  const expected = new Map(index.candidates.map(item => [item.sourceRecordId.toLowerCase(), item]));
  const seen = new Set<string>();
  const matches = new Set<string>();
  const metadata: {sourceRecordId:string;actions:readonly string[];attributes:readonly string[];industryCode:string|null}[] = [];
  let entries = 0; let totalBytes = 0;
  const prefix = `VCDB-${index.source.revision}/data/json/validated/`;
  const zip = await openZip(path);
  try {
    await new Promise<void>((resolve, reject) => {
      zip.on('error', reject); zip.on('end', resolve);
      zip.on('entry', entry => { void (async () => {
        if (++entries > 50_000) throw new Error('Archive contains too many entries');
        const name = entry.fileName;
        const sourceId = name.toLowerCase().startsWith(prefix.toLowerCase()) && name.toLowerCase().endsWith('.json') ? name.slice(prefix.length, -5).toLowerCase() : '';
        if (!expected.has(sourceId)) { zip.readEntry(); return; }
        if (seen.has(sourceId)) throw new Error('Duplicate source record ID');
        seen.add(sourceId); totalBytes += entry.uncompressedSize;
        if (entry.uncompressedSize > 1_000_000 || totalBytes > 150_000_000) throw new Error('Archive data exceeds limits');
        const raw: unknown = JSON.parse((await readEntry(zip, entry)).toString('utf8'));
        if (includeMetadata) metadata.push({sourceRecordId:sourceId,...extractVcdbMetadata(raw)});
        const victim = normalise(victimField.parse(raw).victim?.victim_id ?? '');
        for (const pattern of patterns) if (` ${victim} `.includes(` ${pattern.name} `)) matches.add(`${pattern.incidentId}\t${sourceId}`);
        zip.readEntry();
      })().catch(reject); });
      zip.readEntry();
    });
  } finally { zip.close(); }
  if (seen.size !== expected.size) throw new Error(`Archive is missing indexed source records (${seen.size}/${expected.size})`);
  return {
    sourceRevision: index.source.revision, archiveSha256: hash,
    indexFingerprint: createHash('sha256').update(JSON.stringify(index)).digest('hex'),
    datasetFingerprint: fingerprintDataset(dataset), indexedCandidates: expected.size,
    leads: [...matches].sort().map(pair => { const [incidentId, sourceRecordId] = pair.split('\t'); return { incidentId, sourceRecordId, reviewStatus: 'review_required' as const }; }),
    metadata: metadata.sort((a,b)=>a.sourceRecordId.localeCompare(b.sourceRecordId)),
    caveat: 'Name matches are review leads, not incident identity or publication approval. Source names and references are withheld.',
  };
}
