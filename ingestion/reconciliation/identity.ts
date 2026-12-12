import { z } from 'zod';

// Source record IDs are opaque and are compared exactly, including case. Only
// adapters that can establish that a source identifier denotes one incident may
// mark it incident-scoped. A news article may describe several incidents.
const id = z.string().regex(/^[a-z0-9][a-z0-9._:-]*$/);
const sourceRecordId = z.string().min(1).refine(value => value.trim() === value, 'Source IDs must not have surrounding whitespace');
const reference = z.strictObject({ sourceId: id, sourceRecordId });
const observation = z.strictObject({
  observationId: id,
  sourceId: id,
  sourceRecordId,
  identityScope: z.enum(['incident', 'document']),
  evidenceIds: z.array(id).min(1).refine(values => new Set(values).size === values.length, 'Evidence IDs must be unique'),
});
const binding = reference.extend({ incidentId: id });
const decision = z.strictObject({ observationId: id, incidentId: id, decisionId: id });
const inputSchema = z.strictObject({
  observations: z.array(observation),
  // Only pre-existing canonical incidents may be linked.
  incidentIds: z.array(id),
  // Bindings are persistent, reviewed identity mappings. Callers must not
  // manufacture them from organisation names, dates, URLs or fuzzy matches.
  bindings: z.array(binding),
  // An explicit decision links one observation; caller persists it separately.
  decisions: z.array(decision),
});
export type ReconciliationInput = z.input<typeof inputSchema>;
type Observation = z.output<typeof observation>;
export type Assignment = { observation: Observation; incidentId: string; basis: 'source_binding' | 'reviewed_decision'; decisionId: string | null };
export type ReviewItem = { observation: Observation; reason: 'unmapped_source' | 'document_requires_review' | 'conflicting_decision' | 'conflicting_source_decisions' };
export type ReconciliationResult = { assignments: Assignment[]; review: ReviewItem[] };

const key = (sourceId: string, recordId: string) => JSON.stringify([sourceId, recordId]);
const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;

/**
 * Resolve only previously reviewed identities. Does not merge incidents, create
 * identifiers, mutate inputs, interpret evidence, or authorize publication.
 * Conflicting records enter the review queue; corrupt control data fails closed.
 */
export function reconcileIdentities(raw: ReconciliationInput): ReconciliationResult {
  const input = inputSchema.parse(raw);
  const incidentIds = new Set(input.incidentIds);
  if (incidentIds.size !== input.incidentIds.length) throw new Error('Duplicate canonical incident ID');
  const observations = new Map<string, Observation>();
  const scopes = new Map<string, Observation['identityScope']>();
  for (const item of input.observations) {
    if (observations.has(item.observationId)) throw new Error(`Duplicate observation ID: ${item.observationId}`);
    const sourceKey = key(item.sourceId, item.sourceRecordId);
    const existingScope = scopes.get(sourceKey);
    if (existingScope && existingScope !== item.identityScope) throw new Error('Conflicting identity scopes for source record');
    scopes.set(sourceKey, item.identityScope);
    observations.set(item.observationId, item);
  }
  const bindings = new Map<string, string>();
  for (const item of input.bindings) {
    if (!incidentIds.has(item.incidentId)) throw new Error(`Binding references unknown incident: ${item.incidentId}`);
    const sourceKey = key(item.sourceId, item.sourceRecordId);
    if (bindings.has(sourceKey)) throw new Error('Duplicate source identity binding');
    bindings.set(sourceKey, item.incidentId);
  }
  const decisions = new Map<string, z.output<typeof decision>>();
  const decisionIds = new Set<string>();
  for (const item of input.decisions) {
    if (!incidentIds.has(item.incidentId)) throw new Error(`Decision references unknown incident: ${item.incidentId}`);
    if (!observations.has(item.observationId)) throw new Error(`Decision references unknown observation: ${item.observationId}`);
    if (decisions.has(item.observationId)) throw new Error(`Multiple decisions for observation: ${item.observationId}`);
    if (decisionIds.has(item.decisionId)) throw new Error(`Duplicate decision ID: ${item.decisionId}`);
    decisions.set(item.observationId, item);
    decisionIds.add(item.decisionId);
  }
  // Decisions on separate observations of the same incident-scoped source ID
  // must agree with each other and any existing persistent binding.
  const proposed = new Map<string, Set<string>>();
  for (const item of input.observations) {
    if (item.identityScope !== 'incident') continue;
    const sourceKey = key(item.sourceId, item.sourceRecordId);
    const ids = proposed.get(sourceKey) ?? new Set<string>();
    const bound = bindings.get(sourceKey);
    const reviewed = decisions.get(item.observationId);
    if (bound) ids.add(bound);
    if (reviewed) ids.add(reviewed.incidentId);
    proposed.set(sourceKey, ids);
  }
  const assignments: Assignment[] = [];
  const review: ReviewItem[] = [];
  for (const item of [...input.observations].sort((a, b) => compare(a.observationId, b.observationId))) {
    const sourceKey = key(item.sourceId, item.sourceRecordId);
    const bound = item.identityScope === 'incident' ? bindings.get(sourceKey) : undefined;
    const reviewed = decisions.get(item.observationId);
    if (item.identityScope === 'incident' && (proposed.get(sourceKey)?.size ?? 0) > 1) {
      review.push({ observation: item, reason: bound && reviewed && bound !== reviewed.incidentId ? 'conflicting_decision' : 'conflicting_source_decisions' });
    } else if (reviewed) {
      assignments.push({ observation: item, incidentId: reviewed.incidentId, basis: 'reviewed_decision', decisionId: reviewed.decisionId });
    } else if (bound) {
      assignments.push({ observation: item, incidentId: bound, basis: 'source_binding', decisionId: null });
    } else {
      review.push({ observation: item, reason: item.identityScope === 'document' ? 'document_requires_review' : 'unmapped_source' });
    }
  }
  return { assignments, review };
}
