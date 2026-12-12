import { CoverageSchema } from '../../src/domain/publication.ts';
import { createHash, randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { link, lstat, open, readFile, realpath, rename, unlink } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { z } from 'zod';
import { DateRangeSchema, EvidenceSchema, IncidentSchema, SectorSchema, SourceSchema } from '../../src/domain/schema.ts';
import { validatePublishedRelationships } from '../../src/domain/published-invariants.ts';
import { buildSnapshot, type SnapshotInput } from './snapshot.ts';

const sha = (bytes: string | Uint8Array) => createHash('sha256').update(bytes).digest('hex');
const id = z.string().regex(/^[a-z0-9][a-z0-9._:-]*$/);
const indexIncident = z.strictObject({
  id, disclosure: DateRangeSchema.nullable(),
  organisations: z.array(z.strictObject({ id, name: z.string().trim().min(1), role: z.enum(['victim', 'supplier', 'downstream', 'responder', 'other']), sector: SectorSchema.optional() })),
  geographies: z.array(z.strictObject({ role: z.enum(['headquarters', 'affected_geography', 'incident_location', 'actor_association', 'infrastructure_location']), country: z.string().regex(/^[A-Z]{2}$/), region: z.string().regex(/^[A-Z]{2}-[A-Z0-9]{1,3}$/).nullable() })),
});
const indexSchema = z.strictObject({ schemaVersion: z.literal(1), incidents: z.array(indexIncident).min(1) });
const detailsSchema = z.strictObject({ schemaVersion: z.literal(1), incidents: z.array(IncidentSchema).min(1), evidence: z.array(EvidenceSchema), sources: z.array(SourceSchema) });
export const manifestSchema = z.strictObject({
  schemaVersion: z.literal(1), datasetVersion: z.string().regex(/^[a-f0-9]{64}$/), generatedAt: z.iso.datetime({ offset: true }),
  coverage: CoverageSchema,
  assets: z.strictObject({ index: z.string().regex(/^index-[a-f0-9]{64}\.json$/), details: z.string().regex(/^details-[a-f0-9]{64}\.json$/) }),
  // Removal is deliberately unavailable until reviewed correction support exists.
  removals: z.array(z.unknown()).length(0),
});
type Manifest = z.output<typeof manifestSchema>;
type Candidate = ReturnType<typeof buildSnapshot>;
type ValidatedSnapshot = { manifest: Manifest; incidentIds: string[]; index: z.output<typeof indexSchema>; details: z.output<typeof detailsSchema> };
const json = (value: unknown) => `${JSON.stringify(value)}\n`;

export function validateSnapshot(rawManifest: unknown, assets: Record<string, string>): ValidatedSnapshot {
  const manifest = manifestSchema.parse(rawManifest);
  const { index: indexName, details: detailsName } = manifest.assets;
  for (const [name, kind] of [[indexName, 'index'], [detailsName, 'details']] as const) {
    if (typeof assets[name] !== 'string' || `${kind}-${sha(assets[name])}.json` !== name) throw new Error(`Invalid ${kind} asset hash`);
  }
  const index = indexSchema.parse(JSON.parse(assets[indexName]));
  const details = detailsSchema.parse(JSON.parse(assets[detailsName]));
  const indexIds = index.incidents.map(incident => incident.id).sort();
  const detailIds = details.incidents.map(incident => incident.id).sort();
  if (new Set(indexIds).size !== indexIds.length || new Set(detailIds).size !== detailIds.length || JSON.stringify(indexIds) !== JSON.stringify(detailIds)) throw new Error('Index and detail incident identities do not agree');
  const indexById = new Map(index.incidents.map(incident => [incident.id, incident]));
  for (const incident of details.incidents) {
    const entry = indexById.get(incident.id)!;
    if (stable(entry.disclosure) !== stable(incident.disclosure) || stable(entry.organisations.map(({ id, role, sector }) => ({ id, role, sector }))) !== stable(incident.parties.map(({ organisationId, role, sector }) => ({ id: organisationId, role, sector: sector?.category }))) || stable(entry.geographies) !== stable(incident.geographies.map(({ role, country, region }) => ({ role, country, region })))) throw new Error('Index and detail incident fields do not agree');
  }
  const evidenceIds = new Set(details.evidence.map(evidence => evidence.id));
  const sourceIds = new Set(details.sources.map(source => source.id));
  if (evidenceIds.size !== details.evidence.length || sourceIds.size !== details.sources.length || details.evidence.some(evidence => !sourceIds.has(evidence.sourceId))) throw new Error('Invalid source or evidence identities');
  for (const incident of details.incidents) {
    const refs = [...incident.evidenceIds, ...incident.parties.flatMap(p => p.evidenceIds), ...incident.claims.flatMap(c => c.evidenceIds), ...incident.geographies.flatMap(g => g.evidenceIds), ...incident.impacts.flatMap(i => i.evidenceIds)];
    if (refs.some(ref => !evidenceIds.has(ref))) throw new Error('Missing incident evidence');
  }
  validatePublishedRelationships(index, details);
  const indexHash = indexName.slice(6, -5); const detailsHash = detailsName.slice(8, -5);
  if (sha(json({ indexHash, detailsHash, coverage: manifest.coverage, removals: manifest.removals })) !== manifest.datasetVersion) throw new Error('Manifest dataset version mismatch');
  return { manifest, incidentIds: indexIds, index, details };
}
async function readRegular(path: string): Promise<string> {
  const info = await lstat(path);
  if (!info.isFile() || info.isSymbolicLink() || info.size > 30_000_000) throw new Error(`Expected bounded regular file: ${path}`);
  const contents = await readFile(path, 'utf8');
  if (Buffer.byteLength(contents, 'utf8') > 30_000_000) throw new Error(`File exceeds size limit: ${path}`);
  return contents;
}
async function loadPrevious(root: string, allowInitialize: boolean): Promise<ValidatedSnapshot | null> {
  let raw: string;
  try { raw = await readRegular(join(root, 'manifest.json')); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT' && allowInitialize) return null;
    throw error;
  }
  const parsed: unknown = JSON.parse(raw);
  // The checked-in pilot marker is replaceable only as an explicit initialization.
  if (z.strictObject({ state: z.literal('pilot') }).safeParse(parsed).success) {
    if (allowInitialize) return null;
    throw new Error('Pilot marker is not a published snapshot; explicit initialization is required');
  }
  const manifest = manifestSchema.parse(parsed);
  const assets: Record<string, string> = {};
  for (const name of [manifest.assets.index, manifest.assets.details]) assets[name] = await readRegular(join(root, name));
  return validateSnapshot(manifest, assets);
}
function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    return `{${Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([key, item]) => `${JSON.stringify(key)}:${stable(item)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}
/** Compare verified local releases without making publication or authenticity decisions. */
export async function compareSnapshots(beforePath: string, afterPath: string) {
  if (!isAbsolute(beforePath) || !isAbsolute(afterPath)) throw new Error('Snapshot directories must be absolute');
  const before = await loadPrevious(await realpath(beforePath), false);
  const after = await loadPrevious(await realpath(afterPath), false);
  if (!before || !after) throw new Error('Both directories must contain a published snapshot');
  function changes<T extends { id: string }>(oldItems: T[], newItems: T[]) {
    const oldById = new Map(oldItems.map(item => [item.id, item]));
    const newById = new Map(newItems.map(item => [item.id, item]));
    return {
      added: [...newById.keys()].filter(id => !oldById.has(id)).sort(),
      removed: [...oldById.keys()].filter(id => !newById.has(id)).sort(),
      changed: [...oldById.keys()].filter(id => newById.has(id) && stable(oldById.get(id)) !== stable(newById.get(id))).sort(),
    };
  }
  return {
    before: { datasetVersion: before.manifest.datasetVersion, generatedAt: before.manifest.generatedAt },
    after: { datasetVersion: after.manifest.datasetVersion, generatedAt: after.manifest.generatedAt },
    coverageChanged: stable(before.manifest.coverage) !== stable(after.manifest.coverage),
    timestampMovedBackwards: Date.parse(after.manifest.generatedAt) < Date.parse(before.manifest.generatedAt),
    indexIncidents: changes(before.index.incidents, after.index.incidents),
    incidents: changes(before.details.incidents, after.details.incidents),
    evidence: changes(before.details.evidence, after.details.evidence),
    sources: changes(before.details.sources, after.details.sources),
  };
}
/** Retained records cannot change without a separately reviewed correction workflow. */
function ensureAppendOnly(previous: ValidatedSnapshot, next: ValidatedSnapshot): void {
  if (Date.parse(next.manifest.generatedAt) < Date.parse(previous.manifest.generatedAt)) throw new Error('Snapshot generation time must not move backwards');
  if (stable(previous.manifest.coverage) !== stable(next.manifest.coverage)) throw new Error('Coverage changed; reviewed coverage workflow required');
  const sets = [
    ['index incident', previous.index.incidents, next.index.incidents],
    ['detail incident', previous.details.incidents, next.details.incidents],
    ['evidence', previous.details.evidence, next.details.evidence],
    ['source', previous.details.sources, next.details.sources],
  ] as const;
  for (const [label, oldItems, newItems] of sets) {
    const byId = new Map<string, unknown>(newItems.map(item => [item.id, item]));
    for (const item of oldItems) {
      const replacement = byId.get(item.id);
      if (replacement === undefined || stable(item) !== stable(replacement)) throw new Error(`Prior ${label} changed or removed; correction workflow required`);
    }
  }
}
/** Read-only preflight; writeSnapshot repeats all checks under its lock. */
export async function planSnapshot(rootPath: string, input: Omit<SnapshotInput, 'previousIncidentIds'>, allowInitialize = false): Promise<Candidate['manifest']> {
  if (!isAbsolute(rootPath)) throw new Error('Snapshot directory must be absolute');
  const root = await realpath(rootPath);
  const previous = await loadPrevious(root, allowInitialize);
  const candidate = buildSnapshot({ ...input, previousIncidentIds: previous?.incidentIds ?? [] });
  const checked = validateSnapshot(candidate.manifest, candidate.assets);
  if (previous) ensureAppendOnly(previous, checked);
  return candidate.manifest;
}
async function writeSynced(path: string, content: string): Promise<void> {
  const file = await open(path, constants.O_CREAT | constants.O_EXCL | constants.O_WRONLY, 0o644);
  try { await file.writeFile(content, 'utf8'); await file.sync(); } finally { await file.close(); }
}
async function stageImmutable(root: string, name: string, content: string): Promise<void> {
  const target = join(root, name);
  const temp = join(root, `.asset-${randomUUID()}.tmp`);
  try {
    await writeSynced(temp, content);
    try { await link(temp, target); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
      if (await readRegular(target) !== content) throw new Error('Existing immutable asset has different content', { cause: error });
    }
  } finally { await unlink(temp).catch(() => {}); }
}

/** The manifest swap succeeded, but cleanup failed. Inspect the manifest before retrying. */
export class PublicationCommittedError extends Error {
  readonly committed = true;
  readonly manifest: Candidate['manifest'];
  constructor(manifest: Candidate['manifest'], cause: unknown) {
    super('Snapshot committed, but publication lock cleanup failed; inspect manifest before retrying', { cause });
    this.name = 'PublicationCommittedError';
    this.manifest = manifest;
  }
}

/**
 * Local writer foundation. The caller must supply a trusted, private directory and
 * authenticated review inputs. This function never deploys or grants publication rights.
 * A nonempty stale lock must be investigated and removed manually after a crash.
 */
export async function writeSnapshot(rootPath: string, input: Omit<SnapshotInput, 'previousIncidentIds'>, options: { allowInitialize?: boolean; beforeManifestSwap?: () => Promise<void> } = {}): Promise<Candidate['manifest']> {
  if (!isAbsolute(rootPath)) throw new Error('Snapshot directory must be absolute');
  const root = await realpath(rootPath);
  const lockPath = join(root, '.publication.lock');
  const lock = await open(lockPath, constants.O_CREAT | constants.O_EXCL | constants.O_WRONLY, 0o600);
  let tempManifest: string | undefined;
  let committed: Candidate['manifest'] | undefined;
  let failure: unknown;
  let failed = false;
  const cleanupErrors: unknown[] = [];
  try {
    const previous = await loadPrevious(root, options.allowInitialize === true);
    const candidate = buildSnapshot({ ...input, previousIncidentIds: previous?.incidentIds ?? [] });
    const checked = validateSnapshot(candidate.manifest, candidate.assets);
    if (previous) ensureAppendOnly(previous, checked);
    for (const name of [checked.manifest.assets.index, checked.manifest.assets.details]) await stageImmutable(root, name, candidate.assets[name]);
    tempManifest = join(root, `.manifest-${randomUUID()}.tmp`);
    await writeSynced(tempManifest, json(checked.manifest));
    await options.beforeManifestSwap?.();
    await rename(tempManifest, join(root, 'manifest.json'));
    tempManifest = undefined;
    committed = candidate.manifest;
  } catch (error) {
    failure = error;
    failed = true;
  } finally {
    if (tempManifest) await unlink(tempManifest).catch(() => {});
    try { await lock.close(); } catch (error) { cleanupErrors.push(error); }
    try { await unlink(lockPath); } catch (error) { cleanupErrors.push(error); }
  }
  if (cleanupErrors.length) {
    if (committed) throw new PublicationCommittedError(committed, new AggregateError(cleanupErrors));
    throw new AggregateError(failed ? [failure, ...cleanupErrors] : cleanupErrors, 'Snapshot did not commit and lock cleanup failed');
  }
  if (failed) throw failure;
  if (!committed) throw new Error('Snapshot did not commit');
  return committed;
}
