import type { CanonicalDataset } from '../../src/domain/schema.ts';

export type IdentityLead = { names: string[]; title?: string; evidence: { url: string; sourceId: string; sourceRecordId: string }[] };
export const normaliseName = (value: string) => value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
const documentUrl = (value: string) => { const url = new URL(value); if (/\.pdf$/i.test(url.pathname) && /^#page=\d+$/i.test(url.hash)) url.hash = ''; return url.href; };
const recordKey = (sourceId: string, sourceRecordId: string) => JSON.stringify([sourceId, sourceRecordId]);
function tokens(value: string) { return normaliseName(value).replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); }

/** Shared candidate retrieval, never an identity decision. Document URLs may describe multiple events. */
export function buildIdentityIndex(dataset: CanonicalDataset) {
  const names = new Map<string, Set<string>>();
  const byOrg = new Map<string, Set<string>>();
  const byUrl = new Map<string, Set<string>>();
  const byRecord = new Map<string, Set<string>>();
  const add = (map: Map<string, Set<string>>, key: string, id: string) => {
    const values = map.get(key) ?? new Set<string>(); values.add(id); map.set(key, values);
  };
  for (const org of dataset.organisations) for (const name of [org.name, ...org.aliases]) add(names, normaliseName(name), org.id);
  const evidence = new Map(dataset.evidence.map(item => [item.id, item]));
  for (const incident of dataset.incidents) {
    for (const party of incident.parties) add(byOrg, party.organisationId, incident.id);
    const refs = new Set([...incident.evidenceIds, ...incident.parties.flatMap(p => p.evidenceIds), ...incident.claims.flatMap(p => p.evidenceIds), ...incident.impacts.flatMap(p => p.evidenceIds), ...incident.geographies.flatMap(p => p.evidenceIds)]);
    for (const ref of refs) {
      const item = evidence.get(ref);
      if (!item) throw new Error('Missing canonical evidence');
      add(byUrl, documentUrl(item.url), incident.id);
      add(byRecord, recordKey(item.sourceId, item.sourceRecordId), incident.id);
    }
  }
  return (lead: IdentityLead) => {
    const organisations = new Set<string>();
    const matches = new Map<string, Set<string>>();
    const mark = (ids: Iterable<string>, reason: string) => { for (const id of ids) add(matches, id, reason); };
    for (const name of lead.names) for (const id of names.get(normaliseName(name)) ?? []) organisations.add(id);
    mark([...organisations].flatMap(id => [...(byOrg.get(id) ?? [])]), 'organisation_name');
    if (lead.title) {
      const title = ' ' + tokens(lead.title) + ' ';
      for (const [name, ids] of names) {
        const phrase = tokens(name);
        if (phrase.length >= 5 && title.includes(' ' + phrase + ' ')) mark([...ids].flatMap(id => [...(byOrg.get(id) ?? [])]), 'organisation_title_mention');
      }
    }
    for (const item of lead.evidence) {
      mark(byUrl.get(documentUrl(item.url)) ?? [], 'evidence_url');
      mark(byRecord.get(recordKey(item.sourceId, item.sourceRecordId)) ?? [], 'source_record');
    }
    return { possibleOrganisationMatches: [...organisations].sort(), matchReasons: [...matches].map(([incidentId, reasons]) => ({ incidentId, reasons: [...reasons].sort() })).sort((a,b) => a.incidentId.localeCompare(b.incidentId)) };
  };
}
