import { OfficialNoticesSchema } from '../domain/official-notices';
import { loadProjection } from './loadProjection';
import { readJson } from './loadSnapshot';

export async function loadOfficialNotices(base: string, endpoint: string | undefined, signal: AbortSignal) {
  if (endpoint) return OfficialNoticesSchema.parse(await loadProjection(endpoint, 'notices', signal));
  return OfficialNoticesSchema.parse((await readJson(base + 'data/source-leads.json', signal, 2_000_000)).json);
}
