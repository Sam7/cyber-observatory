import draft from '../../data/review/canonical-draft.json?raw';
import { projectIncidentIndex } from '../domain/incident-index';
import { CanonicalDatasetSchema } from '../domain/schema';
import { PublishedApp } from './PublishedApp';

const dataset = CanonicalDatasetSchema.safeParse(JSON.parse(draft));
const research = dataset.success ? {
  index: projectIncidentIndex(dataset.data),
  details: dataset.data,
  loadedAt: new Date().toISOString(),
} : null;

export function ResearchApp() {
  if (!research) return <main><p role="alert">The canonical research draft failed validation. Run npm run data:validate for details.</p></main>;
  return <PublishedApp research={research} />;
}
