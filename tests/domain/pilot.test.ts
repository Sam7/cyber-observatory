import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PilotDatasetSchema } from '../../src/domain/pilot';

const sample = () => JSON.parse(readFileSync('data/incidents.json', 'utf8')) as Record<string, unknown>;
const records = (value: Record<string, unknown>) => value.incidents as Record<string, unknown>[];

describe('legacy pilot validation', () => {
  it('accepts the current pilot without claiming it is canonical or publication-ready', () => {
    const input = sample();
    expect(PilotDatasetSchema.parse(input)).toEqual(input);
  });

  it('rejects duplicate record IDs and future disclosures', () => {
    const input = sample();
    const incidents = records(input);
    incidents[1].id = incidents[0].id;
    incidents[0].disclosed = '2027-01-01';
    const result = PilotDatasetSchema.safeParse(input);
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues.map(issue => issue.message)).toEqual(expect.arrayContaining(['Duplicate pilot record ID', 'Disclosure follows snapshot date']));
  });

  it('rejects malformed dates, unknown status and missing evidence', () => {
    for (const [field, value] of [['disclosed', '2026-02-30'], ['status', 'unknown'], ['evidence', []]] as const) {
      const input = sample();
      records(input)[0][field] = value;
      expect(PilotDatasetSchema.safeParse(input).success).toBe(false);
    }
  });

  it('rejects an unexpectedly empty pilot snapshot', () => {
    const input = sample();
    input.incidents = [];
    expect(PilotDatasetSchema.safeParse(input).success).toBe(false);
  });

  it('requires HTTPS evidence without credentials', () => {
    for (const url of ['javascript:alert(1)', 'http://example.org/', 'https://user:password@example.org/']) {
      const input = sample();
      const evidence = records(input)[0].evidence as Record<string, unknown>[];
      evidence[0].url = url;
      expect(PilotDatasetSchema.safeParse(input).success).toBe(false);
    }
  });

  it('rejects actor origin without an evidence reference', () => {
    const input = sample();
    records(input)[0].origin = 'AUS';
    expect(PilotDatasetSchema.safeParse(input).success).toBe(false);
  });

  it('preserves unknown impact and location, rejects negative impact and impossible coordinates', () => {
    const input = sample();
    const incident = records(input)[0];
    incident.impact = null;
    incident.location = null;
    expect(PilotDatasetSchema.safeParse(input).success).toBe(true);
    incident.impact = { value: -1, unit: 'people', qualifier: 'estimated' };
    incident.location = { label: 'Example', coordinates: [181, 0], precision: 'organisation_city' };
    expect(PilotDatasetSchema.safeParse(input).success).toBe(false);
  });

  it('rejects repeated country associations rather than double-counting', () => {
    const input = sample();
    records(input)[0].countries = ['AUS', 'AUS'];
    expect(PilotDatasetSchema.safeParse(input).success).toBe(false);
  });

  it('CLI validates the existing pilot and clearly distinguishes it from publication', () => {
    const output = execFileSync(process.execPath, ['scripts/validate-data.mjs'], { encoding: 'utf8' });
    expect(output).toContain(`Validated ${records(sample()).length} pilot records`);
    expect(output).toContain('does not verify evidence or authorise publication');
  });

  it('CLI fails closed for missing files and invalid arguments', () => {
    const missing = spawnSync(process.execPath, ['scripts/validate-data.mjs', '--pilot', 'does-not-exist.json'], { encoding: 'utf8' });
    expect(missing.status).toBe(1);
    expect(missing.stderr).toContain('Could not read or parse');
    const invalid = spawnSync(process.execPath, ['scripts/validate-data.mjs', '--unknown'], { encoding: 'utf8' });
    expect(invalid.status).toBe(2);
    expect(invalid.stderr).toContain('Usage:');
    const wrongShape = spawnSync(process.execPath, ['scripts/validate-data.mjs', '--pilot', 'data/world.json'], { encoding: 'utf8' });
    expect(wrongShape.status).toBe(1);
    expect(wrongShape.stderr).toContain('incidents');
    const pilotAsCanonical = spawnSync(process.execPath, ['scripts/validate-data.mjs', '--canonical', 'data/incidents.json'], { encoding: 'utf8' });
    expect(pilotAsCanonical.status).toBe(1);
    expect(pilotAsCanonical.stderr).toContain('schemaVersion');
  });
});
