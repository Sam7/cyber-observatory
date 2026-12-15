import { expect, it, vi } from 'vitest';
import { verifyDeployment } from '../../ingestion/publication/verify-deployment';
import { buildIncidentPages } from '../../ingestion/publication/static-pages';
import { syntheticPublishedSnapshot } from '../fixtures/published';

it('rejects a pilot or a mismatched release before reporting live data', async () => {
  const { manifest } = syntheticPublishedSnapshot();
  const read = vi.fn(async () => '{"state":"pilot"}');
  await expect(verifyDeployment(manifest, read)).rejects.toThrow('still serves the pilot snapshot');
  read.mockResolvedValueOnce(JSON.stringify({ ...manifest, generatedAt: '2024-01-05T00:00:00Z' }));
  await expect(verifyDeployment(manifest, read)).rejects.toThrow('differs from the expected release');
  expect(read).toHaveBeenCalledTimes(2);
});

it('checks the immutable assets and rejects a stale or wrong static incident page', async () => {
  const { manifest, assets } = syntheticPublishedSnapshot(undefined, '2024-01-02');
  const pages = buildIncidentPages(manifest, assets);
  const [slug] = Object.keys(pages);
  const hosted = new Map([
    ['/data/manifest.json', JSON.stringify(manifest)],
    ...Object.entries(assets).map(([name, body]) => [`/data/${name}`, body] as const),
    [`/incidents/${slug}/`, pages[slug]],
  ]);
  const read = async (path: string) => hosted.get(path) ?? '';
  await expect(verifyDeployment(manifest, read)).resolves.toMatchObject({ incidents: 1, checkedIncidentPages: [slug] });
  expect(pages[slug]).toContain('Reviewed developments');
  await expect(verifyDeployment(manifest, read, ['example-incident'])).resolves.toMatchObject({ checkedIncidentPages: [slug] });
  await expect(verifyDeployment(manifest, read, ['missing-incident'])).rejects.toThrow('Incident is absent from the verified snapshot');
  await expect(verifyDeployment(manifest, read, ['../outside'])).rejects.toThrow('Invalid incident ID');
  hosted.set(`/incidents/${slug}/`, '<h1>Old deployment</h1>');
  await expect(verifyDeployment(manifest, read, ['example-incident'])).rejects.toThrow('Hosted incident page differs');
  hosted.set(`/data/${manifest.assets.details}`, '{}');
  await expect(verifyDeployment(manifest, read)).rejects.toThrow('Invalid details asset hash');
});
