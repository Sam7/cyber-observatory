import { spawnSync } from 'node:child_process';

const branch = process.env.VERCEL_GIT_COMMIT_REF ?? '';
const previous = process.env.VERCEL_GIT_PREVIOUS_SHA ?? '';
if (branch && branch !== 'main') {
  console.log('Automatic deployments are limited to main.');
  process.exitCode = 0;
} else if (/^[a-f0-9]{40}$/.test(previous)) {
  // Vercel builds when the previous deployment is unknown, outside its shallow clone,
  // or any input other than the research records and queue has changed.
  const exclusions = ['data/acquisition', 'data/generated/acquisition-research.json', 'data/generated/research-queue.json', 'data/generated/research-context', 'data/generated/source-review.json', 'data/research'];
  if (process.env.VITE_OFFICIAL_NOTICES_URL) exclusions.push('public/data/source-leads.json');
  const comparison = spawnSync('git', ['diff', '--quiet', previous, 'HEAD', '--', '.', ...exclusions.map(path => ':(exclude)' + path)], { stdio: 'ignore' });
  process.exitCode = comparison.status === 0 ? 0 : 1;
} else {
  process.exitCode = 1;
}
