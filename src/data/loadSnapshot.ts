import { hasSupportedCoverage } from '../domain/publication';
import { publishedOrganisations, validatePublishedRelationships } from '../domain/published-invariants';
import { PublishedDetailsSchema, PublishedIndexSchema, PublishedManifestSchema, type PublishedDetails, type PublishedIndex, type PublishedManifest } from '../domain/published-snapshot';
const encoder = new TextEncoder();
export async function hash(bytes: Uint8Array): Promise<string> {
  const input = Uint8Array.from(bytes);
  const digest = await crypto.subtle.digest('SHA-256', input);
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}
async function readBody(response: Response, maxBytes: number): Promise<Uint8Array> {
  const declared = response.headers.get('content-length');
  if (declared && (!/^\d+$/.test(declared) || Number(declared) > maxBytes)) throw new Error('Data asset exceeds size limit');
  if (!response.body) throw new Error('Data asset is empty');
  const reader = response.body.getReader(); const chunks: Uint8Array[] = []; let size = 0;
  try {
    while (true) { const { done, value } = await reader.read(); if (done) break; size += value.length; if (size > maxBytes) { await reader.cancel(); throw new Error('Data asset exceeds size limit'); } chunks.push(value); }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return bytes;
}
export async function readJson(url: string, signal: AbortSignal, maxBytes: number): Promise<{ bytes: Uint8Array; json: unknown }> {
  const response = await fetch(url, { signal, redirect: 'error' });
  if (!response.ok) throw new Error(`Data request failed (${response.status})`);
  const bytes = await readBody(response, maxBytes);
  return { bytes, json: JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as unknown };
}
async function asset(base: string, name: string, signal: AbortSignal, maxBytes: number) {
  const data = await readJson(`${base}data/${name}`, signal, maxBytes);
  const expected = name.slice(name.indexOf('-') + 1, -5);
  if (await hash(data.bytes) !== expected) throw new Error('Data asset hash mismatch');
  return data.json;
}
export type LoadedSnapshot = { manifest: PublishedManifest; index: PublishedIndex };
/** An explicit sentinel selects the labelled pilot. Missing or corrupt manifests fail closed. */
export async function loadPublishedSnapshot(base: string, signal: AbortSignal): Promise<LoadedSnapshot | null> {
  const response = await fetch(`${base}data/manifest.json`, { signal, cache: 'no-cache', redirect: 'error' });
  if (!response.ok) throw new Error(`Manifest request failed (${response.status})`);
  const text = new TextDecoder('utf-8', { fatal: true }).decode(await readBody(response, 100_000));
  const raw: unknown = JSON.parse(text);
  if (raw && typeof raw === 'object' && Object.keys(raw).length === 1 && 'state' in raw && raw.state === 'pilot') return null;
  const manifest = PublishedManifestSchema.parse(raw);
  if (!hasSupportedCoverage(manifest.coverage.countries)) throw new Error('Snapshot coverage includes an unsupported country');
  const indexHash = manifest.assets.index.slice(6, -5); const detailsHash = manifest.assets.details.slice(8, -5);
  const semantic = `${JSON.stringify({ indexHash, detailsHash, coverage: manifest.coverage, removals: manifest.removals })}\n`;
  if (await hash(encoder.encode(semantic)) !== manifest.datasetVersion) throw new Error('Manifest version mismatch');
  const index = PublishedIndexSchema.parse(await asset(base, manifest.assets.index, signal, 10_000_000));
  if (new Set(index.incidents.map(item => item.id)).size !== index.incidents.length) throw new Error('Duplicate incident identity');
  publishedOrganisations(index);
  return { manifest, index };
}
/** Details are loaded only after selection and must belong to the loaded index. */
export async function loadPublishedDetails(base: string, snapshot: LoadedSnapshot, signal: AbortSignal): Promise<PublishedDetails> {
  const details = PublishedDetailsSchema.parse(await asset(base, snapshot.manifest.assets.details, signal, 30_000_000));
  const indexIds = snapshot.index.incidents.map(item => item.id).sort();
  const detailIds = details.incidents.map(item => item.id).sort();
  if (new Set(detailIds).size !== detailIds.length || JSON.stringify(indexIds) !== JSON.stringify(detailIds)) throw new Error('Snapshot identity mismatch');
  const evidence = new Set(details.evidence.map(item => item.id));
  const sources = new Set(details.sources.map(item => item.id));
  if (evidence.size !== details.evidence.length || sources.size !== details.sources.length || details.evidence.some(item => !sources.has(item.sourceId))) throw new Error('Invalid snapshot evidence');
  for (const incident of details.incidents) {
    const summary = snapshot.index.incidents.find(item => item.id === incident.id)!;
    const parties = incident.parties.map(({ organisationId, role, sector }) => ({ id: organisationId, role, sector: sector?.category }));
    const indexedParties = summary.organisations.map(({ id, role, sector }) => ({ id, role, sector }));
    const geography = incident.geographies.map(({ role, country, region }) => ({ role, country, region }));
    if (JSON.stringify(summary.disclosure) !== JSON.stringify(incident.disclosure) || JSON.stringify(indexedParties) !== JSON.stringify(parties) || JSON.stringify(summary.geographies) !== JSON.stringify(geography)) throw new Error('Snapshot index and details disagree');
    if (incident.status !== 'confirmed' || incident.claims.some(claim => claim.status !== 'confirmed')) throw new Error('Snapshot contains a record outside the publication policy');
    const refs = [...incident.evidenceIds, ...incident.parties.flatMap(p => p.evidenceIds), ...incident.claims.flatMap(c => c.evidenceIds), ...incident.geographies.flatMap(g => g.evidenceIds), ...incident.impacts.flatMap(i => i.evidenceIds)];
    if (refs.some(id => !evidence.has(id))) throw new Error('Incident references missing evidence');
  }
  validatePublishedRelationships(snapshot.index, details);
  return details;
}
