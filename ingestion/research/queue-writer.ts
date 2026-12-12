import { randomUUID } from 'node:crypto';
import { mkdir, open, rename, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { buildResearchQueue } from './queue.ts';

type Generation = ReturnType<typeof buildResearchQueue>;

/** A local lock serializes cooperating writers; generation IDs detect interrupted batches. */
export async function writeResearchQueue(root: string, generate: () => Promise<Generation>, beforeIndex?: () => Promise<void>) {
  await mkdir(join(root, 'research-context'), { recursive: true });
  const lockPath = join(root, '.research-queue.lock');
  const lock = await open(lockPath, 'wx', 0o600);
  const replace = async (path: string, value: unknown) => {
    const temporary = `${path}.${randomUUID()}.tmp`;
    try {
      await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, { flag: 'wx' });
      await rename(temporary, path);
    } finally {
      await unlink(temporary).catch(error => { if (error.code !== 'ENOENT') throw error; });
    }
  };
  try {
    const { queue, contexts } = await generate();
    for (const context of contexts) {
      if (!/^research-[a-z0-9][a-z0-9._-]*$/.test(context.taskId)) throw new Error('Research task ID is not a portable filename');
      await replace(join(root, 'research-context', `${context.taskId}.json`), context);
    }
    await beforeIndex?.();
    await replace(join(root, 'research-queue.json'), queue);
    return queue;
  } finally {
    await lock.close();
    await unlink(lockPath);
  }
}
