import { CanonicalDatasetSchema, type CanonicalDataset } from '../../src/domain/schema.ts';
import { evaluatePublication, type PublicationInput } from './eligibility.ts';

type Review = PublicationInput['reviews'][number];
function stable(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(stable).join(',') + ']';
  if (value !== null && typeof value === 'object') return '{' + Object.entries(value).sort(([a],[b]) => a.localeCompare(b)).map(([k,v]) => JSON.stringify(k) + ':' + stable(v)).join(',') + '}';
  return JSON.stringify(value);
}
function merge<T extends {id:string}>(target: Map<string,T>, items: T[]) {
  for (const item of items) {
    const old = target.get(item.id);
    if (old && stable(old) !== stable(item)) throw new Error('Conflicting shared dependency: ' + item.id);
    target.set(item.id,item);
  }
}
/** Assemble a release from explicitly approved inputs, never manufacture approvals.
 * Baseline must be the protected, previously approved release input, not public JSON.
 * Corrections, revocations and dependency changes require a separate reviewed workflow.
 */
export function assembleRelease(baseline: PublicationInput, draft: PublicationInput) {
  const prior = CanonicalDatasetSchema.parse(baseline.dataset);
  const next = CanonicalDatasetSchema.parse(draft.dataset);
  const oldEligibility = evaluatePublication(baseline);
  if (oldEligibility.review.length) throw new Error('Baseline is not fully approved');
  const eligibility = evaluatePublication(draft);
  const eligible = new Set(eligibility.eligible);
  const oldIds = new Set(prior.incidents.map(i => i.id));
  for (const item of prior.incidents) {
    const current = next.incidents.find(i => i.id === item.id);
    if (!current || current.status !== 'confirmed' || current.claims.some(c => c.status === 'disputed' || c.status === 'retracted') || draft.reviews.some(r => r.incidentId === item.id && r.decision === 'reject')) throw new Error('Prior incident requires correction or withdrawal review: ' + item.id);
  }
  const sources = new Map<string,CanonicalDataset['sources'][number]>();
  const evidence = new Map<string,CanonicalDataset['evidence'][number]>();
  const organisations = new Map<string,CanonicalDataset['organisations'][number]>();
  const incidents: CanonicalDataset['incidents'] = [];
  const reviews: Review[] = [];
  const retained: string[] = [];
  function add(dataset: CanonicalDataset, incident: CanonicalDataset['incidents'][number], review: Review) {
    const refs = new Set([...incident.evidenceIds,...incident.parties.flatMap(p=>p.evidenceIds),...incident.claims.flatMap(c=>c.evidenceIds),...incident.geographies.flatMap(g=>g.evidenceIds),...incident.impacts.flatMap(i=>i.evidenceIds)]);
    const records = dataset.evidence.filter(e=>refs.has(e.id));
    const sourceIds = new Set(records.map(e=>e.sourceId));
    const orgIds = new Set(incident.parties.map(p=>p.organisationId));
    merge(evidence,records); merge(sources,dataset.sources.filter(s=>sourceIds.has(s.id))); merge(organisations,dataset.organisations.filter(o=>orgIds.has(o.id)));
    incidents.push(incident); reviews.push(review);
  }
  for (const old of prior.incidents) {
    if (eligible.has(old.id)) add(next,next.incidents.find(i=>i.id===old.id)!,draft.reviews.find(r=>r.incidentId===old.id)!);
    else { add(prior,old,baseline.reviews.find(r=>r.incidentId===old.id)!); retained.push(old.id); }
  }
  for (const item of next.incidents) if (!oldIds.has(item.id) && eligible.has(item.id)) add(next,item,draft.reviews.find(r=>r.incidentId===item.id)!);
  const dataset = CanonicalDatasetSchema.parse({schemaVersion:1,sources:[...sources.values()],evidence:[...evidence.values()],organisations:[...organisations.values()],incidents});
  const projected = {dataset,reviews};
  if (evaluatePublication(projected).review.length) throw new Error('Projected release approvals invalid; legacy approvals may require explicit incident-scoped re-review');
  return { ...projected, retained, pending: eligibility.review };
}
