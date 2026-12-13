import { CanonicalDatasetSchema } from '../../src/domain/schema.ts';
import { fingerprintDataset } from '../publication/eligibility.ts';
import { ResearchContributionSchema } from './schema.ts';
import { reviewResearch } from './review.ts';
import { reviewCandidate } from './candidate.ts';
import { ResearchCandidateSchema } from './candidate.ts';
import { hasQuantifiedImpact } from './impact.ts';

const dayMs = 86_400_000;

/** Deterministic research planning; the supplied date is a reproducible UTC evaluation cutoff. */
export function buildResearchQueue(raw: unknown, asOf: string, rawAttempts: unknown[] = [], rawContributions: unknown[] = []) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(asOf) || new Date(`${asOf}T00:00:00Z`).toISOString().slice(0, 10) !== asOf) throw new Error('Invalid evaluation date');
  const dataset = CanonicalDatasetSchema.parse(raw); const snapshot = fingerprintDataset(dataset);
  const orgs = new Map(dataset.organisations.map(item => [item.id, item]));
  const evidence = new Map(dataset.evidence.map(item => [item.id, item]));
  const cutoff = Date.parse(`${asOf}T00:00:00Z`);
  const taskIds = dataset.incidents.map(item => `research-${item.id}`);
  const attemptIds = new Set<string>();
  const attemptContent = new Set<string>();
  const attempts = rawAttempts.map(raw => {
    const attempt = ResearchContributionSchema.parse(raw);
    if (attempt.outcome !== 'no_material_found') throw new Error('Attempt records must contain unsuccessful searches only');
    const result = reviewResearch(attempt, dataset, taskIds, [...attemptIds], [...attemptContent]);
    attemptIds.add(attempt.contributionId);
    attemptContent.add(result.contentFingerprint);
    if (Date.parse(attempt.researchedAt) >= cutoff + 86_400_000) throw new Error('Research attempt is after the evaluation date');
    return { ...attempt, stale: result.stale };
  });
  const contributions = rawContributions.map(raw => {
    if (raw && typeof raw === 'object' && 'kind' in raw && raw.kind === 'candidate') {
      const candidate = ResearchCandidateSchema.parse(raw);
      const result = reviewCandidate(candidate, dataset, [...attemptIds], [...attemptContent]);
      attemptIds.add(candidate.contributionId); attemptContent.add(result.contentFingerprint);
      if (Date.parse(candidate.researchedAt) >= cutoff + 86_400_000) throw new Error('Research contribution is after the evaluation date');
      return null;
    }
    const contribution = ResearchContributionSchema.parse(raw);
    if (contribution.outcome === 'no_material_found') throw new Error('Unsuccessful searches belong in attempts');
    const result = reviewResearch(contribution, dataset, taskIds, [...attemptIds], [...attemptContent]);
    attemptIds.add(contribution.contributionId);
    attemptContent.add(result.contentFingerprint);
    if (Date.parse(contribution.researchedAt) >= cutoff + 86_400_000) throw new Error('Research contribution is after the evaluation date');
    return { ...contribution, stale: result.stale };
  }).filter(item => item !== null);
  const contexts = dataset.incidents.map(incident => {
    const date = incident.disclosure?.latest ?? null;
    const age = date && date <= asOf ? Math.floor((cutoff - Date.parse(`${date}T00:00:00Z`)) / 86_400_000) : null;
    const hasMeasuredImpact = hasQuantifiedImpact(incident.impacts);
    const superseded = new Set(incident.claims.map(claim => claim.supersedesClaimId).filter(Boolean));
    const currentClaims = incident.claims.filter(claim => !superseded.has(claim.id));
    const materialEvidenceIds = [...currentClaims.filter(claim => claim.status === 'confirmed' || claim.status === 'credible_secondary').flatMap(claim => claim.evidenceIds), ...incident.impacts.flatMap(impact => impact.evidenceIds), ...(incident.classifications ?? []).flatMap(item => item.evidenceIds)];
    const latestMaterialEvidence = materialEvidenceIds.map(id => evidence.get(id)?.published)
      .flatMap(published => published?.earliest && published.earliest === published.latest && date && published.earliest > date && published.earliest <= asOf ? [published.earliest] : [])
      .sort().at(-1);
    const recentDevelopment = latestMaterialEvidence !== undefined && cutoff - Date.parse(latestMaterialEvidence) <= 30 * dayMs;
    const questions = [!incident.disclosure?.earliest && 'Establish the earliest supported public disclosure date.', !incident.occurrence && 'Determine whether the occurrence date or interval is documented.', !hasMeasuredImpact && 'Find evidence of impact, preserving scope and uncertainty.', !incident.classifications?.length && 'Identify incident types supported by direct evidence.', !incident.parties.some(party => party.sector) && 'Check whether an affected organisation sector can be supported.'].filter((item): item is string => Boolean(item));
    const disputed = incident.status === 'disputed' || currentClaims.some(claim => claim.status === 'disputed');
    const correction = incident.status === 'retracted' || currentClaims.some(claim => claim.status === 'retracted');
    if (disputed) questions.unshift('Investigate disputed statements and preserve conflicting evidence.');
    if (correction) questions.unshift('Check the scope and evidence for retracted statements or corrections.');
    if (recentDevelopment) questions.unshift('Verify the latest dated evidence and identify what changed since disclosure.');
    if (!questions.length) questions.push('Check for material corrections or new authoritative evidence.');
    const priority: 'recent' | 'follow_up' | 'historical' = age !== null && age <= 30 ? 'recent' : recentDevelopment || (age !== null && age <= 90) ? 'follow_up' : 'historical';
    // Signals reflect research value, not a judgment that the incident or its impact is significant.
    const signals = [
      recentDevelopment && { points: 8, reason: `Dated evidence after disclosure (${latestMaterialEvidence})` },
      disputed && { points: 8, reason: 'A statement or incident is disputed' },
      correction && { points: 8, reason: 'A statement or incident is retracted' },
      !hasMeasuredImpact && { points: 2, reason: 'Quantified impact is unknown in this dataset' },
      !incident.classifications?.length && { points: 1, reason: 'Incident classification is undocumented in this dataset' },
      !incident.disclosure?.earliest && { points: 1, reason: 'Earliest disclosure date is unknown' },
    ].filter((signal): signal is { points: number; reason: string } => Boolean(signal));
    const priorityScore = signals.reduce((sum, signal) => sum + signal.points, 0);
    const allHistory = attempts.filter(item => item.incidentId === incident.id).sort((a, b) => Date.parse(b.researchedAt) - Date.parse(a.researchedAt) || a.contributionId.localeCompare(b.contributionId));
    const history = allHistory.filter(item => !item.stale);
    const baseDays = age !== null && age <= 7 ? 1 : priority === 'recent' || recentDevelopment ? 3 : priority === 'follow_up' ? 7 : 30;
    const delay = Math.min(180, baseDays * 2 ** Math.min(Math.max(history.length - 1, 0), 3));
    const pending = contributions.filter(item => item.incidentId === incident.id).sort((a, b) => Date.parse(b.researchedAt) - Date.parse(a.researchedAt) || a.contributionId.localeCompare(b.contributionId));
    const reviewDate = (timestamp: string) => new Date(Date.parse(timestamp)).toISOString().slice(0, 10);
    const active = pending.filter(item => !item.stale && item.observations.length > 0 && Date.parse(`${reviewDate(item.researchedAt)}T00:00:00Z`) + 30 * 86_400_000 > cutoff);
    const attemptEligible = history.length ? new Date(Date.parse(history[0].researchedAt) + delay * 86_400_000).toISOString().slice(0, 10) : asOf;
    const reviewEligible = active.length ? new Date(Date.parse(`${reviewDate(active[0].researchedAt)}T00:00:00Z`) + 30 * 86_400_000).toISOString().slice(0, 10) : asOf;
    const nextEligible = attemptEligible > reviewEligible ? attemptEligible : reviewEligible;
    const evidenceRefs = [...new Set([...incident.evidenceIds, ...incident.parties.flatMap(item => item.evidenceIds), ...incident.claims.flatMap(item => item.evidenceIds), ...incident.impacts.flatMap(item => item.evidenceIds), ...incident.geographies.flatMap(item => item.evidenceIds)])];
    return { schemaVersion: 1, taskId: `research-${incident.id}`, incidentId: incident.id, baseSnapshot: snapshot, priority, priorityScore, priorityReasons: [age === null ? 'Disclosure upper bound is unavailable or after the evaluation date' : `Disclosure upper bound is ${age} days before the evaluation date`, ...signals.map(signal => `${signal.reason} (+${signal.points})`)], questions, attemptCount: history.length, lastAttempt: history[0]?.researchedAt ?? null, nextEligible, lifecycle: active.length ? 'requires_maintainer_review' : nextEligible > asOf ? 'temporarily_exhausted' : history.length ? 'due' : 'pending', organisations: incident.parties.map(party => ({ id: party.organisationId, name: orgs.get(party.organisationId)!.name, aliases: orgs.get(party.organisationId)!.aliases, role: party.role, evidenceIds: party.evidenceIds, sector: party.sector?.category ?? null, sectorEvidenceIds: party.sector?.evidenceIds ?? [] })), dates: { disclosure: incident.disclosure, occurrence: incident.occurrence, detection: incident.detection, evidence: incident.dateEvidence ?? {} }, claims: incident.claims, classifications: incident.classifications ?? [], impacts: incident.impacts, geographies: incident.geographies, pendingContributions: pending.slice(0, 5).map(item => ({ contributionId: item.contributionId, researchedAt: item.researchedAt, stale: item.stale, observations: item.observations.length, reviewStatus: 'unreviewed' })), previousAttempts: allHistory.slice(0, 5).map(item => ({ contributionId: item.contributionId, researchedAt: item.researchedAt, sourceCategoriesChecked: item.sourceCategoriesChecked, questionsUnresolved: item.questionsUnresolved, stale: item.stale })), evidence: evidenceRefs.map(id => { const item = evidence.get(id)!; return { id, sourceId: item.sourceId, url: item.url, published: item.published, ...(item.title && { title: item.title }), ...(item.locator && { locator: item.locator }) }; }), limitations: ['Research draft only; facts, rights and identity are not approved.', 'Use the contribution schema; do not change canonical or public data.', 'Previous attempts are limited to the five most recent; stale attempts do not affect scheduling.'] };
  }).sort((a, b) => a.taskId.localeCompare(b.taskId));
  const rank = { recent: 0, follow_up: 1, historical: 2 } as const;
  // Rotate a contiguous historical window by the reserved daily allocation. This
  // avoids permanently selecting the same IDs when the backlog exceeds 15.
  const historical = contexts.filter(item => (item.lifecycle === 'pending' || item.lifecycle === 'due') && item.priority === 'historical');
  const offset = historical.length ? (Math.floor(cutoff / 86_400_000) * 3) % historical.length : 0;
  const historicalRank = new Map([...historical.slice(offset), ...historical.slice(0, offset)].map((item, index) => [item.taskId, index]));
  const disclosureDates = new Map(contexts.map(item => [item.taskId, item.dates.disclosure?.latest ?? '']));
  const candidates = contexts.filter(item => item.lifecycle === 'pending' || item.lifecycle === 'due').map(item => ({ taskId: item.taskId, incidentId: item.incidentId, priority: item.priority, priorityScore: item.priorityScore, priorityReasons: item.priorityReasons, lifecycle: item.lifecycle, attemptCount: item.attemptCount, nextEligible: item.nextEligible, contextPath: `data/generated/research-context/${item.taskId}.json` })).sort((a, b) => rank[a.priority] - rank[b.priority] || (a.priority === 'historical' ? historicalRank.get(a.taskId)! - historicalRank.get(b.taskId)! : b.priorityScore - a.priorityScore || disclosureDates.get(b.taskId)!.localeCompare(disclosureDates.get(a.taskId)!)) || a.taskId.localeCompare(b.taskId));
  const tasks = (['recent', 'follow_up', 'historical'] as const).flatMap((priority, i) => candidates.filter(task => task.priority === priority).slice(0, [8, 4, 3][i]));
  const selected = new Set(tasks.map(task => task.taskId));
  for (const task of candidates) if (tasks.length < 15 && !selected.has(task.taskId)) { tasks.push(task); selected.add(task.taskId); }
  const generationId = createHash('sha256').update(JSON.stringify({ asOf, snapshot, contexts, tasks })).digest('hex');
  return { queue: { schemaVersion: 1, asOf, baseSnapshot: snapshot, generationId, status: 'research_draft_only', totalTasks: contexts.length, dueTasks: candidates.length, tasks }, contexts: contexts.map(context => ({ ...context, generationId })) };
}
import { createHash } from 'node:crypto';
