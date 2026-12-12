import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { buildResearchQueue } from '../../ingestion/research/queue';
import { researchReport } from '../../ingestion/research/report';

it('reports draft coverage and review activity without counting unknown impact as measured', () => {
  const dataset = JSON.parse(readFileSync('data/review/canonical-draft.json', 'utf8'));
  const base = structuredClone(dataset.incidents[0]);
  const ref = base.evidenceIds[0];
  dataset.incidents = [{ ...base, impacts: [{ metric: 'people', unit: 'people', minimum: null, maximum: null, qualifier: 'unknown', evidenceIds: [ref] }], detection: null, classifications: [] }];
  const generation = buildResearchQueue(dataset, '2026-12-12');
  const report = researchReport(dataset, generation, [
    { path: 'data/research/attempts/a.json', stale: true },
    { path: 'data/research/contributions/b.json', stale: false },
  ]);
  expect(report).toMatchObject({ scope: 'unapproved_research_draft', incidents: 1,
    coverage: { detectionWithAnyBound: 0, quantifiedImpact: 0, incidentClassification: 0 },
    submissions: { retainedAttempts: 1, retainedProposals: 1, staleAttempts: 1, staleProposals: 0 },
    scheduling: { eligible: 1, selected: 1 },
  });
  expect(report.limitations.join(' ')).toContain('not an accepted enrichment');
  dataset.incidents[0].impacts[0].minimum = 0;
  expect(researchReport(dataset, buildResearchQueue(dataset, '2026-12-12'), []).coverage.quantifiedImpact).toBe(0);
  dataset.incidents[0].impacts[0].qualifier = 'measured';
  expect(researchReport(dataset, buildResearchQueue(dataset, '2026-12-12'), []).coverage.quantifiedImpact).toBe(1);
});
