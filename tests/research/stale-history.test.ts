import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { buildResearchQueue } from '../../ingestion/research/queue';

const roots: string[] = [];
afterEach(async () => { for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true }); });

it('keeps a stale historical candidate held without blocking current dataset checks', async () => {
  const dataset = JSON.parse(readFileSync('data/review/canonical-draft.json', 'utf8'));
  const candidate = JSON.parse(readFileSync('tests/fixtures/research/candidate.json', 'utf8'));
  const proposal = JSON.parse(readFileSync('tests/fixtures/research/partial.json', 'utf8'));
  proposal.sources = [{ id: 'historical-source', name: 'Synthetic source', url: 'https://example.org/' }];
  proposal.evidence = [{ id: 'historical-evidence', sourceId: 'historical-source', sourceRecordId: 'example', url: 'https://example.org/notice', published: null, observedAt: '2026-12-11T00:00:00Z' }];
  proposal.observations[0].evidenceIds = ['historical-evidence'];
  dataset.sources.push(proposal.sources[0]); dataset.evidence.push(proposal.evidence[0]);
  dataset.incidents.find((item: { id: string }) => item.id === proposal.incidentId).evidenceIds.push('historical-evidence');
  dataset.organisations[0].aliases.push('Synthetic alias for changed snapshot');
  const generated = buildResearchQueue(dataset, '2026-12-12', [], [candidate, proposal]);
  const root = await mkdtemp(join(tmpdir(), 'research-history-')); roots.push(root);
  for (const dir of ['data/review', 'data/research/contributions', 'data/research/attempts', 'data/generated/research-context']) await mkdir(join(root, dir), { recursive: true });
  await writeFile(join(root, 'data/review/canonical-draft.json'), JSON.stringify(dataset));
  await writeFile(join(root, 'data/research/contributions/candidate.json'), JSON.stringify(candidate));
  await writeFile(join(root, 'data/research/contributions/proposal.json'), JSON.stringify(proposal));
  await writeFile(join(root, 'data/generated/research-queue.json'), JSON.stringify(generated.queue));
  for (const context of generated.contexts) await writeFile(join(root, 'data/generated/research-context', `${context.taskId}.json`), JSON.stringify(context));
  const output = execFileSync(process.execPath, [resolve('scripts/research-validate.mjs')], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  expect(JSON.parse(output)).toMatchObject({ checked: 2, results: [{ stale: true, status: 'identity_and_maintainer_review_required' }, { stale: true, status: 'maintainer_review_required' }], publication: 'not_authorised' });
});
