import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildBackfillReport } from '../../ingestion/review/report';

describe('backfill accounting', () => {
  it('reconciles source records without counting review drafts as published incidents', () => {
    const report = buildBackfillReport(readFileSync('data/review/vcdb-anz-index.json'), readFileSync('data/review/canonical-draft.json'));
    const counts = report.vcdb.accounting;
    expect(counts.validatedFiles).toBe(counts.excludedFilename + counts.outsideScope + counts.candidates + counts.quarantined);
    expect(report.vcdb.byVictimCountry).toEqual({ AU: 202, NZ: 114 });
    expect(report.vcdb.verifiedPrimaryEvidence).toBeNull();
    const draft = report.canonicalDraft;
    expect(draft.eligible).toBe(0);
    expect(draft.held).toBe(draft.incidents);
    expect(draft.disclosureDate.exact + draft.disclosureDate.boundedOrPartial + draft.disclosureDate.unknown).toBe(draft.incidents);
    expect(draft.publicationStatus).toBe('not_authorised');
  });
  it('does not infer impact geography from headquarters or assign open dates to a year', () => {
    const vcdb = readFileSync('data/review/vcdb-anz-index.json');
    const draft = JSON.parse(readFileSync('data/review/canonical-draft.json', 'utf8'));
    const incident = draft.incidents[0];
    incident.disclosure = { earliest: '2022-09-22', latest: '2022-09-22' };
    const baseline = buildBackfillReport(vcdb, Buffer.from(JSON.stringify(draft))).canonicalDraft;
    incident.geographies = [{ role: 'headquarters', country: 'AU', region: null, evidenceIds: incident.evidenceIds }];
    incident.disclosure = { earliest: null, latest: '2022-09-22' };
    incident.impacts = [{ metric: 'people', minimum: null, maximum: null, unit: 'people', qualifier: 'unknown', evidenceIds: incident.evidenceIds }];
    incident.parties[0].role = 'responder';
    const result = buildBackfillReport(vcdb, Buffer.from(JSON.stringify(draft))).canonicalDraft;
    expect(result.linkedOrganisations).toBe(baseline.linkedOrganisations);
    expect(result.organisationsWithVictimRole).toBe(baseline.organisationsWithVictimRole - 1);
    expect(result.byDisclosureYear.unknown_or_spans_years).toBe(baseline.byDisclosureYear.unknown_or_spans_years + 1);
    expect(result.withoutExplicitAffectedCountry).toBe(baseline.withoutExplicitAffectedCountry);
    expect(result.noImpactObservations).toBe(baseline.noImpactObservations - 1);
    expect(result.noNumericImpact).toBe(baseline.noNumericImpact);
  });
});
