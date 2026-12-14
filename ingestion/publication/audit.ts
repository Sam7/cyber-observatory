import { CanonicalDatasetSchema, type Incident } from '../../src/domain/schema.ts';
import { validateSnapshot } from './writer.ts';
import { buildSourceReview } from '../reconciliation/source-review.ts';

function gaps(i: Incident) {
  return [
    ...(!i.disclosure?.earliest ? ['disclosure_start'] : []),
    ...(!i.occurrence ? ['occurrence'] : []),
    ...(!i.detection ? ['detection'] : []),
    ...(!i.classifications?.length ? ['classification'] : []),
    ...(!i.impacts.some(x => x.minimum !== null || x.maximum !== null) ? ['quantified_impact'] : []),
    ...(!i.geographies.length ? ['geography'] : []),
  ];
}
/** Inventory only: source leads and draft incidents are not confirmed public incidents. */
export function auditDataset(rawDraft: unknown, rawManifest: unknown, assets: Record<string,string>, rawFeed: unknown, ledger: unknown, asOf: string) {
  const draft = CanonicalDatasetSchema.parse(rawDraft);
  const published = validateSnapshot(rawManifest,assets);
  const review = buildSourceReview(rawFeed,draft,ledger,asOf);
  const publicIds = new Set(published.incidentIds);
  const draftIds = new Set(draft.incidents.map(i=>i.id));
  const rows = draft.incidents.map(i=>({
    id:i.id, status:i.status, published:publicIds.has(i.id),
    organisations:i.parties.map(p=>draft.organisations.find(o=>o.id===p.organisationId)!.name),
    disclosure:i.disclosure, gaps:gaps(i),
    evidenceWithoutHash:i.evidenceIds.filter(id=>!draft.evidence.find(e=>e.id===id)?.contentHash),
  })).sort((a,b)=>a.id.localeCompare(b.id));
  return {
    asOf, datasetVersion:published.manifest.datasetVersion, publishedAt:published.manifest.generatedAt,
    counts:{published:publicIds.size,draft:draftIds.size,draftOnly:rows.filter(r=>!r.published).length,sourceLeads:review.leads.length,resolvedLeads:review.leads.filter(l=>l.resolvedIncidentId!==null).length},
    publishedOnly:[...publicIds].filter(id=>!draftIds.has(id)).sort(),
    draftIncidents:rows,
    publishedGaps:published.details.incidents.map(i=>({id:i.id,gaps:gaps(i)})),
    sourceReview:review,
    limitations:['No external completeness or matching accuracy estimate','Source leads may not describe cyber incidents','Publication approvals and evidence bytes are not inferred from public assets'],
  };
}
