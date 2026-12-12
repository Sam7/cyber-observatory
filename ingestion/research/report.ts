import { CanonicalDatasetSchema } from '../../src/domain/schema.ts';
import type { buildResearchQueue } from './queue.ts';
import { hasQuantifiedImpact } from './impact.ts';

/** Counts describe the validated research draft, not verified or published facts. */
export function researchReport(rawDataset: unknown, generation: ReturnType<typeof buildResearchQueue>, submissions: readonly { path: string; stale: boolean }[]) {
  const dataset = CanonicalDatasetSchema.parse(rawDataset);
  const incidents = dataset.incidents;
  const currentDispute = (incident: typeof incidents[number]) => {
    const superseded = new Set(incident.claims.map(claim => claim.supersedesClaimId).filter(Boolean));
    return incident.status === 'disputed' || incident.claims.some(claim => claim.status === 'disputed' && !superseded.has(claim.id));
  };
  const lifecycle = { pending: 0, due: 0, temporarily_exhausted: 0, requires_maintainer_review: 0 };
  for (const context of generation.contexts) {
    if (context.lifecycle in lifecycle) lifecycle[context.lifecycle as keyof typeof lifecycle]++;
  }
  return {
    scope: 'unapproved_research_draft', asOf: generation.queue.asOf, snapshot: generation.queue.baseSnapshot,
    incidents: incidents.length,
    coverage: {
      disclosureWithAnyBound: incidents.filter(item => item.disclosure !== null).length,
      detectionWithAnyBound: incidents.filter(item => item.detection !== null).length,
      quantifiedImpact: incidents.filter(item => hasQuantifiedImpact(item.impacts)).length,
      incidentClassification: incidents.filter(item => (item.classifications?.length ?? 0) > 0).length,
      currentDispute: incidents.filter(currentDispute).length,
    },
    scheduling: { ...lifecycle, eligible: generation.queue.dueTasks, selected: generation.queue.tasks.length },
    submissions: {
      retainedAttempts: submissions.filter(item => item.path.startsWith('data/research/attempts/')).length,
      retainedProposals: submissions.filter(item => item.path.startsWith('data/research/contributions/')).length,
      staleAttempts: submissions.filter(item => item.stale && item.path.startsWith('data/research/attempts/')).length,
      staleProposals: submissions.filter(item => item.stale && item.path.startsWith('data/research/contributions/')).length,
    },
    limitations: ['Counts describe recorded draft information, not verified facts or source completeness.', 'A proposal is not an accepted enrichment; acceptance, rejection and primary-source status are not measured.'],
  };
}
