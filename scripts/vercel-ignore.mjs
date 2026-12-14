import { spawnSync } from 'node:child_process';

const branch = process.env.VERCEL_GIT_COMMIT_REF ?? '';
const previous = process.env.VERCEL_GIT_PREVIOUS_SHA ?? '';
if (branch !== 'main') {
  // Defense in depth: the Git deployment filter prevents preview deployments.
  console.log('Only main is eligible for Vercel builds.');
  process.exitCode = 0;
} else if (/^[a-f0-9]{40}$/.test(previous)) {
  // Vercel builds when the previous deployment is unknown, outside its shallow clone,
  // or any input other than the research records and queue has changed.
  const comparison = spawnSync('git', ['diff', '--quiet', previous, 'HEAD', '--', '.', ':(exclude)data/generated/research-queue.json', ':(exclude)data/generated/research-context', ':(exclude)data/research'], { stdio: 'ignore' });
  process.exitCode = comparison.status === 0 ? 0 : 1;
} else {
  process.exitCode = 1;
}
