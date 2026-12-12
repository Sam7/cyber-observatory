import { describe, expect, it } from 'vitest';
import { CanonicalDatasetSchema, DateRangeSchema, GeographySchema, ImpactSchema } from '../../src/domain/schema';

const sample = () => ({
  schemaVersion: 1 as const,
  sources: [{ id: 'official', name: 'Official notice', url: 'https://example.org/' }],
  evidence: [{ id: 'notice', sourceId: 'official', sourceRecordId: 'filing-42', url: 'https://example.org/notice', published: { earliest: '2024-01-01', latest: '2024-01-31' }, observedAt: '2024-02-01T00:00:00Z' }],
  organisations: [{ id: 'org-1', name: 'Example organisation', aliases: ['Example'] }],
  incidents: [{
    id: 'incident-1', status: 'credible_secondary', disclosure: { earliest: '2024-01-01', latest: '2024-01-31' }, occurrence: null, detection: null,
    parties: [{ organisationId: 'org-1', role: 'victim', evidenceIds: ['notice'] }],
    claims: [
      { id: 'claim-1', subject: 'incident', statement: 'Reported access', status: 'unverified', evidenceIds: ['notice'], supersedesClaimId: null },
      { id: 'claim-2', subject: 'incident', statement: 'Disputed access', status: 'disputed', evidenceIds: ['notice'], supersedesClaimId: 'claim-1' },
    ],
    geographies: [{ role: 'headquarters', country: 'AU', region: 'AU-NSW', evidenceIds: ['notice'] }],
    impacts: [{ metric: 'people', minimum: null, maximum: null, unit: 'people', qualifier: 'unknown', evidenceIds: ['notice'] }],
    evidenceIds: ['notice'],
  }],
});

describe('canonical incident model', () => {
  it('preserves source identity, evidence, uncertainty and contested history', () => {
    const input = sample();
    expect(CanonicalDatasetSchema.parse(input)).toEqual(input);
  });

  it('validates explicit date evidence without attaching it to unknown dates', () => {
    const input = sample();
    Object.assign(input.incidents[0], { dateEvidence: { disclosure: ['notice'] } });
    expect(CanonicalDatasetSchema.safeParse(input).success).toBe(true);
    Object.assign(input.incidents[0], { dateEvidence: { disclosure: ['missing'] } });
    expect(CanonicalDatasetSchema.safeParse(input).success).toBe(false);
    Object.assign(input.incidents[0], { dateEvidence: { disclosure: ['notice'], detection: ['notice'] } });
    expect(CanonicalDatasetSchema.safeParse(input).success).toBe(false);
    Object.assign(input.incidents[0], { dateEvidence: { disclosure: ['notice', 'notice'] } });
    expect(CanonicalDatasetSchema.safeParse(input).success).toBe(false);
  });

  it('rejects orphan evidence, unknown sources and organisations', () => {
    const input = sample();
    input.evidence[0].sourceId = 'missing';
    input.incidents[0].parties[0].organisationId = 'missing';
    input.incidents[0].claims[0].evidenceIds = ['missing'];
    const result = CanonicalDatasetSchema.safeParse(input);
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues.map((issue) => issue.message)).toEqual(expect.arrayContaining(['Unknown source', 'Unknown organisation', 'Unknown evidence']));
  });

  it('rejects duplicate canonical identities and evidence-free claims', () => {
    const input = sample();
    input.incidents.push(structuredClone(input.incidents[0]));
    input.incidents[0].claims[0].evidenceIds = [];
    expect(CanonicalDatasetSchema.safeParse(input).success).toBe(false);
  });

  it('rejects non-HTTPS evidence and credential-bearing links', () => {
    for (const url of ['http://example.org/', 'javascript:alert(1)', 'https://user:secret@example.org/']) {
      const input = sample();
      input.evidence[0].url = url;
      expect(CanonicalDatasetSchema.safeParse(input).success).toBe(false);
    }
  });

  it('does not accept unknown fields as implicit facts', () => {
    const input = sample();
    Object.assign(input.incidents[0], { attackerCountry: 'AU' });
    expect(CanonicalDatasetSchema.safeParse(input).success).toBe(false);
  });

  it('requires a valid superseded claim in the same incident', () => {
    const input = sample();
    input.incidents[0].claims[1].supersedesClaimId = 'missing';
    expect(CanonicalDatasetSchema.safeParse(input).success).toBe(false);
    input.incidents[0].claims[1].supersedesClaimId = 'claim-2';
    expect(CanonicalDatasetSchema.safeParse(input).success).toBe(false);
  });

  it('rejects cyclic correction histories', () => {
    const input = sample();
    Object.assign(input.incidents[0].claims[0], { supersedesClaimId: 'claim-2' });
    expect(CanonicalDatasetSchema.safeParse(input).success).toBe(false);
  });
});

describe('explicit uncertainty', () => {
  it('accepts partial dates without fabricating an exact day', () => {
    expect(DateRangeSchema.parse({ earliest: '2024-01-01', latest: null })).toEqual({ earliest: '2024-01-01', latest: null });
    expect(DateRangeSchema.safeParse({ earliest: null, latest: null }).success).toBe(false);
    expect(DateRangeSchema.safeParse({ earliest: '2024-02-30', latest: null }).success).toBe(false);
    expect(DateRangeSchema.safeParse({ earliest: '2024-02-02', latest: '2024-02-01' }).success).toBe(false);
  });

  it('keeps unknown impact distinct from zero and rejects reversed bounds', () => {
    const impact = { metric: 'people', minimum: null, maximum: null, unit: 'people', qualifier: 'unknown', evidenceIds: ['notice'] };
    expect(ImpactSchema.parse(impact).minimum).toBeNull();
    expect(ImpactSchema.safeParse({ ...impact, minimum: 10, maximum: 5 }).success).toBe(false);
    expect(ImpactSchema.safeParse({ ...impact, minimum: -1 }).success).toBe(false);
  });

  it('keeps geography type explicit and rejects inconsistent country and region', () => {
    const geography = { role: 'headquarters', country: 'AU', region: 'NZ-AUK', evidenceIds: ['notice'] };
    expect(GeographySchema.safeParse(geography).success).toBe(false);
    expect(GeographySchema.safeParse({ ...geography, region: null }).success).toBe(true);
  });
});
