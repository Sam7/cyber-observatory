import { createHash } from 'node:crypto';
import { CanonicalDatasetSchema } from '../../src/domain/schema.ts';
import { VcdbIndexSchema } from '../sources/vcdb.ts';
import { evaluatePublication } from '../publication/eligibility.ts';

/** Reports source records and canonical drafts separately; never adds them as incidents. */
export function buildBackfillReport(vcdbBytes: Uint8Array, draftBytes: Uint8Array) {
  const decode = (bytes: Uint8Array) => JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as unknown;
  const vcdb = VcdbIndexSchema.parse(decode(vcdbBytes));
  const draft = CanonicalDatasetSchema.parse(decode(draftBytes));
  const eligible = evaluatePublication({ dataset: draft, reviews: [] });
  const years: Record<string, number> = {};
  for (const record of vcdb.candidates) { const year = String(record.occurrence?.year ?? 'unknown'); years[year] = (years[year] ?? 0) + 1; }
  const occurrenceYears: Record<string, number> = {};
  const disclosureYears: Record<string, number> = {};
  const countries: Record<string, number> = {};
  const statuses: Record<string, number> = {};
  for (const incident of draft.incidents) {
    const year = (range: typeof incident.occurrence) => range?.earliest && range.latest && range.earliest.slice(0, 4) === range.latest.slice(0, 4) ? range.earliest.slice(0, 4) : 'unknown_or_spans_years';
    const occurrence = year(incident.occurrence); const disclosure = year(incident.disclosure);
    occurrenceYears[occurrence] = (occurrenceYears[occurrence] ?? 0) + 1;
    disclosureYears[disclosure] = (disclosureYears[disclosure] ?? 0) + 1;
    statuses[incident.status] = (statuses[incident.status] ?? 0) + 1;
    const affected = new Set(incident.geographies.filter(item => item.role === 'affected_geography').map(item => item.country));
    for (const country of affected) countries[country] = (countries[country] ?? 0) + 1;
  }
  const ordered = (values: Record<string, number>) => Object.fromEntries(Object.entries(values).sort(([a], [b]) => a.localeCompare(b)));
  const sha = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
  return {
    schemaVersion: 2,
    caveat: 'Review-only source records and canonical drafts are not reconciled with each other or the pilot. Counts are not a completeness estimate or published incident count.',
    inputs: { vcdbSha256: sha(vcdbBytes), canonicalDraftSha256: sha(draftBytes) },
    vcdb: {
      sourceRevision: vcdb.source.revision, accounting: vcdb.counts,
      byVictimCountry: { AU: vcdb.candidates.filter(item => item.countries.includes('AU')).length, NZ: vcdb.candidates.filter(item => item.countries.includes('NZ')).length },
      bySourceIncidentYear: Object.fromEntries(Object.entries(years).sort(([a], [b]) => a.localeCompare(b))),
      sourceIdentifierPresent: vcdb.candidates.length,
      sourceReferenceFieldPresent: vcdb.candidates.filter(item => item.hasReferenceField).length,
      verifiedPrimaryEvidence: null,
      distinctSourceIncidentIds: new Set(vcdb.candidates.map(item => item.incidentRecordId)).size,
      reconciledCanonicalIncidents: 0,
    },
    canonicalDraft: {
      incidents: draft.incidents.length,
      linkedOrganisations: new Set(draft.incidents.flatMap(incident => incident.parties.map(party => party.organisationId))).size,
      organisationsWithVictimRole: new Set(draft.incidents.flatMap(incident => incident.parties.filter(party => party.role === 'victim').map(party => party.organisationId))).size,
      byStatus: ordered(statuses), byOccurrenceYear: ordered(occurrenceYears), byDisclosureYear: ordered(disclosureYears),
      byExplicitAffectedCountry: ordered(countries),
      withoutExplicitAffectedCountry: draft.incidents.filter(incident => !incident.geographies.some(item => item.role === 'affected_geography')).length,
      eligible: eligible.eligible.length, held: eligible.review.length,
      disclosureDate: { exact: draft.incidents.filter(i => i.disclosure?.earliest !== null && i.disclosure?.earliest !== undefined && i.disclosure.earliest === i.disclosure.latest).length, boundedOrPartial: draft.incidents.filter(i => i.disclosure !== null && (i.disclosure.earliest === null || i.disclosure.latest === null || i.disclosure.earliest !== i.disclosure.latest)).length, unknown: draft.incidents.filter(i => i.disclosure === null).length },
      incidentOccurrenceUnknown: draft.incidents.filter(i => i.occurrence === null).length,
      noImpactObservations: draft.incidents.filter(i => i.impacts.length === 0).length,
      noNumericImpact: draft.incidents.filter(i => !i.impacts.some(impact => impact.minimum !== null || impact.maximum !== null)).length,
      verifiedPrimaryEvidence: null,
      publicationStatus: 'not_authorised',
    },
  };
}
