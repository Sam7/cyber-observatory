import type { PublishedIndex } from '../../domain/published-snapshot';
import { writeView, type ViewState } from '../explore/view';
import styles from './IncidentImpact.module.css';

export type CountryImpact = { country: 'AUS' | 'NZL'; name: string; count: number };

export function IncidentImpact({ counts, records, view, onChange }: {
  counts: CountryImpact[];
  records: PublishedIndex['incidents'];
  view: ViewState;
  onChange: (change: Partial<ViewState>) => void;
}) {
  const mappedCountries = new Set<string>(counts.map(({ country }) => country === 'AUS' ? 'AU' : 'NZ'));
  const outsideMap = records.filter(record => !record.geographies.some(geo =>
    geo.role === 'affected_geography' && mappedCountries.has(geo.country))).length;

  function recordLink(selected: string | null) {
    const next = { ...view, pane: selected ? view.pane : 'list' as const, selected };
    return {
      href: writeView(next),
      onClick: (event: React.MouseEvent<HTMLAnchorElement>) => {
        if (event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        event.preventDefault();
        onChange(next);
        requestAnimationFrame(() => document.querySelector<HTMLElement>(selected ? '.detail' : '#incident-explorer')?.focus());
      },
    };
  }

  return <section className={styles.impact} aria-labelledby="impact-heading">
    <div className={styles.impactHead}>
      <div><h2 id="impact-heading">Incident impact</h2><p>{records.length} {records.length === 1 ? 'record matches' : 'records match'} the selected filters</p></div>
      <a {...recordLink(null)}>Open list</a>
    </div>
    <table>
      <caption>Documented affected countries</caption>
      <thead><tr><th scope="col">Country</th><th scope="col">Records</th></tr></thead>
      <tbody>{counts.map(({ country, name, count }) => <tr key={country}>
        <th scope="row"><button aria-pressed={view.country === country} type="button" onClick={() => onChange({ country, region: null, selected: null })}>{name}</button></th>
        <td>{count}</td>
      </tr>)}</tbody>
    </table>
    <p>Country totals use the date, sector and search filters. An incident may affect both countries. Regional filters apply to the records below.</p>
    {outsideMap > 0 && <p>{outsideMap} {outsideMap === 1 ? 'record has' : 'records have'} no documented affected geography in the mapped countries.</p>}
    {records.length > 0 && <ul className={styles.impactRecords}>{records.slice(0, 4).map(record => <li key={record.id}>
      <a data-incident-id={record.id} {...recordLink(record.id)}>{record.organisations.map(org => org.name).join(' · ') || 'Organisation not established'}</a>
    </li>)}</ul>}
  </section>;
}
