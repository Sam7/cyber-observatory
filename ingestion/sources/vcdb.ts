import { createHash } from 'node:crypto';
import { stat, readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import * as yauzl from 'yauzl';
import { z } from 'zod';

const recordSchema = z.object({
  incident_id: z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i),
  victim: z.object({ country: z.array(z.string()).optional(), victim_id: z.string().nullish() }).optional(),
  timeline: z.object({ incident: z.object({ year: z.number().int().min(1900).max(2100).optional(), month: z.number().int().min(1).max(12).optional(), day: z.number().int().min(1).max(31).optional() }).optional() }).optional(),
  reference: z.string().nullish(),
  plus: z.object({ analysis_status: z.string().nullish(), master_id: z.string().nullish() }).optional(),
});
const uuid = '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}';
const revisionPattern = /^[a-f0-9]{40}$/;
type Candidate = { sourceRecordId: string; incidentRecordId: string; countries: string[]; occurrence: { year: number; month: number | null; day: number | null } | null; sourceStatus: string | null; hasNameField: boolean; hasReferenceField: boolean; reviewStatus: 'review_required' };
export type VcdbIndex = { source: { id: 'vcdb'; revision: string; archiveSha256: string; licence: 'CC-BY-SA-4.0'; sourceUrl: string; notice: string }; counts: { validatedFiles: number; excludedFilename: number; outsideScope: number; candidates: number; quarantined: number }; candidates: Candidate[]; quarantine: { sourceRecordId: string; reason: string }[] };
const opaqueId = z.string().regex(new RegExp(`^${uuid}$`, 'i'));
export const VcdbIndexSchema = z.strictObject({
  source: z.strictObject({ id: z.literal('vcdb'), revision: z.string().regex(revisionPattern), archiveSha256: z.string().regex(/^[a-f0-9]{64}$/), licence: z.literal('CC-BY-SA-4.0'), sourceUrl: z.literal('https://github.com/vz-risk/VCDB'), notice: z.string().min(1) }),
  counts: z.strictObject({ validatedFiles: z.number().int().nonnegative(), excludedFilename: z.number().int().nonnegative(), outsideScope: z.number().int().nonnegative(), candidates: z.number().int().nonnegative(), quarantined: z.number().int().nonnegative() }),
  candidates: z.array(z.strictObject({ sourceRecordId: opaqueId, incidentRecordId: opaqueId, countries: z.array(z.enum(['AU', 'NZ'])).min(1), occurrence: z.strictObject({ year: z.number().int().min(1900).max(2100), month: z.number().int().min(1).max(12).nullable(), day: z.number().int().min(1).max(31).nullable() }).nullable(), sourceStatus: z.enum(['First pass', 'Reviewed', 'Finalized']).nullable(), hasNameField: z.boolean(), hasReferenceField: z.boolean(), reviewStatus: z.literal('review_required') })),
  quarantine: z.array(z.strictObject({ sourceRecordId: opaqueId, reason: z.enum(['invalid_schema', 'invalid_json', 'missing_country', 'record_id_mismatch', 'invalid_incident_date', 'unreadable_record']) })),
}).superRefine((value, context) => {
  const counts = value.counts;
  if (counts.validatedFiles !== counts.excludedFilename + counts.outsideScope + counts.candidates + counts.quarantined || counts.candidates !== value.candidates.length || counts.quarantined !== value.quarantine.length) context.addIssue({ code: 'custom', path: ['counts'], message: 'Source accounting does not reconcile' });
  const ids = [...value.candidates.map(item => item.sourceRecordId.toLowerCase()), ...value.quarantine.map(item => item.sourceRecordId.toLowerCase())];
  if (new Set(ids).size !== ids.length) context.addIssue({ code: 'custom', message: 'Duplicate source identifier' });
  value.candidates.forEach((item, index) => {
    if (new Set(item.countries).size !== item.countries.length) context.addIssue({ code: 'custom', path: ['candidates', index, 'countries'], message: 'Duplicate country' });
    const date = item.occurrence;
    if (date?.day && (!date.month || !z.iso.date().safeParse(`${date.year}-${String(date.month).padStart(2, '0')}-${String(date.day).padStart(2, '0')}`).success)) context.addIssue({ code: 'custom', path: ['candidates', index, 'occurrence'], message: 'Invalid occurrence date' });
  });
});
function recordDate(value: { year?: number; month?: number; day?: number } | undefined): Candidate['occurrence'] {
  if (!value?.year) { if (value?.month || value?.day) throw new Error('invalid_incident_date'); return null; }
  if (!value.month) { if (value.day) throw new Error('invalid_incident_date'); return { year: value.year, month: null, day: null }; }
  if (!value.day) return { year: value.year, month: value.month, day: null };
  const date = new Date(Date.UTC(value.year, value.month - 1, value.day));
  if (date.getUTCFullYear() !== value.year || date.getUTCMonth() + 1 !== value.month || date.getUTCDate() !== value.day) throw new Error('invalid_incident_date');
  return { year: value.year, month: value.month, day: value.day };
}
export function openZip(path: string): Promise<yauzl.ZipFile> {
  return new Promise((resolve, reject) => yauzl.open(path, { lazyEntries: true, autoClose: false }, (error, zip) => error || !zip ? reject(error ?? new Error('Cannot open archive')) : resolve(zip)));
}
export function readEntry(zip: yauzl.ZipFile, entry: yauzl.Entry): Promise<Buffer> {
  return new Promise((resolve, reject) => zip.openReadStream(entry, (error, stream) => {
    if (error || !stream) { reject(error ?? new Error('Cannot read entry')); return; }
    const chunks: Buffer[] = []; let length = 0;
    stream.on('data', (chunk: Buffer) => { length += chunk.length; if (length > 1_000_000) stream.destroy(new Error('Record exceeds size limit')); else chunks.push(chunk); });
    stream.on('end', () => resolve(Buffer.concat(chunks))); stream.on('error', reject);
  }));
}
/** Inspect a pinned local archive without executing or extracting its contents. */
export async function indexVcdbArchive(path: string, revision: string): Promise<VcdbIndex> {
  if (!revisionPattern.test(revision)) throw new Error('Expected exact 40-character source revision');
  const info = await stat(path); if (!info.isFile() || info.size > 200_000_000) throw new Error('Invalid or oversized archive');
  const archiveSha256 = createHash('sha256').update(await readFile(path)).digest('hex');
  const zip = await openZip(path);
  const expected = new RegExp(`^VCDB-${revision}/data/json/validated/(${uuid})\\.json$`, 'i');
  const candidates: Candidate[] = []; const quarantine: { sourceRecordId: string; reason: string }[] = [];
  const validatedPath = new RegExp(`^VCDB-${revision}/data/json/validated/[^/]+\\.json$`, 'i');
  const seen = new Set<string>(); let validatedFiles = 0; let excludedFilename = 0; let outsideScope = 0; let totalBytes = 0; let entries = 0;
  try {
    await new Promise<void>((resolve, reject) => {
      zip.on('error', reject); zip.on('end', resolve);
      zip.on('entry', entry => {
        void (async () => {
          entries++; if (entries > 50_000) throw new Error('Archive contains too many entries');
          if (!validatedPath.test(entry.fileName)) { zip.readEntry(); return; }
          validatedFiles++;
          const match = entry.fileName.match(expected);
          if (!match) { excludedFilename++; zip.readEntry(); return; }
          const sourceRecordId = match[1].toLowerCase();
          if (seen.has(sourceRecordId)) throw new Error('Duplicate source record ID');
          seen.add(sourceRecordId);
          totalBytes += entry.uncompressedSize;
          if (entry.uncompressedSize > 1_000_000 || totalBytes > 150_000_000) throw new Error('Archive data exceeds limits');
          try {
            const raw: unknown = JSON.parse((await readEntry(zip, entry)).toString('utf8'));
            const countryProbe = z.object({ victim: z.object({ country: z.array(z.string()).optional() }).optional() }).parse(raw);
            if (!countryProbe.victim?.country?.length) throw new Error('missing_country');
            const countries = [...new Set((countryProbe.victim?.country ?? []).filter(code => code === 'AU' || code === 'NZ'))].sort();
            if (!countries.length) { outsideScope++; zip.readEntry(); return; }
            const parsed = recordSchema.parse(raw);
            if (parsed.incident_id.toLowerCase() !== sourceRecordId && parsed.plus?.master_id?.toLowerCase() !== sourceRecordId) throw new Error('record_id_mismatch');
            const status = parsed.plus?.analysis_status;
            candidates.push({ sourceRecordId, incidentRecordId: parsed.incident_id.toLowerCase(), countries, occurrence: recordDate(parsed.timeline?.incident), sourceStatus: status && ['First pass', 'Reviewed', 'Finalized'].includes(status) ? status : null, hasNameField: Boolean(parsed.victim?.victim_id?.trim()), hasReferenceField: Boolean(parsed.reference?.trim()), reviewStatus: 'review_required' });
          } catch (error) {
            const reason = error instanceof z.ZodError ? 'invalid_schema' : error instanceof SyntaxError ? 'invalid_json' : error instanceof Error && ['missing_country', 'record_id_mismatch', 'invalid_incident_date'].includes(error.message) ? error.message : 'unreadable_record';
            quarantine.push({ sourceRecordId, reason });
          }
          zip.readEntry();
        })().catch(reject);
      });
      zip.readEntry();
    });
  } finally { zip.close(); }
  if (!validatedFiles) throw new Error(`No validated records found for revision in ${basename(path)}`);
  candidates.sort((a, b) => a.sourceRecordId.localeCompare(b.sourceRecordId)); quarantine.sort((a, b) => a.sourceRecordId.localeCompare(b.sourceRecordId));
  return VcdbIndexSchema.parse({ source: { id: 'vcdb', revision, archiveSha256, licence: 'CC-BY-SA-4.0', sourceUrl: 'https://github.com/vz-risk/VCDB', notice: 'Derived index; attribution and share-alike apply. Occurrence dates are not disclosure dates. References and names are withheld pending review; no claim is approved for publication.' }, counts: { validatedFiles, excludedFilename, outsideScope, candidates: candidates.length, quarantined: quarantine.length }, candidates, quarantine });
}
