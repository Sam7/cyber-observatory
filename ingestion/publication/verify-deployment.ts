import { buildIncidentPages } from './static-pages.ts';
import { manifestSchema } from './writer.ts';
import { incidentPageSlug } from '../../src/domain/incident-path.ts';

type ReadAsset = (path: string, contentType: string, limit: number) => Promise<string>;

/** Verify the hosted release against an operator-selected local manifest. */
export async function verifyDeployment(expectedInput: unknown, readAsset: ReadAsset, incidentIds: readonly string[] = []) {
  const hostedInput: unknown = JSON.parse(await readAsset('/data/manifest.json', 'application/json', 100_000));
  if (hostedInput && typeof hostedInput === 'object' && Object.keys(hostedInput).length === 1 && 'state' in hostedInput && hostedInput.state === 'pilot') throw new Error('The host still serves the pilot snapshot.');
  const hosted = manifestSchema.safeParse(hostedInput);
  if (!hosted.success) throw new Error('The host is not serving a valid published manifest.');
  const expected = manifestSchema.safeParse(expectedInput);
  if (!expected.success) throw new Error('The expected file is not a valid published release manifest.');
  if (hosted.data.datasetVersion !== expected.data.datasetVersion || Date.parse(hosted.data.generatedAt) !== Date.parse(expected.data.generatedAt)) {
    throw new Error(`Hosted snapshot ${hosted.data.datasetVersion} (${hosted.data.generatedAt}) differs from the expected release.`);
  }
  if (Date.parse(hosted.data.generatedAt) > Date.now()) throw new Error('The hosted snapshot date is in the future.');
  const assets = Object.fromEntries(await Promise.all(Object.values(hosted.data.assets).map(async name => [name, await readAsset(`/data/${name}`, 'application/json', 20_000_000)])));
  const pages = buildIncidentPages(hosted.data, assets);
  const slugs = Object.keys(pages).sort();
  const requested = incidentIds.map(id => {
    const slug = incidentPageSlug(id);
    if (!Object.hasOwn(pages, slug)) throw new Error(`Incident is absent from the verified snapshot: ${id}`);
    return slug;
  });
  const checked = [...new Set([...slugs.slice(0, 2), ...slugs.slice(-1), ...requested])];
  await Promise.all(checked.map(async slug => {
    const path = `/incidents/${slug}/`;
    if (await readAsset(path, 'text/html', 1_000_000) !== pages[slug]) throw new Error(`Hosted incident page differs from the verified snapshot: ${path}`);
  }));
  return { datasetVersion: hosted.data.datasetVersion, generatedAt: hosted.data.generatedAt, countries: hosted.data.coverage.countries, incidents: slugs.length, checkedIncidentPages: checked };
}
