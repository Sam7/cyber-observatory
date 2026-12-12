import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { fingerprintDataset } from '../../ingestion/publication/eligibility';
import { buildResearchQueue } from '../../ingestion/research/queue';
import { reviewResearch } from '../../ingestion/research/review';
import { ResearchContributionSchema } from '../../ingestion/research/schema';

const dataset = JSON.parse(readFileSync('data/review/canonical-draft.json', 'utf8'));
const input = () => ({ schemaVersion: 1 as const, contributionId: 'synthetic-1', taskId: 'research-incident-optus-2022', incidentId: 'incident-optus-2022', baseSnapshot: fingerprintDataset(dataset), runId: 'synthetic-run', researchedAt: '2026-12-12T00:00:00Z', method: 'human' as const, outcome: 'partial' as const, sources: [], evidence: [], observations: [{ id: 'synthetic-observation', field: 'disclosure' as const, value: { earliest: null, latest: '2022-09-22' }, status: 'reported' as const, evidenceIds: ['oaic-optus-2025'] }], questionsResolved: [], questionsUnresolved: ['Find first public disclosure'], sourceCategoriesChecked: ['regulator'], concerns: [] });
describe('research proposal boundary', () => {
  it('generates stable tasks and compact contexts from existing canonical concepts', () => {
    const first = buildResearchQueue(dataset, '2026-12-12');
    expect(buildResearchQueue(dataset, '2026-12-12')).toEqual(first);
    expect(first.queue.tasks).toHaveLength(dataset.incidents.length);
    expect(first.contexts.find(item => item.incidentId === 'incident-optus-2022')?.evidence.some(item => item.id === 'oaic-optus-2025')).toBe(true);
  });
  it('holds a source-linked proposal and fails closed on invalid evidence, duplicates and dates', () => {
    const proposal = input(); const tasks = [proposal.taskId];
    expect(reviewResearch(proposal, dataset, tasks)).toMatchObject({ stale: false, status: 'maintainer_review_required', publication: 'not_authorised' });
    expect(reviewResearch({ ...proposal, baseSnapshot: '0'.repeat(64) }, dataset, tasks).stale).toBe(true);
    expect(() => reviewResearch(proposal, dataset, tasks, [proposal.contributionId])).toThrow('Duplicate contribution');
    expect(() => reviewResearch({ ...proposal, observations: [{ ...proposal.observations[0], evidenceIds: ['nz-opc-rbnz-2021'] }] }, dataset, tasks)).toThrow('unrelated');
    expect(() => reviewResearch({ ...proposal, observations: [{ ...proposal.observations[0], value: { earliest: '2022-10-01', latest: '2022-09-01' } }] }, dataset, tasks)).toThrow();
    expect(() => reviewResearch({ ...proposal, outcome: 'no_material_found' }, dataset, tasks)).toThrow('Unsuccessful search');
    expect(() => reviewResearch({ ...proposal, unexpected: true }, dataset, tasks)).toThrow();
  });
  it('keeps the published JSON Schema in sync with the runtime contract', () => {
    expect(JSON.parse(readFileSync('schemas/research-contribution.schema.json', 'utf8'))).toEqual(z.toJSONSchema(ResearchContributionSchema));
  });
});
