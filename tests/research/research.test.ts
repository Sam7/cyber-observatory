import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { fingerprintDataset } from '../../ingestion/publication/eligibility';
import { buildResearchQueue } from '../../ingestion/research/queue';
import { verifyResearchGeneration } from '../../ingestion/research/queue-validation';
import { reviewResearch } from '../../ingestion/research/review';
import { ResearchContributionSchema } from '../../ingestion/research/schema';
import { ResearchCandidateSchema, reviewCandidate } from '../../ingestion/research/candidate';

const dataset = JSON.parse(readFileSync('data/review/canonical-draft.json', 'utf8'));
const input = () => ({ schemaVersion: 1 as const, contributionId: 'synthetic-1', taskId: 'research-incident-optus-2022', incidentId: 'incident-optus-2022', baseSnapshot: fingerprintDataset(dataset), runId: 'synthetic-run', researchedAt: '2026-12-12T00:00:00Z', method: 'human' as const, outcome: 'partial' as const, sources: [], evidence: [], observations: [{ id: 'synthetic-observation', field: 'disclosure' as const, value: { earliest: null, latest: '2022-09-22' }, status: 'reported' as const, evidenceIds: ['oaic-optus-2025'] }], questionsResolved: [], questionsUnresolved: ['Find first public disclosure'], sourceCategoriesChecked: ['regulator'], concerns: [] });
describe('research proposal boundary', () => {
  it('generates stable tasks and compact contexts from existing canonical concepts', () => {
    const first = buildResearchQueue(dataset, '2026-12-12');
    expect(buildResearchQueue(dataset, '2026-12-12')).toEqual(first);
    expect(first.contexts.every(context => context.generationId === first.queue.generationId)).toBe(true);
    expect(buildResearchQueue(dataset, '2026-12-13').queue.generationId).not.toBe(first.queue.generationId);
    expect(first.queue.tasks).toHaveLength(dataset.incidents.length);
    expect(first.contexts.find(item => item.incidentId === 'incident-optus-2022')?.evidence.some(item => item.id === 'oaic-optus-2025')).toBe(true);
    const withImpact = dataset.incidents.find((item: { impacts: unknown[] }) => item.impacts.length);
    const packet = first.contexts.find(item => item.incidentId === withImpact.id)!;
    expect(packet.impacts).toEqual(withImpact.impacts);
    expect(packet.impacts.flatMap(item => item.evidenceIds).every(id => packet.evidence.some(item => item.id === id))).toBe(true);
  });
  it('rotates an oversized historical backlog while reserving historical places', () => {
    const historical = structuredClone(dataset);
    historical.incidents = Array.from({ length: 30 }, (_, i) => ({ ...structuredClone(dataset.incidents[0]), id: `incident-history-${String(i).padStart(2, '0')}` }));
    const seen = new Set<string>();
    for (let day = 1; day <= 10; day++) {
      const date = `2026-12-${String(day).padStart(2, '0')}`;
      const queue = buildResearchQueue(historical, date).queue;
      expect(queue.tasks).toHaveLength(15);
      for (const task of queue.tasks.slice(0, 3)) seen.add(task.incidentId);
      expect(buildResearchQueue(historical, date).queue).toEqual(queue);
    }
    expect(seen.size).toBe(30);
    const mixed = structuredClone(historical);
    mixed.incidents.push(...Array.from({ length: 10 }, (_, i) => ({ ...structuredClone(dataset.incidents[0]), id: `incident-recent-${i}`, disclosure: { earliest: `2026-12-${String(i + 1).padStart(2, '0')}`, latest: `2026-12-${String(i + 1).padStart(2, '0')}` } })));
    const tasks = buildResearchQueue(mixed, '2026-12-12').queue.tasks;
    expect(tasks.filter(task => task.priority === 'historical')).toHaveLength(5);
    expect(tasks.filter(task => task.priority === 'recent')).toHaveLength(10);
    expect(tasks[0].incidentId).toBe('incident-recent-9');
  });
  it('prioritises an explicit dispute over a newer otherwise equivalent report', () => {
    const sample = structuredClone(dataset);
    const base = structuredClone(dataset.incidents[0]);
    sample.incidents = [
      { ...structuredClone(base), id: 'incident-newer', status: 'confirmed', disclosure: { earliest: '2026-12-11', latest: '2026-12-11' } },
      { ...structuredClone(base), id: 'incident-disputed', status: 'disputed', disclosure: { earliest: '2026-12-05', latest: '2026-12-05' } },
    ];
    const result = buildResearchQueue(sample, '2026-12-12');
    expect(result.queue.tasks[0]).toMatchObject({ incidentId: 'incident-disputed', priority: 'recent' });
    expect(result.queue.tasks[0].priorityReasons).toContain('A statement or incident is disputed (+8)');
    expect(result.contexts.find(item => item.incidentId === 'incident-disputed')?.questions).toContain('Investigate disputed statements and preserve conflicting evidence.');
    expect(result.queue.tasks[0].priorityScore).toBeGreaterThan(result.queue.tasks[1].priorityScore);
  });
  it('promotes an older incident when dated material evidence follows disclosure', () => {
    const sample = structuredClone(dataset);
    const incident = sample.incidents[0];
    const claim = incident.claims.find((item: { status: string }) => item.status === 'confirmed' || item.status === 'credible_secondary');
    const evidence = sample.evidence.find((item: { id: string }) => item.id === claim.evidenceIds[0]);
    evidence.published = { earliest: '2026-12-10', latest: '2026-12-10' };
    const taskId = `research-${incident.id}`;
    const task = buildResearchQueue(sample, '2026-12-13').queue.tasks.find(item => item.taskId === taskId);
    expect(task?.priority).toBe('follow_up');
    expect(task?.priorityReasons).toContain('Dated evidence after disclosure (2026-12-10) (+8)');
    expect(buildResearchQueue(sample, '2026-12-09').queue.tasks.find(item => item.taskId === taskId)?.priority).toBe('historical');
  });
  it('scores current claims and unknown impact without mislabelling partial dates', () => {
    const sample = structuredClone(dataset);
    const base = structuredClone(dataset.incidents[0]);
    const ref = base.evidenceIds[0];
    sample.incidents = [{ ...base, id: 'incident-test', status: 'confirmed', disclosure: { earliest: '2026-12-01', latest: null }, dateEvidence: undefined,
      claims: [
        { id: 'claim-old', subject: 'Test', statement: 'Disputed report', status: 'disputed', evidenceIds: [ref], supersedesClaimId: null },
        { id: 'claim-new', subject: 'Test', statement: 'Later correction', status: 'confirmed', evidenceIds: [ref], supersedesClaimId: 'claim-old' },
      ], impacts: [{ metric: 'people', minimum: null, maximum: null, unit: 'people', qualifier: 'unknown', evidenceIds: [ref] }] }];
    const context = buildResearchQueue(sample, '2026-12-12').contexts[0];
    expect(context.priorityReasons).not.toContain('A statement or incident is disputed (+8)');
    expect(context.priorityReasons).toContain('Quantified impact is unknown in this dataset (+2)');
    expect(context.priorityReasons).toContain('Disclosure upper bound is unavailable or after the evaluation date');
    expect(context.questions).toContain('Find evidence of impact, preserving scope and uncertainty.');
    expect(context.claims).toHaveLength(2);
  });
  it('holds a source-linked proposal and fails closed on invalid evidence, duplicates and dates', () => {
    const proposal = input(); const tasks = [proposal.taskId];
    expect(reviewResearch(proposal, dataset, tasks)).toMatchObject({ stale: false, status: 'maintainer_review_required', publication: 'not_authorised' });
    expect(reviewResearch({ ...proposal, baseSnapshot: '0'.repeat(64) }, dataset, tasks).stale).toBe(true);
    expect(() => reviewResearch(proposal, dataset, tasks, [proposal.contributionId])).toThrow('Duplicate contribution');
    const prior = reviewResearch(proposal, dataset, tasks).contentFingerprint;
    expect(() => reviewResearch({ ...proposal, contributionId: 'later-copy', runId: 'later', researchedAt: '2026-12-13T00:00:00Z' }, dataset, tasks, [], [prior])).toThrow('Duplicate contribution content');
    expect(reviewResearch({ ...proposal, contributionId: 'new-evidence', observations: [{ ...proposal.observations[0], evidenceIds: ['optus-notice-2022'] }] }, dataset, tasks, [], [prior]).status).toBe('maintainer_review_required');
    expect(() => reviewResearch({ ...proposal, observations: [{ ...proposal.observations[0], evidenceIds: ['nz-opc-rbnz-2021'] }] }, dataset, tasks)).toThrow('unrelated');
    expect(() => reviewResearch({ ...proposal, observations: [{ ...proposal.observations[0], value: { earliest: '2022-10-01', latest: '2022-09-01' } }] }, dataset, tasks)).toThrow();
    expect(() => reviewResearch({ ...proposal, outcome: 'no_material_found' }, dataset, tasks)).toThrow('Unsuccessful search');
    expect(() => reviewResearch({ ...proposal, unexpected: true }, dataset, tasks)).toThrow();
  });
  it('backs off unsuccessful searches without treating them as negative facts', () => {
    const proposal = input();
    const attempt = { ...proposal, outcome: 'no_material_found', observations: [], researchedAt: '2026-12-11T00:00:00Z' };
    const result = buildResearchQueue(dataset, '2026-12-12', [attempt]);
    expect(result.queue.generationId).not.toBe(buildResearchQueue(dataset, '2026-12-12').queue.generationId);
    expect(result.contexts.every(context => context.generationId === result.queue.generationId)).toBe(true);
    expect(result.contexts.find(item => item.taskId === attempt.taskId)).toMatchObject({ attemptCount: 1, lifecycle: 'temporarily_exhausted', nextEligible: '2027-01-10', previousAttempts: [{ contributionId: attempt.contributionId, sourceCategoriesChecked: ['regulator'], stale: false }] });
    expect(result.queue.tasks.some(item => item.taskId === attempt.taskId)).toBe(false);
    const stale = buildResearchQueue(dataset, '2026-12-12', [{ ...attempt, baseSnapshot: '0'.repeat(64) }]);
    expect(stale.queue.tasks.find(item => item.taskId === attempt.taskId)?.attemptCount).toBe(0);
    expect(stale.contexts.find(item => item.taskId === attempt.taskId)?.previousAttempts[0].stale).toBe(true);
    expect(() => buildResearchQueue(dataset, '2026-12-12', [attempt, attempt])).toThrow('Duplicate contribution');
    expect(() => buildResearchQueue(dataset, '2026-12-12', [attempt, { ...attempt, contributionId: 'copy', runId: 'other-run' }])).toThrow('Duplicate contribution content');
    expect(() => buildResearchQueue(dataset, '2026-12-12', [attempt, { ...attempt, contributionId: 'offset-copy', researchedAt: '2026-12-11T11:00:00+11:00' }])).toThrow('Duplicate contribution content');
    expect(buildResearchQueue(dataset, '2026-12-12', [attempt, { ...attempt, contributionId: 'second', runId: 'other-run', researchedAt: '2026-12-12T00:00:00Z' }]).contexts.find(item => item.taskId === attempt.taskId)?.attemptCount).toBe(2);
  });
  it('holds current proposals for review without suppressing old or stale work indefinitely', () => {
    const proposal = input();
    const current = buildResearchQueue(dataset, '2026-12-12', [], [proposal]);
    expect(current.contexts.find(item => item.taskId === proposal.taskId)).toMatchObject({ lifecycle: 'requires_maintainer_review', nextEligible: '2027-01-11', pendingContributions: [{ contributionId: proposal.contributionId, reviewStatus: 'unreviewed' }] });
    expect(current.queue.tasks.some(item => item.taskId === proposal.taskId)).toBe(false);
    expect(buildResearchQueue(dataset, '2027-01-11', [], [proposal]).queue.tasks.some(item => item.taskId === proposal.taskId)).toBe(true);
    expect(buildResearchQueue(dataset, '2026-12-12', [], [{ ...proposal, baseSnapshot: '0'.repeat(64) }]).queue.tasks.some(item => item.taskId === proposal.taskId)).toBe(true);
    expect(() => verifyResearchGeneration(dataset, '2026-12-12', [], buildResearchQueue(dataset, '2026-12-12').queue, buildResearchQueue(dataset, '2026-12-12').contexts, [proposal])).toThrow('queue differs');
  });
  it('rejects missing, mixed or stale generated packets', () => {
    const date = '2026-12-12';
    const first = buildResearchQueue(dataset, date);
    expect(() => verifyResearchGeneration(dataset, date, [], first.queue, first.contexts)).not.toThrow();
    expect(() => verifyResearchGeneration(dataset, date, [], first.queue, first.contexts.slice(1))).toThrow('contexts differ');
    const modified = structuredClone(first.contexts);
    modified[0].generationId = '0'.repeat(64);
    expect(() => verifyResearchGeneration(dataset, date, [], first.queue, modified)).toThrow('contexts differ');
    const attempt = { ...input(), outcome: 'no_material_found', observations: [], researchedAt: '2026-12-11T00:00:00Z' };
    expect(() => verifyResearchGeneration(dataset, date, [attempt], first.queue, first.contexts)).toThrow('queue differs');
  });
  it('keeps external v1 schemas frozen and in sync with their runtime definitions', () => {
    const contracts = [
      ['contribution', ResearchContributionSchema, '6c1017607723abba74c234d54c01b8f3aea427498bdf06b85f6f28836f579158'],
      ['candidate', ResearchCandidateSchema, '6ab22097deae2b32cae8beb980fa3021df5943efb9eb28b237c3ccb40a810ec5'],
    ] as const;
    for (const [name, runtime, digest] of contracts) {
      const external = JSON.parse(readFileSync(`schemas/research-${name}.schema.json`, 'utf8'));
      expect(external).toEqual(z.toJSONSchema(runtime));
      expect(createHash('sha256').update(JSON.stringify(external)).digest('hex')).toBe(digest);
    }
  });
  it('holds a new candidate for identity review and never creates an incident', () => {
    const candidate = JSON.parse(readFileSync('tests/fixtures/research/candidate.json', 'utf8'));
    const result = reviewCandidate(candidate, dataset);
    expect(result).toMatchObject({ incidentId: null, possibleMatches: [], publication: 'not_authorised', status: 'identity_and_maintainer_review_required' });
    const match = reviewCandidate({ ...candidate, organisation: { ...candidate.organisation, name: 'Qantas' } }, dataset);
    expect(match.possibleMatches).toContain('incident-qantas-2025');
    expect(match.incidentId).toBeNull();
    const qantasEvidence = dataset.evidence.find((entry: { id: string }) => entry.id === 'oaic-qantas-2026');
    const byUrl = reviewCandidate({ ...candidate, evidence: [{ ...candidate.evidence[0], url: qantasEvidence.url }] }, dataset);
    expect(byUrl.matchReasons).toContainEqual({ incidentId: 'incident-qantas-2025', reasons: ['evidence_url'] });
    const pdfDataset = structuredClone(dataset);
    pdfDataset.evidence.find((item: { id: string }) => item.id === qantasEvidence.id).url = 'https://example.org/report.pdf#page=2';
    const byFragment = reviewCandidate({ ...candidate, evidence: [{ ...candidate.evidence[0], url: 'https://example.org/report.pdf#page=3' }] }, pdfDataset);
    expect(byFragment.matchReasons).toContainEqual({ incidentId: 'incident-qantas-2025', reasons: ['evidence_url'] });
    pdfDataset.evidence.find((item: { id: string }) => item.id === qantasEvidence.id).url = 'https://example.org/portal#/incidents/alpha';
    const otherRoute = reviewCandidate({ ...candidate, evidence: [{ ...candidate.evidence[0], url: 'https://example.org/portal#/incidents/bravo' }] }, pdfDataset);
    expect(otherRoute.matchReasons.some(item => item.incidentId === 'incident-qantas-2025')).toBe(false);
    const differentQuery = reviewCandidate({ ...candidate, evidence: [{ ...candidate.evidence[0], url: `${qantasEvidence.url}?different=1` }] }, dataset);
    expect(differentQuery.matchReasons.some(item => item.incidentId === 'incident-qantas-2025')).toBe(false);
    const withUnlinkedOrg = structuredClone(dataset);
    withUnlinkedOrg.organisations.push({ id: 'unlinked-organisation', name: candidate.organisation.name, aliases: [] });
    const orgOnly = reviewCandidate(candidate, withUnlinkedOrg);
    expect(orgOnly.possibleOrganisationMatches).toContain('unlinked-organisation');
    expect(orgOnly.possibleMatches).toEqual([]);
    expect(() => reviewCandidate({ ...candidate, contributionId: 'copied-candidate', runId: 'later-run', researchedAt: '2026-12-13T00:00:00Z' }, dataset, [], [result.contentFingerprint])).toThrow('Duplicate contribution content');
    expect(() => reviewCandidate({ ...candidate, observations: [{ ...candidate.observations[0], evidenceIds: ['missing'] }] }, dataset)).toThrow('evidence');
    expect(() => reviewCandidate({ ...candidate, evidence: [{ ...candidate.evidence[0], url: 'https://user:password@example.org/' }] }, dataset)).toThrow('Unsafe');
    expect(buildResearchQueue(dataset, '2026-12-12', [], [candidate]).queue.totalTasks).toBe(dataset.incidents.length);
  });
  it('accepts the example proposal forms and rejects the invalid example', () => {
    for (const name of ['complete', 'partial', 'unsuccessful', 'correction', 'contradiction']) {
      const example = JSON.parse(readFileSync(`tests/fixtures/research/${name}.json`, 'utf8'));
      expect(reviewResearch(example, dataset, [example.taskId]).status).toBe('maintainer_review_required');
    }
    expect(ResearchContributionSchema.safeParse(JSON.parse(readFileSync('tests/fixtures/research/invalid.json', 'utf8'))).success).toBe(false);
  });
});
