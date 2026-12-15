import { validateSnapshot } from './writer.ts';
import { incidentPageSlug } from '../../src/domain/incident-path.ts';
import { incidentTypeLabels } from '../../src/domain/incident-type.ts';
import { incidentKnowledge, undisclosedFinding } from '../../src/domain/incident-knowledge.ts';
import { developmentLabels, materialDevelopments } from '../../src/domain/publication.ts';
const escape = (value: string) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
function dateLabel(range: { earliest: string | null; latest: string | null } | null): string {
  if (!range) return 'Not established';
  if (!range.earliest) return `By ${range.latest}`;
  if (!range.latest) return `From ${range.earliest}`;
  return range.earliest === range.latest ? range.earliest : `${range.earliest} to ${range.latest}`;
}
function impactLabel(impact: { minimum: number | null; maximum: number | null; unit: string; qualifier: string }): string {
  const format = (value: number) => new Intl.NumberFormat('en-AU').format(value);
  const { minimum, maximum } = impact;
  const quantity = minimum === null && maximum === null ? 'Not established' : minimum === null ? `Up to ${format(maximum!)}` : maximum === null ? `At least ${format(minimum)}` : minimum === maximum ? format(minimum) : `${format(minimum)}–${format(maximum)}`;
  return `${quantity}${minimum !== null || maximum !== null ? ` ${impact.unit}` : ''} · ${impact.qualifier}`;
}
const geographyLabels = { headquarters: 'Headquarters', affected_geography: 'Affected geography', incident_location: 'Incident location', actor_association: 'Actor association', infrastructure_location: 'Infrastructure location' } as const;

/** Build static pages only from a structurally verified, internally consistent snapshot. */
export function buildIncidentPages(rawManifest: unknown, assets: Record<string, string>): Record<string, string> {
  const { manifest, index, details } = validateSnapshot(rawManifest, assets);
  if (details.incidents.some(incident => incident.status !== 'confirmed' || incident.claims.some(claim => claim.status !== 'confirmed'))) throw new Error('Snapshot contains records outside the publication policy');
  const sources = new Map(details.sources.map(source => [source.id, source.name]));
  const pages: Record<string, string> = {};
  for (const incident of details.incidents) {
    const summary = index.incidents.find(item => item.id === incident.id)!;
    const names = [...new Set(summary.organisations.map(org => org.name))].join(' · ') || 'Incident';
    const title = `${names} | Cyber Observatory`;
    const description = `Evidence-linked public incident record. Disclosure: ${dateLabel(incident.disclosure)}. Snapshot: ${new Date(manifest.generatedAt).toISOString().slice(0, 10)}. Coverage is incomplete.`;
    const references = new Set([...incident.evidenceIds, ...incident.claims.flatMap(item => item.evidenceIds), ...incident.parties.flatMap(item => item.evidenceIds), ...incident.geographies.flatMap(item => item.evidenceIds), ...incident.impacts.flatMap(item => item.evidenceIds)]);
    const evidence = details.evidence.filter(item => references.has(item.id));
    const numbers = new Map(evidence.map((item, index) => [item.id, index + 1]));
    const citations = (ids: string[]) => ` <span class="references">Evidence: ${ids.map(id => {
      const number = numbers.get(id);
      if (!number) throw new Error('Missing citation evidence');
      return `<a href="#source-${number}" aria-label="View evidence source ${number}">[${number}]</a>`;
    }).join(' ')}</span>`;
    const dateWithEvidence = (field: 'disclosure' | 'occurrence' | 'detection') => `${escape(dateLabel(incident[field]))}${incident.dateEvidence?.[field] ? citations(incident.dateEvidence[field]!) : incident[field] ? ' <span class="note">· Date-specific source not recorded</span>' : ''}`;
    const developments = materialDevelopments(incident.claims, new Map(evidence.map(item => [item.id, item])), sources);
    const knowledge = incidentKnowledge(incident.claims, new Set(developments.map(item => item.id)));
    const timeline = developments.length ? `<h2 id="reviewed-developments">Reviewed developments</h2><ol>${developments.map(item =>
      `<li><time datetime="${item.evidence.day}">${item.evidence.day}</time> · ${developmentLabels[item.kind]}<p>${escape(item.statement)}${citations([item.evidence.id])}</p></li>`).join('')}</ol>` : '';
    const statement = (claim: typeof incident.claims[number]) => `${escape(claim.statement)}${citations(claim.evidenceIds)}`;
    const keyFindings = `<dl>${knowledge.topics.map(topic => `<dt>${escape(topic.label)}</dt><dd>${topic.claims.map(claim => `<p>${statement(claim)}</p>`).join('')}${topic.inTimeline ? '<a href="#reviewed-developments">See reviewed developments</a>' : topic.claims.length ? '' : undisclosedFinding}</dd>`).join('')}</dl>`;
    const otherClaims = knowledge.other.map(claim => `<li>${statement(claim)}</li>`).join('');
    const parties = incident.parties.map((party, index) => `<li>${escape(summary.organisations[index]?.name ?? 'Organisation not established')} · ${escape(party.role.replaceAll('_', ' '))}${citations(party.evidenceIds)}<br>Sector: ${party.sector ? `${escape(party.sector.category)}${citations(party.sector.evidenceIds)}` : 'Not established'}</li>`).join('');
    const geography = incident.geographies.map(geo => `<li>${escape(geographyLabels[geo.role])}: ${escape(geo.region ?? geo.country)}${citations(geo.evidenceIds)}</li>`).join('');
    const impacts = incident.impacts.map(impact => `<li><strong>${escape(impact.metric)}:</strong> ${escape(impactLabel(impact))}${citations(impact.evidenceIds)}</li>`).join('');
    const classifications = (incident.classifications ?? []).map(item => `<li>${escape(incidentTypeLabels[item.category])}${citations(item.evidenceIds)}</li>`).join('');
    const links = evidence.map((item, index) => `<li id="source-${index + 1}"><a href="${escape(item.url)}" rel="noopener noreferrer">${escape(item.title ?? sources.get(item.sourceId) ?? 'Source')}</a>${item.title ? ` · ${escape(sources.get(item.sourceId) ?? 'Source')}` : ''} · Published: ${escape(dateLabel(item.published))}${item.locator ? ` · ${escape(item.locator)}` : ''}</li>`).join('');
    const appLink = `../../?country=ALL&days=0&incident=${encodeURIComponent(incident.id)}`;
    pages[incidentPageSlug(incident.id)] = `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="description" content="${escape(description)}"><meta property="og:type" content="article"><meta property="og:title" content="${escape(title)}"><meta property="og:description" content="${escape(description)}"><title>${escape(title)}</title><link rel="stylesheet" href="../../share.css"></head><body><main><p class="eyebrow">CYBER / OBSERVATORY · SNAPSHOT RECORD</p><h1>${escape(names)}</h1><p class="notice"><strong>Coverage:</strong> ${escape(manifest.coverage.description)}<br>Counts and records represent this dataset, not all attacks.</p><p>Snapshot: ${escape(new Date(manifest.generatedAt).toISOString().slice(0, 10))} · Version: ${escape(manifest.datasetVersion.slice(0, 12))}</p><dl><dt>Disclosure</dt><dd>${dateWithEvidence('disclosure')}</dd><dt>Occurrence</dt><dd>${dateWithEvidence('occurrence')}</dd><dt>Detection</dt><dd>${dateWithEvidence('detection')}</dd></dl>${timeline}<h2>What is known</h2>${otherClaims ? `<ul>${otherClaims}</ul>` : ''}${keyFindings}<h2>Organisations and roles</h2>${parties ? `<ul>${parties}</ul>` : '<p>Not established.</p>'}<h2>Geographic associations</h2>${geography ? `<ul>${geography}</ul>` : '<p>Not established.</p>'}<p class="note">A location associated with affected people or an organisation does not establish where an intrusion occurred.</p><h2>Documented incident types</h2>${classifications ? `<ul>${classifications}</ul>` : '<p>Not established.</p>'}<h2>Reported impact</h2>${impacts ? `<ul>${impacts}</ul>` : '<p>No impact observations recorded.</p>'}<h2>Original sources</h2><ol>${links}</ol><p><a href="${escape(appLink)}">Explore this incident and its evidence</a></p></main></body></html>\n`;
  }
  return pages;
}
