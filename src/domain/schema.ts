import { z } from 'zod';

// IDs are opaque and stable: they are never generated from display names or dates.
const id = z.string().regex(/^[a-z0-9][a-z0-9._:-]*$/, 'Expected a stable lowercase identifier');
const text = z.string().trim().min(1);
const date = z.iso.date();
const httpsUrl = z.url().refine((value) => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch {
    return false;
  }
}, 'Expected an HTTPS URL without credentials');

/** Inclusive bounds. Null means unknown; an interval must retain at least one known bound. */
export const DateRangeSchema = z.strictObject({
  earliest: date.nullable(),
  latest: date.nullable(),
}).superRefine((value, context) => {
  if (value.earliest === null && value.latest === null) {
    context.addIssue({ code: 'custom', message: 'Use null for an entirely unknown date range' });
  } else if (value.earliest && value.latest && value.earliest > value.latest) {
    context.addIssue({ code: 'custom', message: 'Earliest date must not follow latest date' });
  }
});

export const SourceSchema = z.strictObject({
  id,
  name: text,
  url: httpsUrl,
});

export const EvidenceSchema = z.strictObject({
  id,
  sourceId: id,
  // Preserve the source's own identifier, rather than using it as a canonical incident ID.
  sourceRecordId: text,
  url: httpsUrl,
  // Optional plain-text identification, reviewed along with the evidence itself.
  title: z.string().min(1).max(300).regex(/\S/).optional(),
  locator: z.string().min(1).max(300).regex(/\S/).optional(),
  published: DateRangeSchema.nullable(),
  observedAt: z.iso.datetime({ offset: true }),
  // Hash of the retained, rights-permitted source snapshot; optional during migration.
  contentHash: z.string().regex(/^[a-f0-9]{64}$/).optional(),
});

export const OrganisationSchema = z.strictObject({
  id,
  name: text,
  aliases: z.array(text),
});

export const ClaimStatusSchema = z.enum([
  'confirmed', 'credible_secondary', 'unverified', 'disputed', 'retracted', 'unknown',
]);

export const DevelopmentKindSchema = z.enum(['impact', 'response', 'recovery', 'correction']);

const evidenceReferences = z.array(id).min(1);
export const ClaimSchema = z.strictObject({
  id,
  subject: text,
  statement: text,
  status: ClaimStatusSchema,
  evidenceIds: evidenceReferences,
  supersedesClaimId: id.nullable(),
  development: DevelopmentKindSchema.optional(),
});

export const SectorSchema = z.enum(['Healthcare', 'Retail', 'Finance', 'Government', 'Education', 'Technology', 'Logistics', 'Travel', 'Other']);
/** Incident types describe supported events, not attacker motive or technique. */
export const IncidentTypeSchema = z.enum(['unauthorised_access', 'data_breach', 'data_theft', 'data_extortion', 'ransomware', 'service_disruption', 'ddos', 'supply_chain_compromise', 'third_party_compromise', 'credential_compromise', 'social_engineering', 'other']);
export const IncidentPartySchema = z.strictObject({
  organisationId: id,
  role: z.enum(['victim', 'supplier', 'downstream', 'responder', 'other']),
  evidenceIds: evidenceReferences,
  // Omitted means unknown. Evidence must be reviewed along with the party.
  sector: z.strictObject({ category: SectorSchema, evidenceIds: evidenceReferences }).optional(),
}).superRefine((party, context) => {
  if (party.sector && (new Set(party.sector.evidenceIds).size !== party.sector.evidenceIds.length || party.sector.evidenceIds.some(ref => !party.evidenceIds.includes(ref)))) {
    context.addIssue({ code: 'custom', path: ['sector', 'evidenceIds'], message: 'Sector evidence must be unique and included in party evidence' });
  }
});

export const GeographySchema = z.strictObject({
  role: z.enum(['headquarters', 'affected_geography', 'incident_location', 'actor_association', 'infrastructure_location']),
  country: z.string().regex(/^[A-Z]{2}$/),
  region: z.string().regex(/^[A-Z]{2}-[A-Z0-9]{1,3}$/).nullable(),
  evidenceIds: evidenceReferences,
}).superRefine((value, context) => {
  if (value.region && !value.region.startsWith(`${value.country}-`)) {
    context.addIssue({ code: 'custom', path: ['region'], message: 'Region must belong to the stated country' });
  }
});

export const ImpactSchema = z.strictObject({
  metric: text,
  // Missing measurement is null, not zero. Bounds allow approximate or reported ranges.
  minimum: z.number().finite().nonnegative().nullable(),
  maximum: z.number().finite().nonnegative().nullable(),
  unit: text,
  qualifier: z.enum(['measured', 'estimated', 'reported', 'unknown']),
  evidenceIds: evidenceReferences,
}).superRefine((value, context) => {
  if (value.minimum !== null && value.maximum !== null && value.minimum > value.maximum) {
    context.addIssue({ code: 'custom', message: 'Minimum impact must not exceed maximum impact' });
  }
});

export const IncidentSchema = z.strictObject({
  id,
  status: ClaimStatusSchema,
  disclosure: DateRangeSchema.nullable(),
  occurrence: DateRangeSchema.nullable(),
  detection: DateRangeSchema.nullable(),
  // Optional during migration; published dates require explicit field-level evidence.
  dateEvidence: z.strictObject({
    disclosure: evidenceReferences.optional(),
    occurrence: evidenceReferences.optional(),
    detection: evidenceReferences.optional(),
  }).optional(),
  parties: z.array(IncidentPartySchema),
  claims: z.array(ClaimSchema),
  geographies: z.array(GeographySchema),
  impacts: z.array(ImpactSchema),
  classifications: z.array(z.strictObject({ category: IncidentTypeSchema, evidenceIds: evidenceReferences })).optional(),
  evidenceIds: evidenceReferences,
}).superRefine((incident, context) => {
  const categories = new Set<string>();
  incident.classifications?.forEach((item, index) => {
    if (categories.has(item.category)) context.addIssue({ code: 'custom', path: ['classifications', index, 'category'], message: 'Duplicate incident classification' });
    categories.add(item.category);
    if (new Set(item.evidenceIds).size !== item.evidenceIds.length || item.evidenceIds.some(ref => !incident.evidenceIds.includes(ref))) context.addIssue({ code: 'custom', path: ['classifications', index, 'evidenceIds'], message: 'Classification evidence must be unique and incident-linked' });
  });
  for (const field of ['disclosure', 'occurrence', 'detection'] as const) {
    const refs = incident.dateEvidence?.[field];
    if (!refs) continue;
    if (!incident[field]) context.addIssue({ code: 'custom', path: ['dateEvidence', field], message: 'Unknown dates cannot have date evidence' });
    if (new Set(refs).size !== refs.length) context.addIssue({ code: 'custom', path: ['dateEvidence', field], message: 'Duplicate date evidence' });
    if (refs.some(ref => !incident.evidenceIds.includes(ref))) context.addIssue({ code: 'custom', path: ['dateEvidence', field], message: 'Date evidence must belong to the incident' });
  }
});

/** A canonical snapshot validates references without inferring the truth of an assertion. */
export const CanonicalDatasetSchema = z.strictObject({
  schemaVersion: z.literal(1),
  sources: z.array(SourceSchema),
  evidence: z.array(EvidenceSchema),
  organisations: z.array(OrganisationSchema),
  incidents: z.array(IncidentSchema),
}).superRefine((dataset, context) => {
  function uniqueIds(items: { id: string }[], path: string): Set<string> {
    const ids = new Set<string>();
    items.forEach((item, index) => {
      if (ids.has(item.id)) context.addIssue({ code: 'custom', path: [path, index, 'id'], message: `Duplicate ${path} ID` });
      ids.add(item.id);
    });
    return ids;
  }
  const sources = uniqueIds(dataset.sources, 'sources');
  const evidence = uniqueIds(dataset.evidence, 'evidence');
  const organisations = uniqueIds(dataset.organisations, 'organisations');
  uniqueIds(dataset.incidents, 'incidents');
  dataset.evidence.forEach((item, index) => {
    if (!sources.has(item.sourceId)) context.addIssue({ code: 'custom', path: ['evidence', index, 'sourceId'], message: 'Unknown source' });
  });
  dataset.incidents.forEach((incident, index) => {
    const path = ['incidents', index] as const;
    const claimIds = new Set<string>();
    incident.claims.forEach((claim, claimIndex) => {
      if (claimIds.has(claim.id)) context.addIssue({ code: 'custom', path: [...path, 'claims', claimIndex, 'id'], message: 'Duplicate claim ID in incident' });
      claimIds.add(claim.id);
    });
    const checkEvidence = (ids: string[], fieldPath: (string | number)[]) => ids.forEach((reference, referenceIndex) => {
      if (!evidence.has(reference)) context.addIssue({ code: 'custom', path: [...path, ...fieldPath, referenceIndex], message: 'Unknown evidence' });
    });
    checkEvidence(incident.evidenceIds, ['evidenceIds']);
    incident.parties.forEach((party, partyIndex) => {
      if (!organisations.has(party.organisationId)) context.addIssue({ code: 'custom', path: [...path, 'parties', partyIndex, 'organisationId'], message: 'Unknown organisation' });
      checkEvidence(party.evidenceIds, ['parties', partyIndex, 'evidenceIds']);
    });
    incident.claims.forEach((claim, claimIndex) => {
      if (claim.supersedesClaimId && (!claimIds.has(claim.supersedesClaimId) || claim.supersedesClaimId === claim.id)) {
        context.addIssue({ code: 'custom', path: [...path, 'claims', claimIndex, 'supersedesClaimId'], message: 'Superseded claim must be another claim in the incident' });
      }
      checkEvidence(claim.evidenceIds, ['claims', claimIndex, 'evidenceIds']);
    });
    const predecessors = new Map(incident.claims.map(claim => [claim.id, claim.supersedesClaimId]));
    incident.claims.forEach((claim, claimIndex) => {
      const visited = new Set<string>();
      let current: string | null = claim.id;
      while (current && predecessors.has(current)) {
        if (visited.has(current)) {
          context.addIssue({ code: 'custom', path: [...path, 'claims', claimIndex, 'supersedesClaimId'], message: 'Claim history must not contain cycles' });
          break;
        }
        visited.add(current);
        current = predecessors.get(current) ?? null;
      }
    });
    incident.geographies.forEach((item, itemIndex) => checkEvidence(item.evidenceIds, ['geographies', itemIndex, 'evidenceIds']));
    incident.impacts.forEach((item, itemIndex) => checkEvidence(item.evidenceIds, ['impacts', itemIndex, 'evidenceIds']));
  });
});

export type CanonicalDataset = z.infer<typeof CanonicalDatasetSchema>;
export type Incident = z.infer<typeof IncidentSchema>;
