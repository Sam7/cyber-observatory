import type { PublishedDetails, PublishedIndex } from '../../data/publication';
import styles from './IncidentDetail.module.css';
import { incidentTypeLabels } from '../../domain/incident-type';
type Incident = PublishedDetails['incidents'][number];
type Summary = PublishedIndex['incidents'][number];
type Evidence = PublishedDetails['evidence'][number];
const geographyLabels = { headquarters: 'Headquarters', affected_geography: 'Affected geography', incident_location: 'Incident location', actor_association: 'Actor association', infrastructure_location: 'Infrastructure location' } as const;
function dateLabel(range: { earliest: string | null; latest: string | null } | null): string {
  if (!range) return 'Not established';
  if (!range.earliest) return `By ${range.latest}`;
  if (!range.latest) return `From ${range.earliest}`;
  return range.earliest === range.latest ? range.earliest : `${range.earliest} to ${range.latest}`;
}
function impactValue(impact: Incident['impacts'][number]): string {
  const { minimum, maximum } = impact;
  const format = (value: number) => new Intl.NumberFormat('en-AU').format(value);
  if (minimum === null && maximum === null) return 'Not established';
  if (minimum === null) return `Up to ${format(maximum!)}`;
  if (maximum === null) return `At least ${format(minimum)}`;
  return minimum === maximum ? format(minimum) : `${format(minimum)}–${format(maximum)}`;
}
export function IncidentDetail({ incident, summary, details }: { incident: Incident; summary: Summary; details: PublishedDetails }) {
  const references = new Set([...incident.evidenceIds, ...incident.claims.flatMap(item => item.evidenceIds), ...incident.parties.flatMap(item => item.evidenceIds), ...incident.geographies.flatMap(item => item.evidenceIds), ...incident.impacts.flatMap(item => item.evidenceIds)]);
  const evidence = details.evidence.filter(item => references.has(item.id));
  const numbers = new Map(evidence.map((item, index) => [item.id, index + 1]));
  const superseded = new Set(incident.claims.map(claim => claim.supersedesClaimId).filter(Boolean));
  const links = (ids: string[]) => <span className={styles.references}> Evidence: {ids.map((id, index) => <span key={id}>{index > 0 && ', '}<a href={`#evidence-${id}`} aria-label={`View evidence source ${numbers.get(id)}`}>{numbers.get(id)}</a></span>)}</span>;
  const dateEvidence = (field: 'disclosure' | 'occurrence' | 'detection') => incident.dateEvidence?.[field] ? links(incident.dateEvidence[field]!) : incident[field] ? <span className={styles.note}> · Date-specific source not recorded</span> : null;
  const sourceName = (item: Evidence) => details.sources.find(source => source.id === item.sourceId)?.name ?? 'Source';
  return <>
    <p className="eyebrow">EVIDENCE / SNAPSHOT RECORD</p><h3>{summary.organisations.map(org => org.name).join(' · ') || 'Incident'}</h3>
    <dl><dt>Disclosure</dt><dd>{dateLabel(incident.disclosure)}{dateEvidence('disclosure')}</dd><dt>Occurrence</dt><dd>{dateLabel(incident.occurrence)}{dateEvidence('occurrence')}</dd><dt>Detection</dt><dd>{dateLabel(incident.detection)}{dateEvidence('detection')}</dd><dt>Status</dt><dd>{incident.status.replaceAll('_', ' ')}</dd></dl>
    <h4>What is known</h4>{incident.claims.length ? incident.claims.map(claim => <p key={claim.id}>{claim.statement} <small>({claim.status.replaceAll('_', ' ')}{superseded.has(claim.id) ? ' · superseded' : ''})</small>{links(claim.evidenceIds)}</p>) : <p>No additional claims recorded.</p>}
    <h4>Organisations and roles</h4>{incident.parties.length ? <ul className={styles.list}>{incident.parties.map((party, index) => <li key={`${party.organisationId}-${index}`}>{summary.organisations[index]?.name ?? 'Organisation not established'} · {party.role.replaceAll('_', ' ')}{links(party.evidenceIds)}<br />Sector: {party.sector ? <>{party.sector.category}{links(party.sector.evidenceIds)}</> : 'Not established'}</li>)}</ul> : <p>Not established.</p>}
    <h4>Geographic associations</h4>{incident.geographies.length ? <ul className={styles.list}>{incident.geographies.map((geo, index) => <li key={`${geo.role}-${geo.country}-${index}`}>{geographyLabels[geo.role]}: {geo.region ?? geo.country}{links(geo.evidenceIds)}</li>)}</ul> : <p>Not established.</p>}<p className={styles.note}>An affected area or headquarters does not establish where an intrusion occurred.</p>
    <h4>Documented incident types</h4>{incident.classifications?.length ? <ul className={styles.list}>{incident.classifications.map(item => <li key={item.category}>{incidentTypeLabels[item.category]}{links(item.evidenceIds)}</li>)}</ul> : <p>Not established.</p>}
    <h4>Reported impact</h4>{incident.impacts.length ? <ul className={styles.list}>{incident.impacts.map((impact, index) => <li key={`${impact.metric}-${index}`}><strong>{impact.metric}:</strong> {impactValue(impact)}{impact.minimum !== null || impact.maximum !== null ? ` ${impact.unit}` : ''} · {impact.qualifier}{links(impact.evidenceIds)}</li>)}</ul> : <p>No impact observations recorded.</p>}
    <a href="#threat-briefings">Understand common threats ↓</a><a href="#protect-yourself">Guidance if you are affected ↓</a><h4>Original sources</h4><ol className={styles.evidence}>{evidence.map((item, index) => <li id={`evidence-${item.id}`} key={item.id}><a href={item.url} target="_blank" rel="noopener noreferrer">{item.title ?? sourceName(item)} ↗</a><span>{item.title ? `${sourceName(item)} · ` : ''}Source {index + 1} · Published: {dateLabel(item.published)}{item.locator ? ` · ${item.locator}` : ''}</span></li>)}</ol>
  </>;
}
