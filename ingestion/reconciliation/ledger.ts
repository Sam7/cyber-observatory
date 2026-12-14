import { z } from 'zod';
import { reconcileIdentities, type ReconciliationInput } from './identity.ts';
const id = z.string().regex(/^[a-z0-9][a-z0-9._:-]*$/);
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const entry = z.strictObject({
  decisionId: id, sourceId: id, sourceRecordId: z.string().min(1).refine(s => s.trim() === s),
  identityScope: z.enum(['incident', 'document']), revision: hash.nullable(),
  action: z.enum(['bind', 'revoke']), incidentId: id, supersedes: id.nullable(),
  reviewer: id, reviewedAt: z.iso.datetime({ offset: true }), rationale: z.string().trim().min(1),
  evidenceIds: z.array(id).min(1),
});
export const ledgerSchema = z.strictObject({ version: z.literal(1), decisions: z.array(entry) });
type Entry = z.infer<typeof entry>;
const key = (e: Entry) => JSON.stringify([e.sourceId,e.sourceRecordId,e.identityScope,e.revision]);
/** Replay append-only decisions. Document decisions bind only an exact revision, never future content. */
export function replayLedger(raw: unknown, incidentIds: readonly string[], evidenceIds: readonly string[], asOf: string) {
  const ledger = ledgerSchema.parse(raw);
  const cutoff = Date.parse(z.iso.datetime({ offset: true }).parse(asOf));
  const incidents = new Set(incidentIds), evidence = new Set(evidenceIds);
  const seen = new Set<string>(), active = new Map<string, Entry>();
  for (const e of ledger.decisions) {
    if (seen.has(e.decisionId)) throw new Error('Duplicate ledger decision');
    seen.add(e.decisionId);
    if (!incidents.has(e.incidentId) || e.evidenceIds.some(id => !evidence.has(id)) || new Set(e.evidenceIds).size !== e.evidenceIds.length) throw new Error('Unknown or duplicate ledger reference');
    if (Date.parse(e.reviewedAt) > cutoff || (e.identityScope === 'document') !== (e.revision !== null)) throw new Error('Invalid ledger scope or time');
    const previous = active.get(key(e));
    if (e.supersedes !== (previous?.decisionId ?? null) || (previous && Date.parse(e.reviewedAt) < Date.parse(previous.reviewedAt))) throw new Error('Conflicting ledger history');
    if (e.action === 'revoke' && (!previous || previous.action !== 'bind' || previous.incidentId !== e.incidentId)) throw new Error('Invalid revocation');
    active.set(key(e), e);
  }
  return [...active.values()].filter(e => e.action === 'bind').sort((a,b) => a.decisionId.localeCompare(b.decisionId));
}
export function resolveLedgerObservations(active: ReturnType<typeof replayLedger>, observations: (ReconciliationInput['observations'][number] & { revision: string })[], incidentIds: string[]) {
  const bindings = active.filter(e => e.identityScope === 'incident').map(({sourceId,sourceRecordId,incidentId}) => ({sourceId,sourceRecordId,incidentId}));
  const documents = new Map(active.filter(e => e.identityScope === 'document').map(e => [key(e),e]));
  const decisions = observations.flatMap(o => {
    if (o.identityScope !== 'document') return [];
    const e = documents.get(JSON.stringify([o.sourceId,o.sourceRecordId,o.identityScope,o.revision]));
    return e ? [{observationId:o.observationId,incidentId:e.incidentId,decisionId:e.decisionId + ':' + o.observationId}] : [];
  });
  return reconcileIdentities({incidentIds,bindings,decisions,observations:observations.map(({ observationId, sourceId, sourceRecordId, identityScope, evidenceIds }) => ({ observationId, sourceId, sourceRecordId, identityScope, evidenceIds }))});
}
