import { execFileSync } from 'node:child_process';
import { TextDecoder } from 'node:util';
import { reviewSubmission } from './submission.ts';

const sha = /^[a-f0-9]{40}$/;
const allowed = /^data\/research\/(contributions|attempts)\/[a-z0-9][a-z0-9._-]{0,119}\.json$/;
function git(repo: string, args: string[], maxBuffer = 2_000_000): Buffer {
  return execFileSync('git', ['-C', repo, ...args], { encoding: 'buffer', maxBuffer, timeout: 15_000, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
}
const decode = (bytes: Uint8Array) => new TextDecoder('utf-8', { fatal: true }).decode(bytes);

/** Inspect proposed Git blobs without checking out or executing proposed files. */
export function validateResearchPullRequest(repo: string, base: string, head: string, dataset: unknown, taskIds: readonly string[], existingIds: readonly string[] = [], existingContent: readonly string[] = [], options: { now?: string; queueAsOf?: string } = {}) {
  if (!sha.test(base) || !sha.test(head)) throw new Error('Expected full commit hashes');
  const cutoff = Date.parse(options.now ?? new Date().toISOString());
  if (!Number.isFinite(cutoff) || (options.queueAsOf !== undefined && (!/^\d{4}-\d{2}-\d{2}$/.test(options.queueAsOf) || !Number.isFinite(Date.parse(`${options.queueAsOf}T00:00:00Z`)) || new Date(`${options.queueAsOf}T00:00:00Z`).toISOString().slice(0, 10) !== options.queueAsOf))) throw new Error('Invalid research validation cutoff');
  const mergeBase = decode(git(repo, ['merge-base', base, head])).trim();
  if (!sha.test(mergeBase)) throw new Error('Missing merge base');
  const raw = decode(git(repo, ['diff', '--no-ext-diff', '--no-textconv', '--no-renames', '--name-status', '-z', mergeBase, head]));
  const parts = raw.split('\0'); if (parts.at(-1) === '') parts.pop();
  if (parts.length === 0 || parts.length % 2 || parts.length / 2 > 30) throw new Error('Research PR must add between 1 and 30 files');
  const known = [...existingIds]; const content = [...existingContent]; const results = []; let totalBytes = 0;
  for (let i = 0; i < parts.length; i += 2) {
    const [status, path] = [parts[i], parts[i + 1]];
    if (status !== 'A' || !allowed.test(path)) throw new Error('Research PR may only add JSON files in approved research directories');
    const tree = decode(git(repo, ['ls-tree', head, '--', path]));
    if (!/^100644 blob [a-f0-9]{40}\t/.test(tree)) throw new Error('Research input must be a regular non-executable file');
    const object = `${head}:${path}`;
    const size = Number(decode(git(repo, ['cat-file', '-s', object])).trim());
    if (!Number.isSafeInteger(size) || size < 1 || size > 100_000 || (totalBytes += size) > 1_000_000) throw new Error('Research input exceeds size limits');
    const input: unknown = JSON.parse(decode(git(repo, ['cat-file', 'blob', object], 100_001)));
    if (path.startsWith('data/research/attempts/') && (!input || typeof input !== 'object' || !('outcome' in input) || input.outcome !== 'no_material_found')) throw new Error('Attempt file must contain an unsuccessful search');
    if (path.startsWith('data/research/contributions/') && input && typeof input === 'object' && 'outcome' in input && input.outcome === 'no_material_found') throw new Error('Unsuccessful searches belong in the attempts directory');
    const result = reviewSubmission(input, dataset, taskIds, known, content);
    if (result.stale) throw new Error('Research proposal is stale');
    const researchedAt = (input as { researchedAt: string }).researchedAt;
    if (Date.parse(researchedAt) > cutoff) throw new Error('Research time is in the future');
    if (options.queueAsOf && new Date(researchedAt).toISOString().slice(0, 10) > options.queueAsOf) throw new Error('Research queue predates proposal; regenerate trusted queue');
    known.push(result.contributionId);
    content.push(result.contentFingerprint);
    results.push({ path, ...result });
  }
  return { base, head, mergeBase, checked: results.length, results, publication: 'not_authorised' as const };
}
