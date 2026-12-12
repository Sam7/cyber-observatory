import { CanonicalDatasetSchema } from '../../src/domain/schema.ts';
import { fingerprintDataset } from '../publication/eligibility.ts';

/** Deterministic research planning; the supplied date is a reproducible UTC evaluation cutoff. */
export function buildResearchQueue(raw: unknown, asOf: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(asOf) || new Date(`${asOf}T00:00:00Z`).toISOString().slice(0, 10) !== asOf) throw new Error('Invalid evaluation date');
  const dataset = CanonicalDatasetSchema.parse(raw); const snapshot = fingerprintDataset(dataset);
  const orgs = new Map(dataset.organisations.map(item => [item.id, item]));
  const evidence = new Map(dataset.evidence.map(item => [item.id, item]));
  const cutoff = Date.parse(`${asOf}T00:00:00Z`);
  const contexts = dataset.incidents.map(incident => {
    const date = incident.disclosure?.latest ?? null;
    const age = date ? Math.max(0, Math.floor((cutoff - Date.parse(`${date}T00:00:00Z`)) / 86_400_000)) : null;
    const questions = [!incident.disclosure?.earliest && 'Establish the earliest supported public disclosure date.', !incident.occurrence && 'Determine whether the occurrence date or interval is documented.', !incident.impacts.length && 'Find evidence of impact, preserving scope and uncertainty.', !incident.parties.some(party => party.sector) && 'Check whether an affected organisation sector can be supported.'].filter((item): item is string => Boolean(item));
    if (!questions.length) questions.push('Check for material corrections or new authoritative evidence.');
    const priority: 'recent' | 'follow_up' | 'historical' = age !== null && age <= 30 ? 'recent' : age !== null && age <= 90 ? 'follow_up' : 'historical';
    return { schemaVersion: 1, taskId: `research-${incident.id}`, incidentId: incident.id, baseSnapshot: snapshot, priority, priorityReasons: [age === null ? 'Disclosure date is unknown' : `Disclosure upper bound is ${age} days before the evaluation date`, 'Research remains unapproved'], questions, organisations: incident.parties.map(party => ({ id: party.organisationId, name: orgs.get(party.organisationId)!.name, aliases: orgs.get(party.organisationId)!.aliases, role: party.role, sector: party.sector?.category ?? null })), dates: { disclosure: incident.disclosure, occurrence: incident.occurrence, detection: incident.detection }, claims: incident.claims, evidence: incident.evidenceIds.map(id => { const item = evidence.get(id)!; return { id, sourceId: item.sourceId, url: item.url, published: item.published }; }), limitations: ['Research draft only; facts, rights and identity are not approved.', 'Use the contribution schema; do not change canonical or public data.'] };
  }).sort((a, b) => a.taskId.localeCompare(b.taskId));
  const rank = { recent: 0, follow_up: 1, historical: 2 } as const;
  const tasks = contexts.map(item => ({ taskId: item.taskId, incidentId: item.incidentId, priority: item.priority, priorityReasons: item.priorityReasons, contextPath: `data/generated/research-context/${item.taskId}.json` })).sort((a, b) => rank[a.priority] - rank[b.priority] || a.taskId.localeCompare(b.taskId));
  return { queue: { schemaVersion: 1, asOf, baseSnapshot: snapshot, status: 'research_draft_only', tasks }, contexts };
}
