import type { PublishedDetails } from './published-snapshot.ts';

type Claim = PublishedDetails['incidents'][number]['claims'][number];
export const undisclosedFinding = 'No separate finding recorded.';
const topics = [
  { subject: 'data exposure', label: 'Data exposure' },
  { subject: 'attack method', label: 'Attack method' },
  { subject: 'attribution', label: 'Attribution' },
] as const;

/** Only an explicit editorial subject can place a claim in these rows. */
export function incidentKnowledge(claims: readonly Claim[]) {
  const superseded = new Set(claims.flatMap(claim => claim.supersedesClaimId ? [claim.supersedesClaimId] : []));
  const active = claims.filter(claim => !superseded.has(claim.id));
  return {
    topics: topics.map(topic => ({ ...topic, claims: active.filter(claim => claim.subject === topic.subject) })),
    other: active.filter(claim => !topics.some(topic => topic.subject === claim.subject)),
    history: claims.filter(claim => superseded.has(claim.id)),
  };
}
