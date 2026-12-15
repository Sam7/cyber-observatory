import { lstat, readFile } from 'node:fs/promises';
import { fetchSource } from '../ingestion/http/fetch.ts';
import { verifyDeployment } from '../ingestion/publication/verify-deployment.ts';

const host = 'cyber-observatory.vercel.app';
try {
  const [filename = 'public/data/manifest.json', ...incidentIds] = process.argv.slice(2);
  const info = await lstat(filename);
  if (!info.isFile() || info.size > 100_000) throw new Error('Expected a regular manifest file under 100 kB.');
  const expected = JSON.parse(await readFile(filename, 'utf8'));
  const result = await verifyDeployment(expected, async (path, contentType, maxBytes) => {
    const response = await fetchSource(`https://${host}${path}`, {
      allowedHosts: [host], allowedContentTypes: [contentType], maxBytes,
      timeoutMs: 12_000, maxRedirects: 0, maxRetries: 0,
    });
    return new TextDecoder('utf-8', { fatal: true }).decode(response.body);
  }, incidentIds);
  console.log(JSON.stringify({ host, ...result }, null, 2));
} catch (error) {
  console.error(`Live release verification failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
