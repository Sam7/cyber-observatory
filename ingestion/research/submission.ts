import { reviewCandidate } from './candidate.ts';
import { reviewResearch } from './review.ts';

/** Route strictly typed inputs without granting publication rights. */
export function reviewSubmission(raw: unknown, dataset: unknown, tasks: readonly string[], ids: readonly string[] = [], fingerprints: readonly string[] = []) {
  return raw && typeof raw === 'object' && 'kind' in raw && raw.kind === 'candidate'
    ? reviewCandidate(raw, dataset, ids, fingerprints)
    : reviewResearch(raw, dataset, tasks, ids, fingerprints);
}
