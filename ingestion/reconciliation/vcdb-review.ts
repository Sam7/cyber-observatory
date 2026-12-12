import { createHash } from 'node:crypto';
import { z } from 'zod';
import { CanonicalDatasetSchema } from '../../src/domain/schema.ts';
import { fingerprintDataset } from '../publication/eligibility.ts';
import { VcdbIndexSchema } from '../sources/vcdb.ts';

const id = z.string().regex(/^[a-z0-9][a-z0-9._:-]*$/);
const uuid = z.string().regex(/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/);
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const leadsSchema = z.strictObject({ version: z.literal(1), leads: z.array(z.strictObject({ leadId: id, sourceRecordId: uuid, incidentId: id, basis: z.string().trim().min(1) })) });
const decisionsSchema = z.strictObject({ version: z.literal(1), decisions: z.array(z.strictObject({
  leadId: id, relationship: z.enum(['same_incident', 'different_incident']), reviewer: id,
  reviewedAt: z.iso.datetime({ offset: true }), rationale: z.string().trim().min(1),
  sourceRecordReviewed: z.literal(true),
  evidenceIds: z.array(id).min(1), leadHash: hash, datasetFingerprint: hash, indexFingerprint: hash,
})) });
const digest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

/** Review-only cross-source leads; this never changes canonical data or grants publication rights. */
export function reviewVcdbIdentities(rawIndex: unknown, rawDataset: unknown, rawLeads: unknown, rawDecisions: unknown, asOf: string) {
  const cutoff = Date.parse(z.iso.datetime({ offset: true }).parse(asOf));
  const index = VcdbIndexSchema.parse(rawIndex);
  const dataset = CanonicalDatasetSchema.parse(rawDataset);
  const { leads } = leadsSchema.parse(rawLeads);
  const { decisions } = decisionsSchema.parse(rawDecisions);
  const datasetFingerprint = fingerprintDataset(dataset); const indexFingerprint = digest(index);
  const byRecord = new Map(index.candidates.map(item => [item.sourceRecordId.toLowerCase(), item]));
  const byIncident = new Map(dataset.incidents.map(item => [item.id, item]));
  const evidence = new Map(dataset.evidence.map(item => [item.id, item]));
  const byLead = new Map<string, typeof leads[number]>(); const pairs = new Set<string>();
  for (const lead of leads) {
    const pair = `${lead.sourceRecordId}/${lead.incidentId}`;
    if (byLead.has(lead.leadId) || pairs.has(pair)) throw new Error('Duplicate VCDB identity lead');
    if (!byRecord.has(lead.sourceRecordId) || !byIncident.has(lead.incidentId)) throw new Error('Lead references unknown source record or incident');
    byLead.set(lead.leadId, lead); pairs.add(pair);
  }
  const byDecision = new Map<string, typeof decisions[number]>();
  for (const decision of decisions) {
    if (!byLead.has(decision.leadId)) throw new Error('Decision references unknown lead');
    if (byDecision.has(decision.leadId)) throw new Error('Duplicate VCDB identity decision');
    if (new Set(decision.evidenceIds).size !== decision.evidenceIds.length) throw new Error('Duplicate decision evidence');
    byDecision.set(decision.leadId, decision);
  }
  const entries = [...leads].sort((a, b) => a.leadId.localeCompare(b.leadId)).map(lead => {
    const record = byRecord.get(lead.sourceRecordId)!; const incident = byIncident.get(lead.incidentId)!;
    const leadHash = digest({ lead, record, source: index.source });
    const decision = byDecision.get(lead.leadId);
    const linkedEvidence = new Set([...incident.evidenceIds, ...incident.claims.flatMap(c => c.evidenceIds), ...incident.parties.flatMap(p => p.evidenceIds), ...incident.geographies.flatMap(g => g.evidenceIds), ...incident.impacts.flatMap(i => i.evidenceIds)]);
    const refs = decision?.evidenceIds.map(id => evidence.get(id));
    const reason = !decision ? 'decision_required' :
      decision.leadHash !== leadHash || decision.datasetFingerprint !== datasetFingerprint || decision.indexFingerprint !== indexFingerprint ? 'decision_stale' :
      Date.parse(decision.reviewedAt) > cutoff ? 'review_after_cutoff' :
      decision.evidenceIds.some(id => !linkedEvidence.has(id)) ? 'evidence_not_linked_to_incident' :
      refs!.some(item => !item?.contentHash) ? 'evidence_hash_missing' :
      refs!.some(item => Date.parse(item!.observedAt) > Date.parse(decision.reviewedAt)) ? 'review_predates_evidence' : null;
    return { ...lead, sourceIncidentId: record.incidentRecordId, sourceOccurrence: record.occurrence, leadHash, decision, reason };
  });
  // One upstream record cannot silently be assigned to multiple canonical incidents.
  const sameByRecord = new Map<string, Set<string>>(); const sameBySourceIncident = new Map<string, Set<string>>();
  for (const entry of entries) if (!entry.reason && entry.decision?.relationship === 'same_incident') {
    for (const [map, key] of [[sameByRecord, entry.sourceRecordId], [sameBySourceIncident, entry.sourceIncidentId.toLowerCase()]] as const) {
      if (!map.has(key)) map.set(key, new Set());
      map.get(key)!.add(entry.incidentId);
    }
  }
  return { asOf, datasetFingerprint, indexFingerprint, sourceRevision: index.source.revision, entries: entries.map(entry => ({ ...entry, reason: !entry.reason && entry.decision?.relationship === 'same_incident' && ((sameByRecord.get(entry.sourceRecordId)?.size ?? 0) > 1 || (sameBySourceIncident.get(entry.sourceIncidentId.toLowerCase())?.size ?? 0) > 1) ? 'conflicting_identity_decisions' : entry.reason })), publication: 'not_authorised' as const };
}
