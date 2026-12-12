import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { validateResearchPullRequest } from '../../ingestion/research/pr-validation';

const roots: string[] = [];
afterEach(async () => { for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true }); });
const dataset = JSON.parse(readFileSync('data/review/canonical-draft.json', 'utf8'));
const example = JSON.parse(readFileSync('tests/fixtures/research/partial.json', 'utf8'));
const candidate = JSON.parse(readFileSync('tests/fixtures/research/candidate.json', 'utf8'));
function git(repo: string, ...args: string[]) { return execFileSync('git', ['-C', repo, '-c', 'user.name=Research Test', '-c', 'user.email=research@example.test', '-c', 'commit.gpgsign=false', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(); }
async function repo() {
  const root = await mkdtemp(join(tmpdir(), 'research-pr-')); roots.push(root);
  git(root, 'init', '-q'); await writeFile(join(root, 'base.txt'), 'trusted base'); git(root, 'add', 'base.txt'); git(root, 'commit', '-qm', 'base');
  return { root, base: git(root, 'rev-parse', 'HEAD') };
}
async function addProposal(root: string, data: unknown) {
  await mkdir(join(root, 'data/research/contributions'), { recursive: true });
  await writeFile(join(root, 'data/research/contributions/proposal.json'), JSON.stringify(data));
  git(root, 'add', '.'); git(root, 'commit', '-qm', 'proposal');
  return git(root, 'rev-parse', 'HEAD');
}
describe('trusted-base research PR validation', () => {
  it('validates a proposed JSON blob and rejects stale or duplicate proposals', async () => {
    const { root, base } = await repo(); const head = await addProposal(root, example);
    expect(validateResearchPullRequest(root, base, head, dataset, [example.taskId])).toMatchObject({ checked: 1, publication: 'not_authorised' });
    expect(() => validateResearchPullRequest(root, base, head, dataset, [example.taskId], [example.contributionId])).toThrow('Duplicate contribution');
    const staleRoot = await repo(); const staleHead = await addProposal(staleRoot.root, { ...example, baseSnapshot: '0'.repeat(64) });
    expect(() => validateResearchPullRequest(staleRoot.root, staleRoot.base, staleHead, dataset, [example.taskId])).toThrow('stale');
  });
  it('accepts a candidate only as an unapproved identity-review input', async () => {
    const { root, base } = await repo(); const head = await addProposal(root, candidate);
    expect(validateResearchPullRequest(root, base, head, dataset, [])).toMatchObject({ checked: 1, results: [{ incidentId: null, status: 'identity_and_maintainer_review_required' }], publication: 'not_authorised' });
    const stale = await repo(); const staleHead = await addProposal(stale.root, { ...candidate, baseSnapshot: '0'.repeat(64) });
    expect(() => validateResearchPullRequest(stale.root, stale.base, staleHead, dataset, [])).toThrow('stale');
    expect(() => validateResearchPullRequest(root, base, head, dataset, [], [], [], { now: '2026-12-11T00:00:00Z' })).toThrow('future');
    expect(() => validateResearchPullRequest(root, base, head, dataset, [], [], [], { now: '2026-12-13T00:00:00Z', queueAsOf: '2026-12-11' })).toThrow('queue predates');
  });
  it('rejects an executable code change even when a valid proposal accompanies it', async () => {
    const { root, base } = await repo(); await addProposal(root, example);
    await mkdir(join(root, 'src')); await writeFile(join(root, 'src/untrusted.js'), 'throw new Error("must not execute")');
    git(root, 'add', '.'); git(root, 'commit', '-qm', 'untrusted code'); const head = git(root, 'rev-parse', 'HEAD');
    expect(() => validateResearchPullRequest(root, base, head, dataset, [example.taskId])).toThrow('approved research directories');
  });
  it('rejects copied content with new IDs, including duplicates already on the trusted base', async () => {
    const { root, base } = await repo();
    const head = await addProposal(root, example);
    const checked = validateResearchPullRequest(root, base, head, dataset, [example.taskId]);
    expect(() => validateResearchPullRequest(root, base, head, dataset, [example.taskId], [], [checked.results[0].contentFingerprint])).toThrow('Duplicate contribution content');
    await writeFile(join(root, 'data/research/contributions/copy.json'), JSON.stringify({ ...example, contributionId: 'another-id', runId: 'another-run', researchedAt: '2026-12-12T13:00:00Z' }));
    git(root, 'add', '.'); git(root, 'commit', '-qm', 'copied proposal');
    expect(() => validateResearchPullRequest(root, base, git(root, 'rev-parse', 'HEAD'), dataset, [example.taskId])).toThrow('Duplicate contribution content');
  });
  it('validates a fetched PR ref without checking out its files', async () => {
    const { root, base } = await repo();
    const workspace = await mkdtemp(join(tmpdir(), 'research-fetch-')); roots.push(workspace);
    const remote = join(workspace, 'remote.git'); const trusted = join(workspace, 'trusted');
    git(root, 'clone', '--bare', root, remote);
    const head = await addProposal(root, candidate);
    git(root, 'push', remote, `${head}:refs/pull/1/head`);
    git(root, 'clone', '--no-local', remote, trusted);
    git(trusted, 'checkout', '--detach', base);
    git(trusted, 'fetch', '--no-tags', 'origin', 'refs/pull/1/head');
    expect(git(trusted, 'rev-parse', 'FETCH_HEAD')).toBe(head);
    expect(git(trusted, 'rev-parse', 'FETCH_HEAD')).not.toBe(base);
    expect(validateResearchPullRequest(trusted, base, head, dataset, [])).toMatchObject({ checked: 1, publication: 'not_authorised' });
    expect(() => readFileSync(join(trusted, 'data/research/contributions/proposal.json'))).toThrow();
  });
  it('rejects a symlink instead of reading its target', async () => {
    const { root, base } = await repo();
    const blob = execFileSync('git', ['-C', root, 'hash-object', '-w', '--stdin'], { input: '../../outside', encoding: 'utf8' }).trim();
    git(root, 'update-index', '--add', '--cacheinfo', `120000,${blob},data/research/contributions/proposal.json`);
    git(root, 'commit', '-qm', 'symlink'); const head = git(root, 'rev-parse', 'HEAD');
    expect(() => validateResearchPullRequest(root, base, head, dataset, [example.taskId])).toThrow('regular non-executable');
  });
});
