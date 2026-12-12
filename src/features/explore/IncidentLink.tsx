import { incidentView, writeView } from './view';
import { incidentPageSlug } from '../../domain/incident-path';

/** Copying this URL keeps the incident visible regardless of the current filters. */
export function IncidentLink({ id, includeNonConfirmed = false, published = false }: { id: string; includeNonConfirmed?: boolean; published?: boolean }) {
  const href = published ? `${import.meta.env.BASE_URL}incidents/${incidentPageSlug(id)}/` : `${window.location.pathname}${writeView(incidentView(id, includeNonConfirmed))}`;
  return <a href={href}>Link to this incident</a>;
}
